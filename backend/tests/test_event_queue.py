"""Quy tắc phòng chờ (services/event_queue.py), gọi thẳng service"""
from datetime import timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select

from app.services import booking, event_queue as q
from tests.queue_helpers import abcd, ev, row, set_limit, shift  # noqa: F401
from tests.resale_helpers import LIST_EVENT, future_show
from tests.test_api_hold import body


def hold(db, user, nth=0):
    order = booking.hold_order(db, user, body(LIST_EVENT, future_show(db, LIST_EVENT, nth), items=[("thuong", 1)]))
    db.commit()
    return order


def fill(db, ev, users):
    out = [q.enter(db, u.id, ev).state for u in users]
    db.commit()
    return out


def test_third_waits_and_enters_when_one_leaves(api_db, ev, abcd):
    a, b, c, _ = abcd
    assert fill(api_db, ev, (a, b, c)) == ["active", "active", "waiting"]
    q.leave(api_db, a.id, ev)
    assert q.poll(api_db, c.id, ev).state == "active"


def test_newcomer_cannot_jump(api_db, ev, abcd):
    a, b, c, d = abcd
    fill(api_db, ev, (a, b, c))
    q.leave(api_db, a.id, ev)
    assert q.enter(api_db, d.id, ev).state == "waiting"
    assert q.poll(api_db, c.id, ev).state == "active"


def test_reenter_keeps_place(api_db, ev, abcd):
    a, b, c, _ = abcd
    fill(api_db, ev, (a, b, c))
    first = row(api_db, ev, c.id).id
    assert q.enter(api_db, c.id, ev).id == first
    assert q.stats(api_db, ev) == {"active": 2, "waiting": 1}


def test_pick_window_is_5_minutes(api_db, ev, abcd):
    r = q.enter(api_db, abcd[0].id, ev)
    left = (r.pick_until - api_db.scalar(select(func.now()))).total_seconds()
    assert 295 < left <= 300 and r.expires_at == r.pick_until


def test_expired_pick_frees_slot(api_db, ev, abcd):
    a, b, c, _ = abcd
    fill(api_db, ev, (a, b, c))
    shift(api_db, ev, a.id, pick_until=-1, expires_at=-1)
    assert q.poll(api_db, c.id, ev).state == "active"
    assert q.poll(api_db, a.id, ev) is None


def test_pick_expired_without_line_renews(api_db, ev, abcd):
    a = abcd[0]
    fill(api_db, ev, (a,))
    shift(api_db, ev, a.id, pick_until=-1, expires_at=-1)
    r = q.enter(api_db, a.id, ev)
    assert r.state == "active" and r.pick_until > api_db.scalar(select(func.now()))


def test_pick_expired_with_line_goes_last(api_db, ev, abcd):
    a, b, c, _ = abcd
    fill(api_db, ev, (a, b, c))
    shift(api_db, ev, a.id, pick_until=-1, expires_at=-1)
    assert q.enter(api_db, a.id, ev).state == "waiting"
    assert row(api_db, ev, c.id).state == "active"


@pytest.mark.parametrize("gone,alive", [(121, False), (119, True)])
def test_absent_waiter_dropped(api_db, ev, abcd, gone, alive):
    a, b, c, _ = abcd
    fill(api_db, ev, (a, b, c))
    shift(api_db, ev, c.id, last_seen_at=-gone)
    got = q.poll(api_db, c.id, ev)
    assert (got is not None and got.state == "waiting") if alive else got is None


def test_ahead_skips_absent(api_db, ev, abcd):
    a, b, c, d = abcd
    fill(api_db, ev, (a, b, c, d))
    mine = row(api_db, ev, d.id)
    assert q.ahead_of(api_db, mine) == 1 and mine.ahead_at_join == 1
    shift(api_db, ev, c.id, last_seen_at=-121)
    assert q.ahead_of(api_db, row(api_db, ev, d.id)) == 0


def test_lower_limit_kicks_nobody(api_db, ev, abcd):
    a, b, c, _ = abcd
    fill(api_db, ev, (a, b, c))
    set_limit(api_db, ev, 1)
    assert q.poll(api_db, c.id, ev).state == "waiting"
    assert q.stats(api_db, ev)["active"] == 2
    q.leave(api_db, a.id, ev)
    assert q.poll(api_db, c.id, ev).state == "waiting"


def test_leave_while_holding_is_noop(api_db, ev, abcd):
    a = abcd[0]
    fill(api_db, ev, (a,))
    hold(api_db, a)
    q.leave(api_db, a.id, ev)
    assert row(api_db, ev, a.id).state == "active"


def test_mark_holding(api_db, ev, abcd):
    a = abcd[0]
    fill(api_db, ev, (a,))
    until = api_db.scalar(select(func.now())) + timedelta(minutes=15)
    q.mark_holding(api_db, a.id, ev, until)
    api_db.commit()
    assert row(api_db, ev, a.id).expires_at == until
    shift(api_db, ev, a.id, pick_until=-1)
    with pytest.raises(HTTPException) as e:
        q.mark_holding(api_db, a.id, ev, until)
    assert (e.value.status_code, e.value.detail) == (409, "Đã hết thời gian chọn vé")


def test_holding_past_pick_window_keeps_slot_and_renews_only_without_line(api_db, ev, abcd):
    a, b, c, _ = abcd
    fill(api_db, ev, (a, b))
    shift(api_db, ev, a.id, pick_until=-1, expires_at=600)
    kept = row(api_db, ev, a.id).expires_at
    r = q.enter(api_db, a.id, ev)
    now = api_db.scalar(select(func.now()))
    assert r.state == "active" and r.pick_until > now and r.expires_at == kept
    api_db.commit()
    shift(api_db, ev, a.id, pick_until=-1, expires_at=600)
    fill(api_db, ev, (c,))
    r = q.enter(api_db, a.id, ev)
    assert r.state == "active" and r.pick_until < now


def test_release_keeps_slot_for_other_hold(api_db, ev, abcd):
    a = abcd[0]
    fill(api_db, ev, (a,))
    order = hold(api_db, a)
    q.release(api_db, a.id, ev)
    api_db.commit()
    assert row(api_db, ev, a.id).expires_at == order.expires_at
    booking.cancel_hold(api_db, a, order.id)
    q.release(api_db, a.id, ev)
    api_db.commit()
    assert row(api_db, ev, a.id) is None


def test_clear_event_and_sweep(api_db, ev, abcd):
    a, b, c, d = abcd
    fill(api_db, ev, (a, b, c, d))
    shift(api_db, ev, a.id, pick_until=-1, expires_at=-1)
    shift(api_db, ev, c.id, last_seen_at=-121)
    assert q.sweep(api_db) == 2
    assert q.stats(api_db, ev) == {"active": 1, "waiting": 1}
    q.clear_event(api_db, ev)
    assert q.stats(api_db, ev) == {"active": 0, "waiting": 0}
