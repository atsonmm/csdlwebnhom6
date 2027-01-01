"""Chợ vé bán lại (migration 0016) — đăng bán, gỡ tin, mua lại, danh sách công khai.

Luật (docs/specs/2026-11-11-resale-market-design.md):
- Một tin = vé của CHÍNH người bán, cùng suất + cùng hạng, 1–10 vé, chưa soát, chưa chuyển nhượng, suất chưa bắt đầu.
- Giá mỗi vé: 10.000 ₫ ≤ giá ≤ giá gốc (tickets.price — giá in trên vé, kể cả vé đã mua lại).
- Tin của suất đã bắt đầu coi như đóng (tính lúc đọc): không hiện, không mua được, vé hết bị khoá.
- Mua: khoá dòng tin FOR UPDATE → UPDATE có điều kiện từng vé → đơn kind 'resale' + vé mã mới; vé cũ transferred_at.
Mã vé (= mã check-in) KHÔNG bao giờ lộ ra danh sách công khai — người mua chọn ghế bằng mã ghế.
"""
import secrets
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import and_, exists, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.catalog import Event, MapGroup, MapSeat, Show, TicketTier
from app.models.payouts import ResaleEarning
from app.models.refunds import RefundRequest
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.sales import Order, OrderItem, SeatHold, Ticket
from app.config.rules import RESALE_CUTOFF_HOURS, RESALE_FEE_PCT
from app.config.settings import settings
from app.models.users import User
from app.services import event_queue, manage, resale_payouts
from app.utils.timefmt import hhmm, iso_vn
from app.utils.online import public_address

PRICE_MIN = 10_000
MAX_TICKETS = 10
SOLD_TO_OTHER = "Vé vừa được người khác mua hoặc tin đã đóng"
TICKET_USED = "Vé trong tin đã soát vào cổng hoặc đã chuyển nhượng, tin không còn bán được"
PRICE_CHANGED = "Giá vé vừa thay đổi, bạn xem lại giá mới rồi mua nhé"
PRICE_HELD = "Đang có người giữ chỗ để mua vé trong tin. Bạn chờ họ thanh toán xong (tối đa {n} phút) rồi đổi giá nhé"
EVENT_CLOSED = "Sự kiện không còn mở bán"
ALREADY_LISTED = "Vé đã nằm trong tin bán khác"
NOT_FOUND = "Không tìm thấy tin bán lại"


def _after_lock() -> None:
    """Móc cho test tranh chấp (tests/concurrency.race): gọi ngay sau khi giành được khoá"""


def fee_of(price: int, fee_pct: int) -> int:
    """Phí một vé người bán trả (làm tròn xuống)"""
    return price * fee_pct // 100


def _vnd(n: int) -> str:
    return f"{n:,}".replace(",", ".") + " ₫"


def _new_listing_id(db: Session) -> str:
    while True:
        lid = "RSL" + "".join(secrets.choice("0123456789") for _ in range(9))
        if db.get(ResaleListing, lid) is None:
            return lid


def _listed_ticket_exists():
    """Vé đang nằm trong một tin còn mở (tin listed của suất CHƯA bắt đầu) → bị khoá"""
    return (exists().where(ResaleListingTicket.ticket_code == Ticket.code, ResaleListingTicket.status.in_(("listed", "held")),
                           ResaleListing.id == ResaleListingTicket.listing_id,
                           ResaleListing.status.in_(("listed", "cancelled")),  # 'cancelled' + vé 'held': đơn giữ chỗ còn sống
                           Show.event_id == ResaleListing.event_id, Show.id == ResaleListing.show_id,
                           Show.starts_at > func.now()))


def locked_codes(db: Session, codes: list[str]) -> dict[str, str]:
    """{mã vé: mã tin} của các vé đang được đăng bán (tin còn mở)"""
    if not codes:
        return {}
    rows = db.execute(
        select(ResaleListingTicket.ticket_code, ResaleListing.id)
        .join(ResaleListing, ResaleListing.id == ResaleListingTicket.listing_id)
        .join(Show, (Show.event_id == ResaleListing.event_id) & (Show.id == ResaleListing.show_id))
        .where(ResaleListingTicket.ticket_code.in_(codes), ResaleListingTicket.status.in_(("listed", "held")),
               ResaleListing.status.in_(("listed", "cancelled")), Show.starts_at > func.now()))
    return {code: lid for code, lid in rows}


# ------------------------------------------------------------------ đăng bán / gỡ tin
def _check_price_type(price: Any) -> None:
    if isinstance(price, bool) or not isinstance(price, int):
        raise HTTPException(400, "Giá bán lại không hợp lệ")


def _check_price_range(price: int, face: int) -> None:
    if price < PRICE_MIN:
        raise HTTPException(400, f"Giá bán lại tối thiểu {_vnd(PRICE_MIN)}")
    if price > face:
        raise HTTPException(400, f"Giá bán lại không được cao hơn giá gốc {_vnd(face)}")


def create_listing(db: Session, user: User, ticket_codes: Any, price: Any, allow_partial: Any) -> ResaleListing:
    codes = ticket_codes if isinstance(ticket_codes, list) else []
    if not codes or not all(isinstance(c, str) for c in codes) or len(set(codes)) != len(codes) \
            or len(codes) > MAX_TICKETS:
        raise HTTPException(400, f"Chọn từ 1 đến {MAX_TICKETS} vé để đăng bán")
    _check_price_type(price)
    now = manage.now_utc()
    rows = db.execute(
        select(Ticket, Order, Show, Event)
        .join(Order, Order.id == Ticket.order_id)
        .join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
        .join(Event, Event.id == Ticket.event_id)
        .where(Ticket.code.in_(codes), Order.user_id == user.id)
        # Khoá dòng vé (sắp theo mã để không deadlock): soát vé ở cổng cũng khoá dòng này trước khi kiểm tra
        # "vé đang đăng bán" → đăng bán và soát vé cùng lúc thì một bên phải chờ, không thể cùng thành công.
        .order_by(Ticket.code).with_for_update(of=Ticket)).all()
    if len(rows) != len(codes):
        raise HTTPException(400, "Vé không thuộc tài khoản của bạn")
    for t, o, s, e in rows:
        if o.status != "paid" or e.status == "cancelled":
            raise HTTPException(400, "Vé thuộc đơn đã hoàn tiền hoặc sự kiện đã huỷ")
        if t.transferred_at is not None:
            raise HTTPException(400, "Vé đã được chuyển cho người khác")
        if o.kind == "gift":
            raise HTTPException(400, "Vé được tặng không bán lại được")
        if t.checked_in_at is not None:
            raise HTTPException(400, "Vé đã soát vào cổng, không bán lại được")
        if s.starts_at <= now:
            raise HTTPException(400, "Suất diễn đã bắt đầu, không bán lại được")
        if s.starts_at - now < timedelta(hours=RESALE_CUTOFF_HOURS):
            raise HTTPException(400, f"Chỉ đăng bán lại được trước giờ diễn ít nhất {RESALE_CUTOFF_HOURS} giờ")
    if len({(t.event_id, o.show_id, t.tier_id) for t, o, _s, _e in rows}) != 1:
        raise HTTPException(400, "Các vé trong một tin phải cùng suất và cùng hạng vé")
    face = min(t.price for t, *_ in rows)
    _check_price_range(price, face)
    if locked_codes(db, codes):
        raise HTTPException(409, ALREADY_LISTED)
    from app.services import refunds  # import muộn: refunds dùng resale

    if any(refunds.waiting(db, oid) for oid in {o.id for _t, o, _s, _e in rows}):
        raise HTTPException(409, refunds.WAITING)

    t0, o0 = rows[0][0], rows[0][1]
    listing = ResaleListing(id=_new_listing_id(db), seller_id=user.id, event_id=t0.event_id, show_id=o0.show_id,
                            tier_id=t0.tier_id, price=price, allow_partial=bool(allow_partial),
                            fee_pct=RESALE_FEE_PCT)
    db.add(listing)
    db.flush()
    db.add_all([ResaleListingTicket(listing_id=listing.id, ticket_code=c) for c in codes])
    try:
        db.flush()  # đăng cùng một vé ở hai tin cùng lúc: lần sau chờ rồi vướng uq_resale_ticket_listed
    except IntegrityError:
        raise HTTPException(409, ALREADY_LISTED) from None
    _after_lock()
    return listing


def _lock_listing(db: Session, listing_id: Any) -> ResaleListing | None:
    if not isinstance(listing_id, str):
        return None
    return db.scalar(select(ResaleListing).where(ResaleListing.id == listing_id).with_for_update())


def cancel_listing(db: Session, user: User, listing_id: Any, *, as_admin: bool = False) -> ResaleListing:
    """Gỡ tin: vé còn bán → cancelled (mở khoá); vé đã bán giữ nguyên. Khoá dòng tin như lúc mua → một bên thắng."""
    listing = _lock_listing(db, listing_id)
    if listing is None or (listing.seller_id != user.id and not as_admin):
        raise HTTPException(404, NOT_FOUND)
    _after_lock()
    if listing.status != "listed":
        raise HTTPException(409, "Tin đã đóng, không gỡ được nữa")
    # Có người đang giữ chỗ: nhả đơn giữ chỗ của họ (vé 'held' → 'listed' rồi cancelled cùng cả tin). SKIP LOCKED: đơn đang được
    # thanh toán (đã bị khoá dòng) thì bỏ qua — complete_transfer sẽ thấy tin 'cancelled' và trả 409.
    from app.services import booking

    holding = select(ResaleListingTicket.held_order_id).where(ResaleListingTicket.listing_id == listing.id,
                                                               ResaleListingTicket.status == "held")
    due = select(Order.id).where(Order.id.in_(holding), Order.status == "pending")
    freed = list(db.scalars(update(Order).where(Order.id.in_(due.with_for_update(skip_locked=True)))
                            .values(status="expired").returning(Order.id)))
    booking.release_orders(db, freed)
    db.execute(update(ResaleListingTicket)
               .where(ResaleListingTicket.listing_id == listing.id, ResaleListingTicket.status == "listed")
               .values(status="cancelled"))
    listing.status, listing.closed_at = "cancelled", manage.now_utc()
    db.flush()
    return listing


def update_price(db: Session, user: User, listing_id: Any, price: Any) -> ResaleListing:
    """Đổi giá tin đang bán (chỉ người bán). Đang có người giữ chỗ → 409: đơn của họ theo giá cũ, mà lúc thanh toán sổ tiền
    tính theo giá của tin. Khoá dòng tin như lúc mua → không ai giữ chỗ chen vào giữa chừng."""
    from app.services import booking

    _check_price_type(price)
    listing = _lock_listing(db, listing_id)
    if listing is None or listing.seller_id != user.id:
        raise HTTPException(404, NOT_FOUND)
    _after_lock()
    if listing.status != "listed" or db.get(Show, (listing.event_id, listing.show_id)).starts_at <= manage.now_utc():
        raise HTTPException(409, "Tin đã đóng, không đổi giá được nữa")
    booking.release_expired(db, event_id=listing.event_id, show_id=listing.show_id)
    if db.scalar(select(exists().where(ResaleListingTicket.listing_id == listing.id, ResaleListingTicket.status == "held"))):
        raise HTTPException(409, PRICE_HELD.format(n=settings.hold_minutes))
    face = db.scalar(select(func.min(Ticket.price)).join(ResaleListingTicket, ResaleListingTicket.ticket_code == Ticket.code)
                     .where(ResaleListingTicket.listing_id == listing.id))
    _check_price_range(price, face)
    listing.price = price
    db.flush()
    return listing


# ------------------------------------------------------------------ JSON
def listing_json(db: Session, listings: list[ResaleListing], viewer_id: int | None) -> list[dict]:
    """Thẻ tin bán lại — dùng chung cho người mua và người bán (KHÔNG có mã vé)"""
    if not listings:
        return []
    ids = [lst.id for lst in listings]
    events = {e.id: e for e in db.scalars(select(Event).where(Event.id.in_({lst.event_id for lst in listings})))}
    shows = {(s.event_id, s.id): s for s in db.scalars(
        select(Show).where(Show.event_id.in_({lst.event_id for lst in listings})))}
    tiers = {(t.event_id, t.id): (t, color) for t, color in db.execute(
        select(TicketTier, MapGroup.color)
        .join(Event, Event.id == TicketTier.event_id)
        .outerjoin(MapGroup, (MapGroup.map_id == Event.map_id) & (MapGroup.id == TicketTier.group_id))
        .where(TicketTier.event_id.in_({lst.event_id for lst in listings})))}
    lines: dict[str, list] = defaultdict(list)
    for rlt, t, seat in db.execute(
        select(ResaleListingTicket, Ticket, MapSeat)
        .join(Ticket, Ticket.code == ResaleListingTicket.ticket_code)
        .join(Event, Event.id == Ticket.event_id)
        .outerjoin(MapSeat, (MapSeat.map_id == Event.map_id) & (MapSeat.id == Ticket.seat_id))
        .where(ResaleListingTicket.listing_id.in_(ids))
        .order_by(MapSeat.sort_order, Ticket.code)
    ):
        lines[rlt.listing_id].append((rlt, t, seat))

    # Tiền đã nhận lấy từ sổ: giá tin có thể đã đổi sau khi bán một phần
    earned = dict(db.execute(select(ResaleEarning.listing_id, func.sum(ResaleEarning.net))
                             .where(ResaleEarning.listing_id.in_(ids)).group_by(ResaleEarning.listing_id)).all())

    from app.services import booking  # import muộn

    held_cache: dict[tuple, dict[str, int]] = {}  # (sự kiện, suất) → vé người xem đang giữ theo hạng (cho maxBuy)
    out = []
    for lst in listings:
        tier, color = tiers[(lst.event_id, lst.tier_id)]
        show, ev = shows[(lst.event_id, lst.show_id)], events[lst.event_id]
        rows = lines[lst.id]
        open_rows = [(r, t, s) for r, t, s in rows if r.status == "listed"]
        sold = [r for r, _t, _s in rows if r.status == "sold"]
        original = min((t.price for _r, t, _s in rows), default=tier.price)
        out.append({
            "id": lst.id, "slug": ev.slug, "title": ev.title,
            "tier": {"id": tier.id, "name": tier.name, "color": color},
            "allowPartial": lst.allow_partial, "qty": len(open_rows), "soldQty": len(sold),
            "heldQty": sum(1 for r, _t, _s in rows if r.status == "held"),  # vé đang nằm trong đơn giữ chỗ của người mua
            "seats": [{"id": s.id, "row": s.row_label, "num": s.num} for _r, _t, s in open_rows if s is not None],
            "showId": lst.show_id, "start": iso_vn(show.starts_at), "startTime": hhmm(show.starts_at),
            "price": lst.price, "originalPrice": original,
            "discountPct": round((original - lst.price) * 100 / original) if original else 0,
            "status": "closed" if lst.status == "listed" and show.starts_at <= manage.now_utc() else lst.status,
            "feePct": lst.fee_pct, "netPrice": lst.price - fee_of(lst.price, lst.fee_pct),
            "earned": int(earned.get(lst.id, 0)), "createdAt": iso_vn(lst.created_at),
            "mine": viewer_id is not None and lst.seller_id == viewer_id,
            "maxBuy": None,
        })
        if viewer_id is not None and lst.seller_id != viewer_id:  # còn mua thêm được bao nhiêu vé hạng này (hạn mức tài khoản)
            key = (lst.event_id, lst.show_id)
            if key not in held_cache:
                held_cache[key] = booking.held_by_tier(db, viewer_id, lst.event_id, lst.show_id)
            out[-1]["maxBuy"] = max(0, min(len(open_rows), booking.tier_cap(tier) - held_cache[key].get(lst.tier_id, 0)))
    return out


def mine(db: Session, user: User) -> dict:
    """Trang người bán: vé có thể bán lại (nhóm theo sự kiện / suất / hạng), các tin của tôi, tổng tiền đã nhận"""
    seat_alias = MapSeat
    rows = db.execute(
        select(Ticket, Order, Show, Event, TicketTier, MapGroup.color, seat_alias)
        .join(Order, Order.id == Ticket.order_id)
        .join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
        .join(Event, Event.id == Ticket.event_id)
        .join(TicketTier, (TicketTier.event_id == Ticket.event_id) & (TicketTier.id == Ticket.tier_id))
        .outerjoin(MapGroup, (MapGroup.map_id == Event.map_id) & (MapGroup.id == TicketTier.group_id))
        .outerjoin(seat_alias, (seat_alias.map_id == Event.map_id) & (seat_alias.id == Ticket.seat_id))
        .where(Order.user_id == user.id, Order.status == "paid", Order.kind != "gift", Event.status != "cancelled",
               Ticket.checked_in_at.is_(None), Ticket.transferred_at.is_(None),
               Show.starts_at > func.now() + timedelta(hours=RESALE_CUTOFF_HOURS), ~_listed_ticket_exists(),
               ~exists().where(RefundRequest.order_id == Order.id, RefundRequest.status == "pending"))
        .order_by(Show.starts_at, Event.id, TicketTier.sort_order, seat_alias.sort_order, Ticket.code)).all()
    groups: dict[tuple, dict] = {}
    for t, o, s, e, tier, color, seat in rows:
        key = (e.id, s.id, tier.id)
        g = groups.get(key)
        if g is None:
            g = groups[key] = {"slug": e.slug, "title": e.title, "posterUrl": e.poster_url, "showId": s.id,
                               "start": iso_vn(s.starts_at), "startTime": hhmm(s.starts_at), "venue": e.venue,
                               "tierId": tier.id, "tierName": tier.name, "color": color, "tickets": []}
        g["tickets"].append({"code": t.code, "price": t.price, "orderId": o.id,
                             "seat": {"row": seat.row_label, "num": seat.num} if seat is not None else None})
    listings = db.scalars(select(ResaleListing).where(ResaleListing.seller_id == user.id)
                          .order_by(ResaleListing.created_at.desc(), ResaleListing.id)).all()
    cards = listing_json(db, list(listings), user.id)
    return {"eligible": list(groups.values()), "listings": cards, "earnedTotal": sum(c["earned"] for c in cards),
            "balance": resale_payouts.balance(db, user.id),
            "feePct": RESALE_FEE_PCT, "cutoffHours": RESALE_CUTOFF_HOURS}


# ------------------------------------------------------------------ mua lại
def _select(db: Session, user: User, listing_id: Any, qty: Any, seat_ids: Any):
    """Phần chung của giữ chỗ và mua một bước: khoá users → tin, kiểm tra điều kiện, chọn vé theo ghế / số lượng và
    kiểm hạn mức tài khoản. Trả (tin, [mã vé đã chọn], số vé còn bán của tin)."""
    from app.services import booking  # import muộn: booking import nhiều service khác

    # Thứ tự khoá như booking (users → …): hai lần mua song song của MỘT tài khoản xếp hàng ở đây, không cùng lọt hạn mức
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    listing = _lock_listing(db, listing_id)
    if listing is None:
        raise HTTPException(404, NOT_FOUND)
    _after_lock()
    if listing.status != "listed":
        raise HTTPException(409, SOLD_TO_OTHER)
    show = db.get(Show, (listing.event_id, listing.show_id))
    if show.starts_at <= manage.now_utc():
        raise HTTPException(409, "Suất diễn đã bắt đầu, tin bán lại đã đóng")
    if listing.seller_id == user.id:
        raise HTTPException(400, "Không thể mua tin của chính bạn")
    if db.get(Event, listing.event_id).status != "approved":
        raise HTTPException(409, EVENT_CLOSED)

    # Nhả lười đơn giữ chỗ quá hạn của suất (vé 'held' quá hạn về 'listed') và đơn đang giữ cũ của CHÍNH người mua ở suất này
    booking.release_expired(db, event_id=listing.event_id, show_id=listing.show_id)
    freed = list(db.scalars(update(Order).where(Order.user_id == user.id, Order.event_id == listing.event_id,
                                                Order.show_id == listing.show_id, Order.status == "pending")
                            .values(status="expired").returning(Order.id)))
    booking.release_orders(db, freed)
    if db.scalar(select(exists().where(Order.id.in_(freed), Order.kind == "primary"))):
        event_queue.release(db, user.id, listing.event_id)  # bỏ vé thường để mua vé bán lại: trả chỗ phòng chờ

    open_rows = db.execute(
        select(ResaleListingTicket.ticket_code, Ticket.seat_id)
        .join(Ticket, Ticket.code == ResaleListingTicket.ticket_code)
        .where(ResaleListingTicket.listing_id == listing.id, ResaleListingTicket.status == "listed")
        .order_by(Ticket.code)).all()
    if not open_rows:  # mọi vé còn lại đang bị đơn giữ chỗ khác giữ
        raise HTTPException(409, SOLD_TO_OTHER)
    by_seat = {seat: code for code, seat in open_rows if seat is not None}
    if isinstance(seat_ids, list) and seat_ids:  # mua lẻ theo ghế
        if not all(isinstance(s, str) for s in seat_ids) or len(set(seat_ids)) != len(seat_ids):
            raise HTTPException(400, "Danh sách ghế không hợp lệ")
        if any(s not in by_seat for s in seat_ids):
            raise HTTPException(409, SOLD_TO_OTHER)
        codes = [by_seat[s] for s in seat_ids]
    elif qty is not None:
        if isinstance(qty, bool) or not isinstance(qty, int) or qty < 1:
            raise HTTPException(400, "Số vé không hợp lệ")
        if qty > len(open_rows):
            raise HTTPException(400, f"Tin chỉ còn {len(open_rows)} vé")
        codes = [code for code, _seat in open_rows[:qty]]
    else:
        codes = [code for code, _seat in open_rows]
    if not listing.allow_partial and len(codes) != len(open_rows):
        raise HTTPException(400, f"Tin này chỉ bán cả {len(open_rows)} vé")

    n = len(codes)
    tier = db.get(TicketTier, (listing.event_id, listing.tier_id))
    have = booking.held_by_tier(db, user.id, listing.event_id, listing.show_id).get(listing.tier_id, 0)
    if have + n > booking.tier_cap(tier):
        raise HTTPException(409, f"Bạn đã có {have} vé {tier.name} cho suất này — tối đa {booking.tier_cap(tier)} vé mỗi tài khoản")
    return listing, codes, len(open_rows)


def hold(db: Session, user: User, listing_id: Any, qty: Any, seat_ids: Any, seen_price: Any = None) -> Order:
    """Giữ chỗ mua lại (giống luồng đặt vé thường): đơn 'pending' kind 'resale' hạn hold_minutes, vé đã chọn → 'held'.
    KHÔNG đụng tier_stock / seat_holds (ghế vẫn thuộc đơn người bán tới lúc thanh toán xong)."""
    from app.services import booking

    listing, codes, _n_open = _select(db, user, listing_id, qty, seat_ids)
    if seen_price is not None and seen_price != listing.price:  # người bán vừa đổi giá, trang người mua còn giá cũ
        raise HTTPException(409, PRICE_CHANGED)
    n = len(codes)
    order = Order(id=booking.new_order_id(db), user_id=user.id, event_id=listing.event_id, show_id=listing.show_id,
                  subtotal=listing.price * n, discount=0, total=listing.price * n, status="pending", kind="resale",
                  expires_at=func.now() + timedelta(minutes=settings.hold_minutes))  # giờ của CSDL
    db.add(order)
    db.flush()
    db.refresh(order, ["expires_at"])
    db.add(OrderItem(order_id=order.id, event_id=listing.event_id, tier_id=listing.tier_id, price=listing.price, qty=n))
    got = db.scalars(update(ResaleListingTicket)
                     .where(ResaleListingTicket.listing_id == listing.id, ResaleListingTicket.ticket_code.in_(codes),
                            ResaleListingTicket.status == "listed")
                     .values(status="held", held_order_id=order.id).returning(ResaleListingTicket.ticket_code)).all()
    if len(got) != n:
        raise HTTPException(409, SOLD_TO_OTHER)
    db.flush()
    return order


def complete_transfer(db: Session, order: Order) -> None:
    """Thanh toán xong đơn 'resale' (gọi từ booking.confirm_order trong cùng transaction, đơn đã 'paid'): chuyển nhượng CÓ ĐIỀU
    KIỆN các vé 'held' của đơn — chỉ vé chưa soát + chưa chuyển (khoá luôn dòng vé); thiếu vé nào → 409, huỷ cả giao dịch
    (đơn về 'pending'). Vé mới mã mới giữ ghế / giá in; ghế đổi chủ ở seat_holds; tin 'sold' khi không còn vé listed / held."""
    from app.services import booking

    rows = db.execute(select(ResaleListingTicket.listing_id, ResaleListingTicket.ticket_code)
                      .where(ResaleListingTicket.held_order_id == order.id, ResaleListingTicket.status == "held")
                      .order_by(ResaleListingTicket.ticket_code)).all()
    if not rows:
        raise HTTPException(409, SOLD_TO_OTHER)
    listing = _lock_listing(db, rows[0][0])
    _after_lock()
    if listing.status != "listed":  # người bán gỡ tin (hoặc tin đóng) sau khi đơn giữ chỗ đã tạo
        raise HTTPException(409, SOLD_TO_OTHER)
    codes = [code for _lid, code in rows]
    n = len(codes)
    now = manage.now_utc()
    moved = db.scalars(update(Ticket)
                       .where(Ticket.code.in_(codes), Ticket.checked_in_at.is_(None), Ticket.transferred_at.is_(None))
                       .values(transferred_at=now).returning(Ticket.code)).all()
    if len(moved) != n:
        raise HTTPException(409, TICKET_USED)
    old = {t.code: t for t in db.scalars(select(Ticket).where(Ticket.code.in_(codes)))}
    new_codes = booking._new_ticket_codes(db, n)
    for code, new_code in zip(codes, new_codes):
        t = old[code]
        db.add(Ticket(code=new_code, order_id=order.id, event_id=t.event_id, tier_id=t.tier_id, price=t.price,
                      seat_id=t.seat_id))
    db.flush()
    for code, new_code in zip(codes, new_codes):
        hit = db.scalar(update(ResaleListingTicket)
                        .where(ResaleListingTicket.listing_id == listing.id, ResaleListingTicket.ticket_code == code,
                               ResaleListingTicket.status == "held", ResaleListingTicket.held_order_id == order.id)
                        .values(status="sold", buyer_order_id=order.id, new_ticket_code=new_code, held_order_id=None)
                        .returning(ResaleListingTicket.ticket_code))
        if hit is None:
            raise HTTPException(409, SOLD_TO_OTHER)
    seats = [old[c].seat_id for c in codes if old[c].seat_id is not None]
    if seats:  # ghế vẫn tính là đã bán, chỉ đổi chủ
        db.execute(update(SeatHold).where(SeatHold.event_id == listing.event_id, SeatHold.show_id == listing.show_id,
                                          SeatHold.seat_id.in_(seats)).values(order_id=order.id))
    left = db.scalar(select(func.count()).select_from(ResaleListingTicket)
                     .where(ResaleListingTicket.listing_id == listing.id,
                            ResaleListingTicket.status.in_(("listed", "held"))))
    if left == 0 and listing.status == "listed":
        listing.status, listing.closed_at = "sold", now
    resale_payouts.record_earning(db, listing, order, n)  # escrow: sàn giữ tiền, người bán chờ giải ngân
    db.flush()


def buy(db: Session, user: User, listing_id: Any, qty: Any, seat_ids: Any, method: Any, buyer: Any) -> Order:
    """Mua một bước = giữ chỗ + xác nhận ngay (cho test / script; API công khai dùng hold → /orders/{id}/confirm)."""
    from app.services import booking

    booking.validate_buyer(buyer, method)  # sai thông tin người mua → 400 trước khi giữ chỗ
    order = hold(db, user, listing_id, qty, seat_ids)
    return booking.confirm_order(db, user, order.id, buyer=buyer, method=method, coupon=None)


# ------------------------------------------------------------------ đọc công khai
SORTS = {
    "price_asc": (ResaleListing.price.asc(), ResaleListing.created_at.asc()),
    "price_desc": (ResaleListing.price.desc(), ResaleListing.created_at.asc()),
    "newest": (ResaleListing.created_at.desc(),),
}


def _open_listings():
    """Tin còn mở: listed + suất chưa bắt đầu + còn ít nhất một vé listed"""
    has_ticket = exists().where(ResaleListingTicket.listing_id == ResaleListing.id,
                                ResaleListingTicket.status == "listed")
    return (select(ResaleListing)
            .join(Show, (Show.event_id == ResaleListing.event_id) & (Show.id == ResaleListing.show_id))
            .where(ResaleListing.status == "listed", Show.starts_at > func.now(), has_ticket))


def resale_counts(db: Session, event_ids: list[int]) -> dict[int, int]:
    """Số vé đang bán lại (tin còn mở) của từng sự kiện — "N vé bán lại" ở thẻ / trang sự kiện"""
    if not event_ids:
        return {}
    rows = db.execute(
        select(ResaleListing.event_id, func.count())
        .join(ResaleListingTicket, (ResaleListingTicket.listing_id == ResaleListing.id)
              & (ResaleListingTicket.status == "listed"))
        .join(Show, (Show.event_id == ResaleListing.event_id) & (Show.id == ResaleListing.show_id))
        .where(ResaleListing.event_id.in_(event_ids), ResaleListing.status == "listed", Show.starts_at > func.now())
        .group_by(ResaleListing.event_id))
    return {eid: int(n) for eid, n in rows}


def resale_events(db: Session) -> list[dict]:
    """Trang Vé đang bán lại (công khai): mỗi sự kiện còn vé bán lại một thẻ — số vé, giá thấp nhất, suất gần nhất có vé"""
    from app.services import booking  # import muộn
    from app.services.catalog import public_events_query

    if booking.release_expired(db):  # nhả lười đơn giữ chỗ quá hạn → vé 'held' hiện lại
        db.commit()
    found = (select(ResaleListing.event_id, func.count().label("n"), func.min(ResaleListing.price).label("low"),
                    func.min(Show.starts_at).label("start"))
             .join(ResaleListingTicket, (ResaleListingTicket.listing_id == ResaleListing.id)
                   & (ResaleListingTicket.status == "listed"))
             .join(Show, (Show.event_id == ResaleListing.event_id) & (Show.id == ResaleListing.show_id))
             .where(ResaleListing.status == "listed", Show.starts_at > func.now())
             .group_by(ResaleListing.event_id).subquery())
    rows = db.execute(public_events_query().join(found, found.c.event_id == Event.id)
                      .add_columns(found.c.n, found.c.low, found.c.start).order_by(found.c.start, Event.id))
    return [{"slug": e.slug, "title": e.title, "city": e.city, "venue": e.venue, "posterUrl": e.poster_url, "bannerUrl": e.banner_url,
             "start": iso_vn(start), "startTime": hhmm(start), "resaleCount": int(n), "minPrice": int(low)} for e, n, low, start in rows]


def event_listings(db: Session, slug: str, show: Any, tier: Any, sort: Any, partial: Any,
                   viewer_id: int | None) -> dict | None:
    """Trang vé bán lại của một sự kiện (công khai): thẻ sự kiện + suất / hạng có tin + danh sách tin đã lọc"""
    from app.services.catalog import public_events_query  # import muộn: catalog dùng resale_counts

    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        return None
    from app.services import booking  # import muộn

    if booking.release_expired(db, event_id=ev.id):  # nhả lười đơn giữ chỗ quá hạn → vé 'held' hiện lại
        db.commit()
    now = manage.now_utc()
    shows = db.scalars(select(Show).where(Show.event_id == ev.id, Show.active, Show.starts_at > now)
                       .order_by(Show.starts_at, Show.id)).all()
    base = _open_listings().where(ResaleListing.event_id == ev.id)
    tier_ids = set(db.scalars(base.with_only_columns(ResaleListing.tier_id)))
    stmt = base
    if isinstance(show, str) and show:
        stmt = stmt.where(ResaleListing.show_id == show)
    if isinstance(tier, str) and tier:
        stmt = stmt.where(ResaleListing.tier_id == tier)
    if partial in (1, "1", True, "true"):
        stmt = stmt.where(ResaleListing.allow_partial.is_(True))
    listings = db.scalars(stmt.order_by(*SORTS.get(sort, SORTS["price_asc"]), ResaleListing.id)).all()
    tiers = db.execute(
        select(TicketTier, MapGroup.color)
        .outerjoin(MapGroup, (MapGroup.map_id == ev.map_id) & (MapGroup.id == TicketTier.group_id))
        .where(TicketTier.event_id == ev.id, TicketTier.id.in_(tier_ids))
        .order_by(TicketTier.sort_order, TicketTier.id)).all()
    first = shows[0] if shows else None
    return {
        "event": {"slug": ev.slug, "title": ev.title, "posterUrl": ev.poster_url, "venue": ev.venue,
                  "address": public_address(ev), "isOnline": bool(ev.is_online), "city": ev.city, "start": iso_vn(first.starts_at) if first else None,
                  "startTime": hhmm(first.starts_at) if first else None,
                  "endTime": hhmm(first.end_time) if first else None},
        "shows": [{"id": s.id, "start": iso_vn(s.starts_at), "startTime": hhmm(s.starts_at)} for s in shows],
        "tiers": [{"id": t.id, "name": t.name, "color": color} for t, color in tiers],
        "listings": listing_json(db, list(listings), viewer_id),
    }


def ticket_resale_info(db: Session, codes: list[str]) -> dict[str, dict]:
    """{mã vé: {status listed|sold, listingId, price}} cho "Vé của tôi" (tin hết hạn / đã gỡ không tính)"""
    if not codes:
        return {}
    rows = db.execute(
        select(ResaleListingTicket.ticket_code, ResaleListingTicket.status, ResaleListing.id, ResaleListing.price,
               ResaleListing.status, Show.starts_at)
        .join(ResaleListing, ResaleListing.id == ResaleListingTicket.listing_id)
        .join(Show, (Show.event_id == ResaleListing.event_id) & (Show.id == ResaleListing.show_id))
        .where(ResaleListingTicket.ticket_code.in_(codes), ResaleListingTicket.status.in_(("listed", "held", "sold"))))
    now = manage.now_utc()
    out: dict[str, dict] = {}
    for code, status, lid, price, lst_status, starts_at in rows:
        if status == "held":  # đang bị một đơn giữ chỗ giữ → với người bán vẫn là "đang bán"
            status = "listed"
        elif status == "listed" and (lst_status != "listed" or starts_at <= now):
            continue
        out[code] = {"status": status, "listingId": lid, "price": price}
    return out


def close_event_listings(db: Session, event_id: int) -> int:
    """Sự kiện bị huỷ: đóng mọi tin còn mở (vé chưa bán → cancelled). Đơn bán lại đã trả được hoàn cùng đơn thường."""
    ids = db.scalars(update(ResaleListing)
                     .where(ResaleListing.event_id == event_id, ResaleListing.status == "listed")
                     .values(status="cancelled", closed_at=func.now()).returning(ResaleListing.id)).all()
    if ids:
        db.execute(update(ResaleListingTicket)
                   .where(ResaleListingTicket.listing_id.in_(ids), ResaleListingTicket.status == "listed")
                   .values(status="cancelled"))
    return len(ids)
