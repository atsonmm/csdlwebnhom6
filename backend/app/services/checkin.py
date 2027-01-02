"""Soát vé tại cổng (Ban tổ chức) và tra cứu mã vé chỉ xem (Admin, Task C3)"""
import re
from typing import Any

from fastapi import HTTPException
from datetime import timedelta

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.models.catalog import Event, MapSeat, Show, TicketTier
from app.models.sales import Order, Ticket
from app.models.users import Organizer
from app.services import manage
from app.utils.timefmt import VN, iso_vn

CODE_RE = re.compile(r"^[A-Z0-9]{4}-[A-Z0-9]{4}$")
BAD_CODE = "Mã vé không hợp lệ"
TICKET_NOT_FOUND = "Không tìm thấy vé"
NOT_PAID = "Vé thuộc đơn đã hoàn tiền hoặc đã huỷ"
TRANSFERRED = "Vé đã chuyển nhượng cho người khác"
LISTED = "Vé đang được đăng bán lại"
REFUNDING = "Khách đang xin hoàn tiền đơn này. Khách phải rút yêu cầu trong mục Chi tiết đơn rồi mới vào cổng được"


def _after_lock() -> None:
    """Móc cho test tranh chấp (tests/concurrency.race): gọi ngay sau khi khoá dòng vé"""


def normalize_code(raw: Any) -> str | None:
    """Bỏ khoảng trắng, viết hoa, "K7QF29XM" → "K7QF-29XM" (định dạng của booking.new_ticket_code); sai → None"""
    if not isinstance(raw, str):
        return None
    s = re.sub(r"\s+", "", raw).upper()
    if len(s) == 8 and "-" not in s:
        s = f"{s[:4]}-{s[4:]}"
    return s if CODE_RE.match(s) else None


def _find(db: Session, code: str, organizer_id: int | None):
    """Vé + đơn + sự kiện + suất + tên hạng + nhãn ghế (cùng chữ với vé của khách ở booking.orders_json)"""
    stmt = (select(Ticket, Order, Event, Show.starts_at, TicketTier.name, MapSeat.label)
            .join(Order, Order.id == Ticket.order_id)
            .join(Event, Event.id == Ticket.event_id)
            .join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
            .join(TicketTier, (TicketTier.event_id == Ticket.event_id) & (TicketTier.id == Ticket.tier_id))
            .outerjoin(MapSeat, (MapSeat.map_id == Event.map_id) & (MapSeat.id == Ticket.seat_id))
            .where(Ticket.code == code))
    if organizer_id is not None:
        stmt = stmt.where(Event.organizer_id == organizer_id)
    row = db.execute(stmt).first()
    if row is None:
        raise HTTPException(404, TICKET_NOT_FOUND)
    return row


def _ticket_json(ticket: Ticket, order: Order, ev: Event, starts_at, tier_name: str, seat: str | None, checked_at) -> dict:
    return {"code": ticket.code, "orderId": order.id, "eventId": ev.id, "eventTitle": ev.title, "showId": order.show_id,
            "startsAt": iso_vn(starts_at), "tierName": tier_name, "seat": seat, "buyerName": order.buyer_name,
            "checkedInAt": iso_vn(checked_at)}


def check_in(db: Session, organizer_id: int, raw_code: Any) -> dict:
    code = normalize_code(raw_code)
    if code is None:
        raise HTTPException(400, BAD_CODE)
    ticket, order, ev, starts_at, tier_name, seat = _find(db, code, organizer_id)
    if order.status != "paid":
        raise HTTPException(409, NOT_PAID)
    # Khoá dòng vé TRƯỚC khi kiểm tra: đăng bán lại / mua lại cũng khoá dòng này → không thể vừa soát vừa đăng bán.
    # Đọc lại transferred_at sau khi có khoá (READ COMMITTED: câu mới thấy bản đã commit mới nhất).
    transferred_at = db.scalar(select(Ticket.transferred_at).where(Ticket.code == code).with_for_update())
    _after_lock()
    # 0016 bán lại: vé cũ đã chuyển nhượng hết hiệu lực; vé đang đăng bán bị khoá (người bán không được vừa bán vừa dùng)
    if transferred_at is not None:
        raise HTTPException(409, TRANSFERRED)
    from app.services.resale import locked_codes  # import muộn: resale dùng manage

    if locked_codes(db, [code]):
        raise HTTPException(409, LISTED)
    from app.services import refunds  # import muộn: refunds dùng manage

    if refunds.waiting(db, order.id):
        raise HTTPException(409, REFUNDING)
    # Ghi có điều kiện: hai cổng quét cùng mã → chỉ một lần nhận checked-in, lần sau thấy giờ soát đầu
    first = db.execute(update(Ticket).where(Ticket.code == code, Ticket.checked_in_at.is_(None),
                                            Ticket.transferred_at.is_(None))
                       .values(checked_in_at=func.now()).returning(Ticket.checked_in_at)).scalar()
    checked_at = first or db.scalar(select(Ticket.checked_in_at).where(Ticket.code == code))
    paid_in_show = (Order.event_id == order.event_id, Order.show_id == order.show_id, Order.status == "paid")
    total, done = db.execute(select(func.count(), func.count(Ticket.checked_in_at))
                             .select_from(Ticket).join(Order, Order.id == Ticket.order_id)
                             .where(*paid_in_show, Ticket.transferred_at.is_(None))).one()
    return {
        "result": "checked-in" if first else "already",
        "ticket": _ticket_json(ticket, order, ev, starts_at, tier_name, seat, checked_at),
        "showToday": starts_at.astimezone(VN).date() == manage.now_utc().astimezone(VN).date(),
        "progress": {"checkedIn": int(done), "total": int(total)},
    }


FEED_MAX = 200


def recent(db: Session, organizer_id: int, limit: Any = 50) -> dict:
    """Xem lại việc soát vé (chỉ đọc): các lượt soát gần nhất của Ban tổ chức (mới nhất trước) và tiến độ từng suất diễn.
    Dùng cho màn hình soát vé trên máy tính — máy tính thấy ngay vé đã soát bằng điện thoại ở cổng.
    shows = các suất đang/sắp diễn (từ 12 giờ trước đến 36 giờ sau) hoặc vừa có lượt soát trong 24 giờ qua."""
    try:
        n = int(limit)
    except (TypeError, ValueError):
        n = 50
    n = max(1, min(n, FEED_MAX))
    rows = db.execute(
        select(Ticket, Order, Event, Show.starts_at, TicketTier.name, MapSeat.label)
        .join(Order, Order.id == Ticket.order_id)
        .join(Event, Event.id == Ticket.event_id)
        .join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
        .join(TicketTier, (TicketTier.event_id == Ticket.event_id) & (TicketTier.id == Ticket.tier_id))
        .outerjoin(MapSeat, (MapSeat.map_id == Event.map_id) & (MapSeat.id == Ticket.seat_id))
        .where(Event.organizer_id == organizer_id, Ticket.checked_in_at.is_not(None))
        .order_by(Ticket.checked_in_at.desc(), Ticket.code)
        .limit(n)).all()
    items = [_ticket_json(t, o, ev, starts_at, tier, seat, t.checked_in_at) for t, o, ev, starts_at, tier, seat in rows]

    now = manage.now_utc()
    last_scan = func.max(Ticket.checked_in_at)
    shows = db.execute(
        select(Event.id, Event.title, Show.id, Show.starts_at, func.count(), func.count(Ticket.checked_in_at), last_scan)
        .select_from(Ticket)
        .join(Order, Order.id == Ticket.order_id)
        .join(Event, Event.id == Order.event_id)
        .join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
        .where(Event.organizer_id == organizer_id, Order.status == "paid", Ticket.transferred_at.is_(None))
        .group_by(Event.id, Event.title, Show.id, Show.starts_at)
        .having(or_(Show.starts_at.between(now - timedelta(hours=12), now + timedelta(hours=36)), last_scan >= now - timedelta(hours=24)))
        .order_by(last_scan.desc().nulls_last(), Show.starts_at)).all()
    return {
        "items": items,
        "shows": [{"eventId": eid, "eventTitle": title, "showId": sid, "startsAt": iso_vn(starts), "checkedIn": int(done), "total": int(total),
                   "lastCheckedInAt": iso_vn(last)} for eid, title, sid, starts, total, done, last in shows],
    }

def lookup(db: Session, raw_code: Any) -> dict:
    """Admin tra cứu một mã vé bất kỳ trên sàn — chỉ đọc, KHÔNG đổi checked_in_at"""
    code = normalize_code(raw_code)
    if code is None:
        raise HTTPException(400, BAD_CODE)
    ticket, order, ev, starts_at, tier_name, seat = _find(db, code, None)
    org = db.get(Organizer, ev.organizer_id) if ev.organizer_id is not None else None
    from app.services.resale import locked_codes  # import muộn: resale dùng manage

    return {
        "ticket": _ticket_json(ticket, order, ev, starts_at, tier_name, seat, ticket.checked_in_at)
        | {"transferredAt": iso_vn(ticket.transferred_at), "listed": bool(locked_codes(db, [code]))},
        "order": {"id": order.id, "status": order.status, "total": order.total, "createdAt": iso_vn(order.created_at),
                  "buyerName": order.buyer_name, "buyerEmail": order.buyer_email},
        "event": {"id": ev.id, "title": ev.title, "slug": ev.slug, "status": ev.status,
                  "orgName": org.org_name if org else None},
    }
