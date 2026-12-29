"""Tiện ích cho test phòng chờ"""
import pytest
from sqlalchemy import text, update

from app.models.catalog import Event
from app.models.queue import EventQueue
from tests.booking_helpers import event_id, make_customer
from tests.resale_helpers import LIST_EVENT


@pytest.fixture
def ev(api, api_db):
    """Sự kiện bán theo loại vé, mức 2 người; dọn hàng chờ, đơn và khách thử khi xong"""
    eid = event_id(api_db, LIST_EVENT)
    set_limit(api_db, eid, 2)
    yield eid
    api_db.rollback()
    api_db.execute(text("DELETE FROM event_queue"))
    api_db.execute(text("DELETE FROM orders WHERE event_id = :e"), {"e": eid})
    api_db.execute(text("DELETE FROM users WHERE email LIKE '%@cho.test'"))
    api_db.execute(text("UPDATE tier_stock SET sold = 0"))
    set_limit(api_db, eid, 50)


@pytest.fixture
def abcd(ev, api_db):
    return [make_customer(api_db, f"{x}@cho.test") for x in "abcd"]


def set_limit(db, eid: int, limit: int) -> None:
    db.execute(update(Event).where(Event.id == eid).values(queue_limit=limit))
    db.commit()


def shift(db, eid: int, user_id: int, **seconds: float) -> None:
    """Dời các mốc giờ của một dòng: shift(db, ev, a.id, expires_at=-1) → hết hạn 1 giây trước"""
    for col, s in seconds.items():
        db.execute(text(f"UPDATE event_queue SET {col} = now() + make_interval(secs => :s) WHERE event_id = :e AND user_id = :u"),
                   {"s": s, "e": eid, "u": user_id})
    db.commit()


def row(db, eid: int, user_id: int) -> EventQueue | None:
    db.expire_all()
    return db.query(EventQueue).filter_by(event_id=eid, user_id=user_id).one_or_none()
