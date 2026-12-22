"""Công cụ dời ngày sự kiện demo: python -m app.refresh_dates"""
from datetime import datetime, time, timedelta, timezone

from sqlalchemy import select

from app.models.catalog import Event, Show
from app.refresh_dates import refresh
from tests.conftest import event_kwargs

NOW = datetime(2027, 1, 10, tzinfo=timezone.utc)


def add(db, cat, slug, days, **over):
    ev = Event(**event_kwargs(cat.id, slug=slug, **over))
    db.add(ev)
    db.flush()
    db.add_all([Show(event_id=ev.id, id=f"s{i}", starts_at=NOW + timedelta(days=d), end_time=time(22)) for i, d in enumerate(days)])
    db.flush()
    return ev


def starts(db, ev):
    return list(db.scalars(select(Show.starts_at).where(Show.event_id == ev.id).order_by(Show.id)))


def test_moves_past_events_by_whole_weeks_and_keeps_the_rest(db, make_category):
    past = add(db, make_category, "da-qua", [-10, -3], sale_start=NOW - timedelta(days=20), ticket_sale_end_at=NOW - timedelta(days=11))
    far = add(db, make_category, "con-xa", [30])
    kept = add(db, make_category, "giu-lai", [-5])
    moved = refresh(db, weeks=9, keep=frozenset({"giu-lai"}), now=NOW)
    assert [m[0] for m in moved] == ["da-qua"]
    w9 = timedelta(weeks=9)
    assert starts(db, past) == [NOW + timedelta(days=-10) + w9, NOW + timedelta(days=-3) + w9]
    assert past.sale_start == NOW - timedelta(days=20) + w9 and past.ticket_sale_end_at == NOW - timedelta(days=11) + w9
    assert starts(db, far) == [NOW + timedelta(days=30)] and starts(db, kept) == [NOW - timedelta(days=5)]
    assert refresh(db, weeks=9, keep=frozenset({"giu-lai"}), now=NOW) == []  # chạy lại không dời thêm
