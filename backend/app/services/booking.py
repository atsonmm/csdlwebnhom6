"""Đặt vé: mã đơn / mã vé, JSON đơn hàng (giống toOrderJson của bản Node), tạo đơn chống bán trùng."""
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import and_, delete, func, or_, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.catalog import Event, MapSeat, Show, TicketTier
from app.models.gifts import TicketGift
from app.models.questions import OrderAnswer
from app.models.sales import Coupon, Order, OrderItem, SeatHold, Ticket, TierStock
from app.models.users import User
from app.schemas.booking import OrderIn  # noqa: F401  (body request, dùng lại tên booking.OrderIn)
from app.config.rules import MAX_PER_ORDER
from app.config.settings import settings
from app.services import event_queue
from app.services.catalog import public_events_query
from app.utils.timefmt import hhmm, iso_vn
from app.utils.online import join_info, public_address
from app.utils.validators import as_str, is_phone, new_email, normalize_phone, person_error, person_name

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # bỏ I, O, 0, 1 cho dễ đọc
PAYMENT_METHODS = ("qr", "wallet", "card")
# Chống phe vé (spec 2026-11-11-one-tier-per-order): một đơn một hạng; hạn mức theo tài khoản / suất / hạng
ONE_TIER = "Bạn chỉ có thể chọn vé trong 1 khu vực mỗi đơn"


def _after_lock() -> None:
    """Móc cho test tranh chấp (tests/concurrency.race): gọi ngay sau khi khoá dòng users của người mua"""


def tier_cap(tier: TicketTier) -> int:
    """Hạn mức một hạng: max_per_order của BTC, không vượt trần chung MAX_PER_ORDER (hạng cũ có thể > 10)"""
    return min(tier.max_per_order, MAX_PER_ORDER)


def held_by_tier(db: Session, user_id: int, event_id: int, show_id: str) -> dict[str, int]:
    """{hạng: số vé đang giữ} của một tài khoản ở một suất — vé thuộc đơn 'paid' (mua từ BTC HOẶC mua lại ở chợ bán lại),
    chưa chuyển nhượng. Đơn đã hoàn / huỷ và vé đã bán đi không tính. (2026-11-22: vé mua lại nay tính, để không lách hạn mức.)"""
    rows = db.execute(
        select(Ticket.tier_id, func.count())
        .join(Order, Order.id == Ticket.order_id)
        .where(Order.user_id == user_id, Order.event_id == event_id, Order.show_id == show_id,
               Order.status == "paid", Ticket.transferred_at.is_(None))
        .group_by(Ticket.tier_id))
    return {tid: int(n) for tid, n in rows}


# ---------------------------------------------------------------- mã đơn / mã vé
def random_code(n: int) -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(n))


def new_order_id(db: Session) -> str:
    while True:
        oid = "TN" + random_code(8)
        if db.get(Order, oid) is None:
            return oid


def new_ticket_code(db: Session) -> str:
    """Mã check-in dạng "K7QF-29XM": mỗi vé một mã, không trùng"""
    while True:
        c = random_code(8)
        code = f"{c[:4]}-{c[4:]}"
        if db.get(Ticket, code) is None:
            return code


# ---------------------------------------------------------------- đơn hàng → JSON
def usable(t: dict) -> bool:
    """Vé còn dùng được: chưa bán lại, không đang đăng bán"""
    return not t["transferredAt"] and (t["resale"] or {}).get("status") != "listed"


def orders_json(db: Session, orders: list[Order]) -> list[dict]:
    """JSON cho nhiều đơn bằng 4 truy vấn (sự kiện, suất, dòng đơn, vé)"""
    if not orders:
        return []
    ids = [o.id for o in orders]
    events = {e.id: e for e in db.scalars(select(Event).where(Event.id.in_({o.event_id for o in orders})))}
    shows = {(s.event_id, s.id): s for s in db.scalars(
        select(Show).where(tuple_(Show.event_id, Show.id).in_({(o.event_id, o.show_id) for o in orders})))}

    items: dict[str, list[dict]] = {i: [] for i in ids}
    for it, name in db.execute(
        select(OrderItem, TicketTier.name)
        .join(TicketTier, (TicketTier.event_id == OrderItem.event_id) & (TicketTier.id == OrderItem.tier_id))
        .where(OrderItem.order_id.in_(ids))
        .order_by(TicketTier.sort_order, TicketTier.id)
    ):
        items[it.order_id].append({"tierId": it.tier_id, "name": name, "price": it.price, "qty": it.qty})

    tickets: dict[str, list[dict]] = {i: [] for i in ids}
    for t, name, seat_label in db.execute(
        select(Ticket, TicketTier.name, MapSeat.label)
        .join(TicketTier, (TicketTier.event_id == Ticket.event_id) & (TicketTier.id == Ticket.tier_id))
        .join(Event, Event.id == Ticket.event_id)
        .outerjoin(MapSeat, (MapSeat.map_id == Event.map_id) & (MapSeat.id == Ticket.seat_id))
        .where(Ticket.order_id.in_(ids))
        .order_by(TicketTier.sort_order, MapSeat.sort_order, Ticket.code)
    ):
        tickets[t.order_id].append({"code": t.code, "tierId": t.tier_id, "name": name, "price": t.price,
                                    "seat": seat_label, "checkedInAt": iso_vn(t.checked_in_at),
                                    "transferredAt": iso_vn(t.transferred_at)})
    from app.services.resale import ticket_resale_info  # import muộn: resale import booking

    codes = [t["code"] for lst in tickets.values() for t in lst]
    info = ticket_resale_info(db, codes)
    gifts = db.scalars(select(TicketGift).where(or_(TicketGift.ticket_code.in_(codes), TicketGift.new_ticket_code.in_(codes)))).all()
    given, received = {g.ticket_code: g.to_email for g in gifts}, {g.new_ticket_code: g.from_contact for g in gifts}
    for lst in tickets.values():
        for t in lst:
            t["resale"], t["giftedTo"] = info.get(t["code"]), given.get(t["code"])
    from app.services import refunds  # import muộn: refunds import booking

    asked = refunds.latest(db, ids)

    out = []
    for o in orders:
        ev, show = events[o.event_id], shows[(o.event_id, o.show_id)]
        out.append({
            "id": o.id, "slug": ev.slug, "title": ev.title, "showId": o.show_id,
            "start": iso_vn(show.starts_at), "startTime": hhmm(show.starts_at), "endTime": hhmm(show.end_time),
            "venue": ev.venue, "address": public_address(ev), "isOnline": bool(ev.is_online),
            "joinInfo": join_info(ev) if o.status == "paid" and (asked.get(o.id) or {}).get("status") != "pending" and any(usable(t) for t in tickets[o.id]) else None,
            "items": items[o.id], "tickets": tickets[o.id],
            "subtotal": o.subtotal, "discount": o.discount, "coupon": o.coupon_code, "total": o.total,
            "method": o.method, "status": o.status, "kind": o.kind, "refundedAt": iso_vn(o.refunded_at),
            "giftFrom": next((received[t["code"]] for t in tickets[o.id] if t["code"] in received), None),
            "refundAmount": (o.total if o.refund_amount is None else o.refund_amount) if o.status == "refunded" else None,
            "refundRequest": asked.get(o.id),
            "eventStatus": ev.status, "cancelReason": ev.cancel_reason, "cancelledBy": ev.cancelled_by,
            "buyer": {"name": o.buyer_name, "email": o.buyer_email, "phone": o.buyer_phone},
            "createdAt": iso_vn(o.created_at),
        })
    return out


def user_orders(db: Session, user_id: int) -> list[dict]:
    rows = db.scalars(select(Order).where(Order.user_id == user_id, Order.status.notin_(HOLD_STATUSES))  # đang giữ chỗ ≠ vé
                      .order_by(Order.created_at.desc(), Order.id.desc()))
    return orders_json(db, list(rows))


# ---------------------------------------------------------------- tạo đơn
# OrderIn chuyển sang app/schemas (body request) — giữ tên ở đây cho mã cũ
def _qty(v: Any) -> int | None:
    """Giống Number(v) + Number.isInteger của Node: 2, "2", 2.0 hợp lệ; 1.5, true, "abc" không"""
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, float):
        return int(v) if v.is_integer() else None
    if isinstance(v, str):
        try:
            f = float(v.strip())
        except ValueError:
            return None
        return int(f) if f.is_integer() else None
    return None


def _vnd(n: int) -> str:
    """500000 → "500.000" (định dạng vi-VN)"""
    return f"{n:,}".replace(",", ".")


def _tier_lines(db: Session, ev: Event, raw_items: Any) -> list[tuple[TicketTier, int]]:
    wanted: dict[str, int] = {}
    for it in raw_items if isinstance(raw_items, list) else []:
        qty = _qty(it.get("qty")) if isinstance(it, dict) else None
        if qty is None or qty <= 0:
            raise HTTPException(400, "Số lượng vé không hợp lệ")
        tid = as_str(it.get("tierId"))
        wanted[tid] = wanted.get(tid, 0) + qty
    if not wanted:
        raise HTTPException(400, "Vui lòng chọn ít nhất 1 vé")
    tiers = {t.id: t for t in db.scalars(select(TicketTier).where(TicketTier.event_id == ev.id, TicketTier.active))}
    lines = []
    for tid, qty in wanted.items():
        tier = tiers.get(tid)
        if tier is None or tier.seated:  # hạng bán theo ghế phải chọn ghế cụ thể
            raise HTTPException(400, "Hạng vé không hợp lệ")
        if qty > tier_cap(tier):
            raise HTTPException(400, f"{tier.name}: tối đa {tier_cap(tier)} vé mỗi đơn")
        lines.append((tier, qty))
    return lines


def _take_stock(db: Session, ev: Event, show: Show, lines: list[tuple[TicketTier, int]]) -> None:
    """Trừ kho NGUYÊN TỬ: UPDATE chỉ thành công khi còn đủ vé (presold + sold + qty <= capacity).
    Khoá dòng theo thứ tự tier_id để hai đơn mua chéo hạng vé không deadlock.
    Thất bại ở bất kỳ hạng nào → HTTPException; router rollback cả đơn (không trừ kho một phần)."""
    for tier, qty in sorted(lines, key=lambda line: line[0].id):
        key = (TierStock.event_id == ev.id, TierStock.show_id == show.id, TierStock.tier_id == tier.id)
        # Sự kiện của Ban tổ chức có thể chưa có dòng kho: tạo với sức chứa của hạng vé
        db.execute(insert(TierStock).values(event_id=ev.id, show_id=show.id, tier_id=tier.id,
                                            capacity=tier.capacity, presold=0, sold=0).on_conflict_do_nothing())
        taken = db.execute(
            update(TierStock)
            .where(*key, TierStock.presold + TierStock.sold + qty <= TierStock.capacity)
            .values(sold=TierStock.sold + qty)
            .returning(TierStock.tier_id)
        ).first()
        if taken is None:
            left = max(0, db.scalar(select(TierStock.capacity - TierStock.presold - TierStock.sold).where(*key)) or 0)
            raise HTTPException(409, f"{tier.name} chỉ còn {left} vé" if left else f"{tier.name} vừa hết vé")


def _seat_taken(seat: MapSeat) -> HTTPException:
    return HTTPException(409, f"Ghế {seat.row_label}{seat.num} ({seat.label}) vừa có người mua")


def _seat_lines(db: Session, ev: Event, show: Show, raw_seats: Any):
    """Ghế yêu cầu → [(hạng vé, số ghế)] và {hạng vé: [mã ghế]} (giữ thứ tự yêu cầu)"""
    ids = list(dict.fromkeys(as_str(s) for s in raw_seats)) if isinstance(raw_seats, list) else []
    if not ids:
        raise HTTPException(400, "Vui lòng chọn ít nhất 1 ghế")
    if len(ids) > MAX_PER_ORDER:
        raise HTTPException(400, f"Mỗi đơn tối đa {MAX_PER_ORDER} vé")
    seats = {s.id: s for s in db.scalars(select(MapSeat).where(MapSeat.map_id == ev.map_id, MapSeat.id.in_(ids)))}
    if any(i not in seats for i in ids):
        raise HTTPException(400, "Ghế không hợp lệ")
    held = set(db.scalars(select(SeatHold.seat_id).where(SeatHold.event_id == ev.id, SeatHold.show_id == show.id,
                                                         SeatHold.seat_id.in_(ids))))
    for i in ids:
        if i in held:
            raise _seat_taken(seats[i])
    tiers = {t.id: t for t in db.scalars(select(TicketTier).where(TicketTier.event_id == ev.id, TicketTier.active))}
    by_tier: dict[str, list[str]] = {}
    for i in ids:
        group = seats[i].group_id
        if group not in tiers or not tiers[group].seated:
            raise HTTPException(400, "Hạng vé không hợp lệ")
        by_tier.setdefault(group, []).append(i)
    for g, v in by_tier.items():  # hạng bán theo ghế cũng có hạn mức mỗi đơn như hạng bán theo số lượng
        if len(v) > tier_cap(tiers[g]):
            raise HTTPException(400, f"{tiers[g].name}: tối đa {tier_cap(tiers[g])} vé mỗi đơn")
    return [(tiers[g], len(v)) for g, v in by_tier.items()], by_tier


def _hold_seats(db: Session, ev: Event, show: Show, order: Order, seats_by_tier: dict[str, list[str]]) -> None:
    """Giữ ghế NGUYÊN TỬ: INSERT … ON CONFLICT DO NOTHING RETURNING.
    Ghế nào không được trả về = vừa có người khác giữ (khoá chính chặn trùng) → 409, router rollback cả đơn."""
    wanted = [s for ids in seats_by_tier.values() for s in ids]
    # Chèn theo thứ tự mã ghế CỐ ĐỊNH: hai đơn [A,B] và [B,A] luôn tranh ghế A trước → không deadlock
    got = set(db.scalars(
        insert(SeatHold)
        .values([{"event_id": ev.id, "show_id": show.id, "seat_id": s, "order_id": order.id} for s in sorted(wanted)])
        .on_conflict_do_nothing()
        .returning(SeatHold.seat_id)
    ))
    lost = next((s for s in wanted if s not in got), None)
    if lost is not None:
        raise _seat_taken(db.get(MapSeat, (ev.map_id, lost)))


def _discount(db: Session, raw_code: Any, subtotal: int, committed: str | None = None) -> tuple[int, str | None]:
    """committed: mã đã chốt vào đơn, vẫn nhận dù mã vừa bị tắt (khách có thể đã chuyển đúng số tiền giảm)"""
    code = as_str(raw_code).strip().upper()
    if not code:
        return 0, None
    c = db.scalar(select(Coupon).where(func.upper(Coupon.code) == code, or_(Coupon.active, Coupon.code == committed)))
    if c is None:
        raise HTTPException(400, "Mã giảm giá không tồn tại")
    if subtotal < c.min_order:
        raise HTTPException(400, f"Mã {c.code} chỉ áp dụng cho đơn từ {_vnd(c.min_order)} ₫")
    return min(c.amount, subtotal), c.code


def _new_ticket_codes(db: Session, n: int) -> list[str]:
    codes: list[str] = []
    while len(codes) < n:
        code = new_ticket_code(db)
        if code not in codes:
            codes.append(code)
    return codes


def validate_buyer_info(raw_buyer: Any) -> tuple[str, str, str]:
    """Họ tên + email + số điện thoại người nhận vé → (tên, email, sđt đã chuẩn hoá); bước Bảng câu hỏi dùng riêng"""
    buyer = raw_buyer if isinstance(raw_buyer, dict) else {}
    buyer_name = person_name(buyer.get("name"))
    buyer_email = new_email(buyer.get("email"))
    if buyer_name is None:
        raise HTTPException(400, person_error(buyer.get("name"), "Vui lòng nhập họ tên người nhận vé"))
    if buyer_email is None:
        raise HTTPException(400, "Email nhận vé không hợp lệ")
    if not is_phone(buyer.get("phone")):
        raise HTTPException(400, "Số điện thoại không hợp lệ")
    return buyer_name, buyer_email, normalize_phone(buyer.get("phone"))


def validate_buyer(raw_buyer: Any, raw_method: Any) -> tuple[str, str, str, str]:
    """Người nhận vé + phương thức thanh toán (dùng chung cho đặt vé và mua lại) → (tên, email, sđt, phương thức)"""
    name, email, phone = validate_buyer_info(raw_buyer)
    method = as_str(raw_method)
    if method not in PAYMENT_METHODS:
        raise HTTPException(400, "Phương thức thanh toán không hợp lệ")
    return name, email, phone, method


# ---------------------------------------------------------------- giữ chỗ 15 phút (spec 2026-11-11-checkout-hold-questions)
HOLD_GONE = "Đơn giữ chỗ đã hết hạn, vui lòng chọn lại vé"
HOLD_STATUSES = ("pending", "expired")  # chưa thanh toán: không phải doanh thu / vé / dòng sổ đơn


def release_orders(db: Session, order_ids: list[str]) -> None:
    """Trả kho + ghế của các đơn VỪA chuyển sang 'expired' (gọi đúng một lần cho mỗi đơn: chỉ nhận id do câu UPDATE
    có điều kiện trả về). Cộng lại tier_stock.sold theo thứ tự (event, show, tier) cố định để không deadlock."""
    _release_stock(db, order_ids)
    _release_seats_and_answers(db, order_ids)


def _release_stock(db: Session, order_ids: list[str]) -> None:
    """Phần KHO của release_orders: cộng lại tier_stock.sold của hạng bán theo số lượng (sắp theo event, show, tier)"""
    if not order_ids:
        return
    rows = db.execute(
        select(OrderItem.event_id, Order.show_id, OrderItem.tier_id, func.sum(OrderItem.qty))
        .join(Order, Order.id == OrderItem.order_id)
        .join(TicketTier, (TicketTier.event_id == OrderItem.event_id) & (TicketTier.id == OrderItem.tier_id))
        .where(OrderItem.order_id.in_(order_ids), TicketTier.seated.is_(False),
               Order.kind == "primary")  # đơn 'resale' không lấy kho của BTC → không trả kho
        .group_by(OrderItem.event_id, Order.show_id, OrderItem.tier_id)
        .order_by(OrderItem.event_id, Order.show_id, OrderItem.tier_id)).all()
    for event_id, show_id, tier_id, qty in rows:
        db.execute(update(TierStock)
                   .where(TierStock.event_id == event_id, TierStock.show_id == show_id, TierStock.tier_id == tier_id)
                   .values(sold=TierStock.sold - int(qty)))


def _release_seats_and_answers(db: Session, order_ids: list[str]) -> None:
    """Phần GHẾ + CÂU TRẢ LỜI của release_orders (đơn bỏ dở không để lại câu trả lời — FK RESTRICT sẽ chặn BTC xoá câu hỏi mãi)"""
    if not order_ids:
        return
    db.execute(delete(SeatHold).where(SeatHold.order_id.in_(order_ids)))
    db.execute(delete(OrderAnswer).where(OrderAnswer.order_id.in_(order_ids)))
    _release_resale_holds(db, order_ids)


def _release_resale_holds(db: Session, order_ids: list[str]) -> None:
    """Đơn 'resale' hết hạn / bị huỷ: vé 'held' của đơn về 'listed' (về 'cancelled' nếu người bán đã gỡ tin lúc đang giữ).
    Đơn kind 'primary' không có dòng nào → không làm gì."""
    from app.models.resale import ResaleListing, ResaleListingTicket  # import muộn: resale import booking

    mine = ResaleListingTicket.held_order_id.in_(order_ids)
    closed = select(ResaleListing.id).where(ResaleListing.status != "listed")
    db.execute(update(ResaleListingTicket).where(mine, ResaleListingTicket.listing_id.in_(closed))
               .values(status="cancelled", held_order_id=None))
    db.execute(update(ResaleListingTicket).where(mine).values(status="listed", held_order_id=None))


def _expire_due(db: Session, event_id: int | None, show_id: str | None) -> list[str]:
    """Chỉ phần ĐƠN: chuyển mọi đơn 'pending' quá hạn sang 'expired' (UPDATE có điều kiện + SKIP LOCKED: đơn đang được xác nhận,
    đã bị khoá dòng, thì bỏ qua) và trả về id. Kho / ghế do release_orders trả — tách ra để _hold khoá kho trước (thứ tự khoá)."""
    due = select(Order.id).where(Order.status == "pending", Order.expires_at <= func.now())
    if event_id is not None:
        due = due.where(Order.event_id == event_id)
    if show_id is not None:
        due = due.where(Order.show_id == show_id)
    return list(db.scalars(update(Order).where(Order.id.in_(due.with_for_update(skip_locked=True)))
                           .values(status="expired").returning(Order.id)))


def release_expired(db: Session, *, event_id: int | None = None, show_id: str | None = None) -> list[str]:
    """Nhả mọi đơn 'pending' đã quá hạn (có thể giới hạn theo sự kiện / suất); mỗi đơn chỉ được nhả một lần."""
    ids = _expire_due(db, event_id, show_id)
    _after_lock()  # móc cho test tranh chấp (xác nhận ↔ hết hạn)
    release_orders(db, ids)
    return ids


def _lock_stock(db: Session, event_id: int, show_id: str, tier_ids: set[str]) -> None:
    """Khoá các dòng kho CẦN DÙNG của một suất bằng MỘT câu SELECT … FOR UPDATE theo tier_id tăng dần. Mọi lượt giữ chỗ khoá theo cùng
    thứ tự, một lần, ngay trước khi cộng / trừ kho → không lượt nào giữ một dòng rồi chờ dòng của lượt kia (deadlock);
    người mua hạng khác nhau không phải chờ nhau."""
    if tier_ids:
        db.execute(select(TierStock.tier_id).where(TierStock.event_id == event_id, TierStock.show_id == show_id,
                                                   TierStock.tier_id.in_(sorted(tier_ids)))
                   .order_by(TierStock.tier_id).with_for_update())


def cancel_hold(db: Session, user: User, order_id: str) -> None:
    """"Chọn lại vé" / "Hủy đơn": chủ đơn nhả giữ chỗ ngay. Đơn không phải 'pending' của user → 404."""
    row = db.execute(update(Order).where(Order.id == order_id, Order.user_id == user.id, Order.status == "pending")
                     .values(status="expired").returning(Order.event_id, Order.kind)).one_or_none()
    if row is None:
        raise HTTPException(404, "Không tìm thấy đơn giữ chỗ")
    release_orders(db, [order_id])
    if row.kind == "primary":
        event_queue.release(db, user.id, row.event_id)


def hold_order(db: Session, user: User, body: OrderIn) -> Order:
    """Giữ chỗ: kiểm tra như create_order nhưng CHƯA cần người mua / phương thức / mã giảm giá. Trừ kho, giữ ghế, ghi dòng
    đơn, đặt hạn = now() + hold_minutes. KHÔNG sinh vé. Đơn đang giữ cũ của cùng người ở cùng suất bị nhả."""
    return _hold(db, user, body, check_buyer=False)


EVENT_NOT_FOUND = "Sự kiện không tồn tại"


def sellable_event(db: Session, slug: Any) -> Event:
    """Sự kiện công khai đang trong giờ bán, hoặc báo lỗi (dùng chung cho giữ vé và phòng chờ)"""
    ev = db.scalar(public_events_query().where(Event.slug == as_str(slug)))
    if ev is None:
        raise HTTPException(404, EVENT_NOT_FOUND)
    now = datetime.now(timezone.utc)
    if ev.sale_start is not None and ev.sale_start > now:
        raise HTTPException(400, "Sự kiện chưa mở bán")
    if ev.ticket_sale_end_at is not None and ev.ticket_sale_end_at <= now:  # giờ đóng bán (wizard, migration 0009)
        raise HTTPException(409, "Đã hết thời gian bán vé")
    return ev


def _hold(db: Session, user: User, body: OrderIn, *, check_buyer: bool) -> Order:
    ev = sellable_event(db, body.slug)
    now = datetime.now(timezone.utc)
    shows = db.scalars(select(Show).where(Show.event_id == ev.id, Show.active).order_by(Show.starts_at, Show.id)).all()
    sid = as_str(body.showId)
    show = next((s for s in shows if s.id == sid), None) if sid else (shows[0] if shows else None)
    if show is None:
        raise HTTPException(400, "Suất diễn không hợp lệ")
    if show.starts_at <= now:
        raise HTTPException(400, "Suất diễn này đã diễn ra")

    if check_buyer:  # bản một bước: kiểm tra người mua ở đúng chỗ cũ để giữ nguyên thứ tự báo lỗi
        validate_buyer(body.buyer, body.method)

    # Thứ tự khoá CỐ ĐỊNH: users → orders → ghế → tier_stock (các hạng cần dùng, theo tier_id). Khoá dòng users của người mua: hai
    # đơn của cùng một người (2 tab) xếp hàng ở đây, bên sau đếm được vé bên trước vừa commit; người khác không bị chặn.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    freed = _expire_due(db, ev.id, show.id)  # nhả lười đơn hết hạn của suất này (SKIP LOCKED)
    # Mỗi người MỘT đơn đang giữ cho mỗi suất: nhả đơn cũ TRƯỚC khi kiểm ghế / đếm hạn mức — chọn lại đúng ghế mình đang giữ
    # không bị báo "vừa có người mua", và đơn giữ chỗ không tự cộng dồn với chính nó.
    freed += list(db.scalars(update(Order).where(Order.user_id == user.id, Order.event_id == ev.id, Order.show_id == show.id,
                                                 Order.status == "pending").values(status="expired").returning(Order.id)))
    _release_seats_and_answers(db, freed)  # ghế trả ngay để bước kiểm ghế bên dưới thấy ghế cũ của chính mình là trống

    if ev.layout == "seats":
        lines, seats_by_tier = _seat_lines(db, ev, show, body.seats)
    elif ev.layout == "mixed":  # sơ đồ gộp: vé khu đứng (items) và/hoặc ghế (seats) trong cùng một đơn
        has_items = isinstance(body.items, list) and len(body.items) > 0
        has_seats = isinstance(body.seats, list) and len(body.seats) > 0
        if not has_items and not has_seats:
            raise HTTPException(400, "Vui lòng chọn ít nhất 1 vé")
        lines, seats_by_tier = _tier_lines(db, ev, body.items) if has_items else [], {}
        if has_seats:
            seat_lines, seats_by_tier = _seat_lines(db, ev, show, body.seats)
            lines = lines + seat_lines
    else:
        lines, seats_by_tier = _tier_lines(db, ev, body.items), {}
    if len({t.id for t, _ in lines}) > 1:
        raise HTTPException(400, ONE_TIER)
    if sum(q for _, q in lines) > MAX_PER_ORDER:
        raise HTTPException(400, f"Mỗi đơn tối đa {MAX_PER_ORDER} vé")
    # Hạn mức theo TÀI KHOẢN (đang giữ khoá users từ đầu hàm): đếm vé đã trả
    held = held_by_tier(db, user.id, ev.id, show.id)
    _after_lock()  # sau khi ĐẾM: không có khoá thì bên kia đếm cùng lúc và cả hai cùng qua (test bắt được)
    for tier, qty in lines:
        have = held.get(tier.id, 0)
        if have + qty > tier_cap(tier):
            raise HTTPException(409, f"Bạn đã có {have} vé {tier.name} cho suất này — tối đa {tier_cap(tier)} vé mỗi tài khoản")
    subtotal = sum(t.price * q for t, q in lines)

    order = Order(id=new_order_id(db), user_id=user.id, event_id=ev.id, show_id=show.id, subtotal=subtotal,
                  discount=0, total=subtotal, status="pending",
                  expires_at=func.now() + timedelta(minutes=settings.hold_minutes))  # giờ của CSDL, không tin giờ máy khách
    db.add(order)
    db.flush()
    db.refresh(order, ["expires_at"])

    # Kho: khoá một lần các hạng cần dùng (hạng của đơn mới + hạng của các đơn vừa nhả) theo tier_id, rồi mới cộng lại / trừ
    freed_tiers = set(db.scalars(select(OrderItem.tier_id).where(OrderItem.order_id.in_(freed)))) if freed else set()
    _lock_stock(db, ev.id, show.id, freed_tiers | {t.id for t, _ in lines if not t.seated})
    _release_stock(db, freed)
    if seats_by_tier:
        _hold_seats(db, ev, show, order, seats_by_tier)
    stock_lines = [(t, q) for t, q in lines if not t.seated]
    if stock_lines:
        _take_stock(db, ev, show, stock_lines)
    for tier, qty in lines:
        db.add(OrderItem(order_id=order.id, event_id=ev.id, tier_id=tier.id, price=tier.price, qty=qty))
    db.flush()
    return order


def confirm_order(db: Session, user: User, order_id: str, *, buyer: Any, method: Any, coupon: Any,
                  require_answers: bool = False) -> Order:
    """Thanh toán đơn đang giữ chỗ. Kiểm tra người mua + mã giảm giá TRƯỚC (đọc thường, không khoá), rồi MỘT câu UPDATE có
    điều kiện đổi 'pending' → 'paid' và ghi luôn người mua / phương thức / giảm giá (đúng chủ, còn hạn theo giờ CSDL;
    ck_orders_buyer_known không cho 'paid' thiếu thông tin). Không cập nhật được dòng nào → 409 hết hạn; không phải đơn của
    người này → 404. Lỗi ở bước nào cũng rollback cả transaction → đơn vẫn 'pending' (cho nhập lại)."""
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    if order is None:
        raise HTTPException(404, "Không tìm thấy đơn giữ chỗ")
    if order.status == "paid":  # gửi lại sau khi mất phản hồi: đơn đã thanh toán → trả lại đúng đơn đó, không báo "hết hạn"
        return order
    if order.status != "pending":
        raise HTTPException(409, HOLD_GONE)
    if not buyer and order.buyer_email:  # người mua đã lưu ở bước Bảng câu hỏi
        buyer = {"name": order.buyer_name, "email": order.buyer_email, "phone": order.buyer_phone}
    name, email, phone, pay_method = validate_buyer(buyer, method)
    if require_answers and order.kind != "resale":
        _require_answers(db, order)
    discount, coupon_code = order_discount(db, order, coupon)
    won = db.scalar(update(Order).where(Order.id == order_id, Order.user_id == user.id, Order.status == "pending",
                                        Order.expires_at > func.now())
                    .values(status="paid", buyer_name=name, buyer_email=email, buyer_phone=phone, method=pay_method,
                            discount=discount, coupon_code=coupon_code, total=Order.subtotal - discount)
                    .returning(Order.id))
    if won is None:
        raise HTTPException(409, HOLD_GONE)
    _after_lock()  # móc cho test tranh chấp (xác nhận ↔ hết hạn): đang giữ khoá dòng đơn
    db.refresh(order)
    order.just_paid = True  # không phải cột: chỉ lần xác nhận thật mới gửi email vé, gọi lại đơn đã trả thì không
    if order.kind == "resale":  # chuyển nhượng vé của tin thay vì sinh vé từ kho BTC
        from app.services import resale  # import muộn: resale import booking

        resale.complete_transfer(db, order)
        return order

    ev = db.get(Event, order.event_id)
    seats_by_tier: dict[str, list[str]] = {}
    for group, seat_id in db.execute(
        select(MapSeat.group_id, SeatHold.seat_id)
        .join(MapSeat, (MapSeat.map_id == ev.map_id) & (MapSeat.id == SeatHold.seat_id))
        .where(SeatHold.order_id == order.id).order_by(MapSeat.sort_order, SeatHold.seat_id)
    ):
        seats_by_tier.setdefault(group, []).append(seat_id)
    items = db.scalars(select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.tier_id)).all()
    codes = iter(_new_ticket_codes(db, sum(it.qty for it in items)))
    for it in items:
        seat_ids = seats_by_tier.get(it.tier_id) or [None] * it.qty
        for seat_id in seat_ids:
            db.add(Ticket(code=next(codes), order_id=order.id, event_id=order.event_id, tier_id=it.tier_id,
                          price=it.price, seat_id=seat_id))
    db.flush()
    event_queue.release(db, user.id, order.event_id)  # trả chỗ phòng chờ, khoá sau cùng
    return order


def order_discount(db: Session, order: Order, coupon: Any) -> tuple[int, str | None]:
    """(số tiền giảm, mã) của một đơn đang giữ; vé bán lại không dùng mã giảm giá"""
    if order.kind == "resale":
        if isinstance(coupon, str) and coupon.strip():
            raise HTTPException(400, "Mã giảm giá không áp dụng cho vé bán lại")
        return 0, None
    discount, code = _discount(db, coupon, order.subtotal, order.coupon_code)
    if code is not None:
        lock_coupon_use(db, order.user_id)
        _check_coupon_unused(db, order, code)
    return discount, code


def lock_coupon_use(db: Session, user_id: int) -> None:
    """Xếp hàng các lượt dùng mã của CÙNG một tài khoản tới hết transaction (hai đơn bấm cùng lúc không cùng qua được bước
    kiểm tra). Luôn lấy khoá này TRƯỚC khoá dòng đơn để không deadlock."""
    db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(f"coupon|{user_id}", 0))))


def _check_coupon_unused(db: Session, order: Order, code: str) -> None:
    """Mỗi tài khoản dùng mỗi mã một lần: đơn đã trả, hoặc đơn đang giữ đã chốt mã (khách có thể đang chuyển tiền), là đã
    dùng. Đơn hết hạn / huỷ / hoàn tiền trả lại lượt. Mã đã chốt vào chính đơn này thì cho qua: khách đã chuyển số tiền đó."""
    if db.scalar(select(Order.coupon_code).where(Order.id == order.id)) == code:
        return
    status = db.scalar(select(Order.status).where(
        Order.user_id == order.user_id, Order.coupon_code == code, Order.id != order.id,
        or_(Order.status == "paid", and_(Order.status == "pending", Order.expires_at > func.clock_timestamp())),
    ).order_by(Order.status).limit(1))  # 'paid' đứng trước 'pending'
    if status == "paid":
        raise HTTPException(400, f"Bạn đã dùng mã {code}. Mỗi tài khoản chỉ dùng được một lần")
    if status == "pending":
        raise HTTPException(400, f"Mã {code} đang dùng ở một đơn chờ thanh toán khác của bạn. Hãy thanh toán hoặc huỷ đơn đó trước")


def check_ready(db: Session, order: Order) -> None:
    """Đơn đang giữ đã đủ người nhận vé + câu trả lời bắt buộc (kiểm trước khi khách chuyển tiền)"""
    validate_buyer_info({"name": order.buyer_name, "email": order.buyer_email, "phone": order.buyer_phone})
    if order.kind != "resale":  # BTC không hỏi người mua lại
        _require_answers(db, order)


def _require_answers(db: Session, order: Order) -> None:
    """Mọi câu hỏi bắt buộc của sự kiện phải có câu trả lời đã lưu (lần đọc đầu tự tạo câu Điều khoản mặc định)"""
    from app.models.questions import OrderAnswer  # import muộn: tránh vòng import khi nạp services
    from app.services import questions

    have = set(db.scalars(select(OrderAnswer.question_id).where(OrderAnswer.order_id == order.id)))
    for q in questions.list_for_event(db, order.event_id):
        if q.required and q.id not in have:
            raise HTTPException(400, f"Vui lòng trả lời: {q.label}")


ANSWER_MAX = 500


def save_answers(db: Session, user: User, order_id: str, buyer: Any, answers: Any) -> Order:
    """Bước Bảng câu hỏi: lưu người nhận vé + câu trả lời vào đơn ĐANG GIỮ (thay toàn bộ lần lưu trước, sống sót khi tải
    lại trang). Chỉ kiểm tra giá trị hợp lệ; câu bắt buộc được kiểm khi xác nhận. Hết hạn → 409, không phải của user → 404."""
    from app.models.questions import OrderAnswer
    from app.services import questions

    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id, Order.status == "pending",
                                          Order.expires_at > func.now()).with_for_update())
    if order is None:
        mine = db.scalar(select(Order.id).where(Order.id == order_id, Order.user_id == user.id))
        raise HTTPException(404, "Không tìm thấy đơn giữ chỗ") if mine is None else HTTPException(409, HOLD_GONE)
    name, email, phone = validate_buyer_info(buyer)
    if order.kind == "resale":
        answers = {}  # BTC không hỏi người mua lại; chỉ lưu người nhận vé
    if not isinstance(answers, dict):
        raise HTTPException(400, "Câu trả lời không hợp lệ")
    by_id = {q.id: q for q in questions.list_for_event(db, order.event_id)}
    rows = []
    for qid, raw in answers.items():
        q = by_id.get(qid)
        if q is None:
            raise HTTPException(400, "Câu hỏi không tồn tại")
        if q.kind == "multi":  # nhiều lựa chọn: mảng chuỗi, lưu JSON theo thứ tự lựa chọn của ban tổ chức
            if not isinstance(raw, list) or any(not isinstance(x, str) for x in raw):
                raise HTTPException(400, "Lựa chọn không hợp lệ")
            picked = [x.strip() for x in raw if x.strip()]
            if not picked:
                continue  # danh sách rỗng = chưa trả lời
            if len(set(picked)) != len(picked) or any(x not in (q.options or []) for x in picked):
                raise HTTPException(400, "Lựa chọn không hợp lệ")
            rows.append(OrderAnswer(order_id=order.id, event_id=order.event_id, question_id=qid, label_snapshot=q.label,
                                    value=json.dumps([o for o in q.options if o in picked], ensure_ascii=False)))
            continue
        value = as_str(raw).strip()
        if not value:
            continue  # bỏ trống = chưa trả lời
        if q.kind == "consent" and value != "true":
            raise HTTPException(400, "Câu hỏi đồng ý chỉ nhận giá trị true")
        if q.kind == "choice" and value not in (q.options or []):
            raise HTTPException(400, "Lựa chọn không hợp lệ")
        if len(value) > ANSWER_MAX:
            raise HTTPException(400, f"Câu trả lời tối đa {ANSWER_MAX} ký tự")
        rows.append(OrderAnswer(order_id=order.id, event_id=order.event_id, question_id=qid, value=value,
                                label_snapshot=q.label))
    db.execute(delete(OrderAnswer).where(OrderAnswer.order_id == order.id))
    db.add_all(rows)
    order.buyer_name, order.buyer_email, order.buyer_phone = name, email, phone
    db.flush()
    return order


def create_order(db: Session, user: User, body: OrderIn) -> Order:
    """Đặt vé một bước (đơn trong transaction hiện tại, router commit / rollback) = giữ chỗ + xác nhận ngay."""
    order = _hold(db, user, body, check_buyer=True)
    return confirm_order(db, user, order.id, buyer=body.buyer, method=body.method, coupon=body.coupon)


HOLD_EXPIRED = "Đơn giữ chỗ đã hết hạn"


def find_hold(db: Session, user: User, order_id: str) -> Order:
    """Đơn của chính người dùng (404 nếu không phải); nhả lười các đơn hết hạn của suất đó trước khi trả về —
    người gọi commit để lưu việc nhả, rồi tự xét order.status (còn 'pending' mới là đơn đang giữ)."""
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    if order is None:
        raise HTTPException(404, "Không tìm thấy đơn giữ chỗ")
    release_expired(db, event_id=order.event_id, show_id=order.show_id)
    db.refresh(order)
    return order


def active_hold(db: Session, user: User, slug: str) -> Order | None:
    """Đơn đang giữ (còn hạn) MỚI NHẤT của người dùng ở sự kiện này, hoặc None. Tính theo SỰ KIỆN (không theo suất) để người
    quay lại bằng suất khác vẫn thấy đơn cũ. Nhả lười đơn hết hạn của sự kiện trước — người gọi commit."""
    ev_id = db.scalar(select(Event.id).where(Event.slug == slug))
    if ev_id is None:
        return None
    release_expired(db, event_id=ev_id)
    return db.scalar(select(Order).where(Order.user_id == user.id, Order.event_id == ev_id, Order.status == "pending",
                                         Order.expires_at > func.now()).order_by(Order.created_at.desc()).limit(1))


def active_holds(db: Session, user: User) -> list[Order]:
    """Mọi đơn đang giữ (còn hạn) của người dùng, đơn sắp hết giờ trước. Chỉ đọc: đơn quá hạn bị bỏ qua, việc nhả để vòng nền lo."""
    return list(db.scalars(select(Order).where(Order.user_id == user.id, Order.status == "pending", Order.expires_at > func.now())
                           .order_by(Order.expires_at, Order.id)))


def hold_json(db: Session, order: Order) -> dict:
    """JSON đơn đang giữ chỗ cho trang Bảng câu hỏi / Thanh toán. serverNow lấy từ cùng CSDL với expiresAt:
    giao diện đếm lùi theo (expiresAt - serverNow), không dựa vào đồng hồ máy khách."""
    ev = db.get(Event, order.event_id)
    show = db.scalar(select(Show).where(Show.event_id == order.event_id, Show.id == order.show_id))
    items = [{"tierId": it.tier_id, "name": name, "price": it.price, "qty": it.qty}
             for it, name in db.execute(
                 select(OrderItem, TicketTier.name)
                 .join(TicketTier, (TicketTier.event_id == OrderItem.event_id) & (TicketTier.id == OrderItem.tier_id))
                 .where(OrderItem.order_id == order.id).order_by(TicketTier.sort_order, TicketTier.id))]
    seats = [{"id": sid, "label": label}
             for sid, label in db.execute(
                 select(MapSeat.id, MapSeat.label)
                 .join(SeatHold, (SeatHold.seat_id == MapSeat.id) & (MapSeat.map_id == ev.map_id))
                 .where(SeatHold.order_id == order.id).order_by(MapSeat.sort_order, MapSeat.id))]
    resale_info = None
    if order.kind == "resale":  # vé của đơn đang giữ ('held'): ghế + thông tin tin để giao diện vẽ banner
        from app.models.resale import ResaleListing, ResaleListingTicket
        from app.models.sales import Ticket

        rows = db.execute(
            select(ResaleListingTicket.listing_id, Ticket.price, MapSeat.id, MapSeat.label)
            .join(Ticket, Ticket.code == ResaleListingTicket.ticket_code)
            .outerjoin(MapSeat, (MapSeat.map_id == ev.map_id) & (MapSeat.id == Ticket.seat_id))
            .where(ResaleListingTicket.held_order_id == order.id).order_by(MapSeat.sort_order, Ticket.code)).all()
        seats = [{"id": sid, "label": label} for _l, _p, sid, label in rows if sid is not None]
        if rows:
            listing = db.get(ResaleListing, rows[0][0])
            original = min(price for _l, price, _s, _t in rows)
            resale_info = {"listingId": listing.id, "originalPrice": original, "price": listing.price,
                           "discountPct": round((original - listing.price) * 100 / original) if original else 0}
    buyer = ({"name": order.buyer_name, "email": order.buyer_email, "phone": order.buyer_phone}
             if order.buyer_email else None)
    from app.models.questions import OrderAnswer  # import muộn: tránh vòng import khi nạp services

    from app.models.questions import EventQuestion
    from app.services import payments  # import muộn: payments import booking

    answers = {qid: (json.loads(value) if kind == "multi" else value)  # nhiều lựa chọn: trả về danh sách
               for qid, value, kind in db.execute(
                   select(OrderAnswer.question_id, OrderAnswer.value, EventQuestion.kind)
                   .join(EventQuestion, (EventQuestion.event_id == OrderAnswer.event_id) & (EventQuestion.id == OrderAnswer.question_id))
                   .where(OrderAnswer.order_id == order.id))}
    return {
        "id": order.id, "status": order.status, "kind": order.kind, "resale": resale_info,
        "expiresAt": iso_vn(order.expires_at),
        "serverNow": iso_vn(db.scalar(select(func.clock_timestamp()))),
        "slug": ev.slug, "title": ev.title, "showId": order.show_id, "start": iso_vn(show.starts_at),
        "startTime": hhmm(show.starts_at), "endTime": hhmm(show.end_time), "venue": ev.venue, "address": public_address(ev), "banner": ev.banner_url or (ev.intro_images[0] if ev.intro_images else None) or ev.poster_url,
        "items": items, "seats": seats, "subtotal": order.subtotal, "discount": order.discount,
        "coupon": order.coupon_code, "total": order.total, "buyer": buyer, "answers": answers,
        "payment": payments.public_config(),
    }
