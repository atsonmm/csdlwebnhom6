"""Controller — xử lý request/response cho routers/queue.py: phòng chờ theo từng sự kiện"""
from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.controllers.organizer_controller import parse_event_id
from app.middlewares.errors import not_found
from app.models.catalog import Event
from app.models.queue import EventQueue
from app.models.users import User
from app.services import booking, catalog, event_queue, manage
from app.utils.timefmt import iso_vn

NEAR, POLL_NEAR, POLL_FAR = 50, 3, 10  # gần tới lượt thì hỏi mỗi 3 giây, đứng xa thì 10 giây cho nhẹ máy chủ
LIMIT_MSG = "Số người mua cùng lúc phải từ 1 đến 1000"


def _json(db: Session, ev: Event, row: EventQueue | None) -> dict:
    waiting = row is not None and row.state == "waiting"
    ahead = event_queue.ahead_of(db, row) if waiting else 0
    return {
        "state": row.state if row else "none",
        "code": f"HC-{row.id:06d}" if row else None,
        "ahead": ahead,
        "aheadAtJoin": row.ahead_at_join if row else 0,
        "pickUntil": iso_vn(row.pick_until) if row and not waiting else None,
        "serverNow": iso_vn(db.scalar(select(func.now()))),
        "soldOut": waiting and catalog.is_sold_out(db, ev),
        "pollAfter": POLL_NEAR if ahead < NEAR else POLL_FAR,
    }


def _sellable(db: Session, slug: str) -> Event:
    """Như lúc đặt vé, nhưng người đang chờ phải biết sự kiện bị huỷ chứ không phải "không tồn tại\""""
    if db.scalar(select(Event.id).where(Event.slug == slug, Event.status == "cancelled")):
        raise HTTPException(410, "Sự kiện đã bị huỷ")
    return booking.sellable_event(db, slug)


def join(slug: str, user: User, db: Session) -> dict:
    # POST /events/{slug}/queue
    try:
        ev = _sellable(db, slug)
        event_id = ev.id
        event_queue.enter(db, user.id, event_id)
        db.commit()  # nhả khoá của sự kiện trước khi đọc số liệu trả lời: hàng trăm người có thể đang chờ khoá này
        result = _json(db, ev, event_queue.current(db, user.id, event_id))
    except Exception:
        db.rollback()
        raise
    return result


def status(slug: str, user: User, db: Session) -> dict:
    # GET /events/{slug}/queue — cũng ghi "còn ở đây" và có thể cho người đầu hàng vào, nên phải commit
    try:
        ev = _sellable(db, slug)
        result = _json(db, ev, event_queue.poll(db, user.id, ev.id))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def leave(slug: str, user: User, db: Session) -> None:
    # DELETE /events/{slug}/queue — rời được cả khi sự kiện vừa đóng bán
    event_id = db.scalar(select(Event.id).where(Event.slug == slug))
    if event_id is None:
        raise not_found(booking.EVENT_NOT_FOUND)
    event_queue.leave(db, user.id, event_id)
    db.commit()


def _owned(raw_id: str) -> int:
    return parse_event_id(raw_id, manage.EVENT_NOT_FOUND)


def organizer_queue(event_id: str, user: User, db: Session) -> dict:
    # GET /organizer/events/{event_id}/queue
    eid = _owned(event_id)
    limit = db.scalar(select(Event.queue_limit).where(Event.id == eid, Event.organizer_id == user.id))
    if limit is None:
        raise not_found(manage.EVENT_NOT_FOUND)
    return {"limit": limit, **event_queue.stats(db, eid)}


def organizer_set_limit(event_id: str, limit: object, user: User, db: Session) -> dict:
    # PUT /organizer/events/{event_id}/queue — không đổi trạng thái duyệt; người đang mua không bị đẩy ra
    eid = _owned(event_id)
    if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= 1000:
        raise HTTPException(400, LIMIT_MSG)
    db.execute(update(Event).where(Event.id == eid, Event.organizer_id == user.id).values(queue_limit=limit))
    result = organizer_queue(event_id, user, db)
    db.commit()
    return result
