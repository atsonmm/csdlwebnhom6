"""Phòng chờ theo sự kiện (migration 0028): events.queue_limit và bảng event_queue"""
import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models.catalog import Event
from app.models.queue import EventQueue


def _rejected(db, *rows):
    with pytest.raises(IntegrityError), db.begin_nested():
        db.add_all(rows)
        db.flush()


def test_default_limit_is_50(db, make_event):
    db.refresh(make_event)
    assert make_event.queue_limit == 50


@pytest.mark.parametrize("limit", [0, 1001])
def test_limit_out_of_range_rejected(db, make_event, limit):
    with pytest.raises(IntegrityError), db.begin_nested():
        make_event.queue_limit = limit
        db.flush()


def test_one_row_per_user_and_event(db, make_event, make_user):
    db.add(EventQueue(event_id=make_event.id, user_id=make_user.id, state="waiting"))
    db.flush()
    _rejected(db, EventQueue(event_id=make_event.id, user_id=make_user.id, state="waiting"))


@pytest.mark.parametrize("state", ["active", "la"])
def test_state_and_deadlines_checked(db, make_event, make_user, state):
    _rejected(db, EventQueue(event_id=make_event.id, user_id=make_user.id, state=state))


def test_deleting_event_clears_queue(db, make_event, make_user):
    db.add(EventQueue(event_id=make_event.id, user_id=make_user.id, state="waiting"))
    db.flush()
    db.execute(delete(Event).where(Event.id == make_event.id))
    assert db.scalar(select(func.count()).select_from(EventQueue)) == 0
