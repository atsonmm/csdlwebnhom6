"""Phòng chờ: tranh chấp thật bằng 2 kết nối CSDL (tests/concurrency.race)"""
import time

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.models.sales import Order, OrderItem, TierStock
from app.models.users import User
from app.services import booking, event_queue as q, org_events
from tests.concurrency import race
from tests.queue_helpers import abcd, ev, set_limit, shift  # noqa: F401
from tests.resale_helpers import BUYER, LIST_EVENT, future_show
from tests.test_api_hold import body


def test_last_slot_goes_to_one(api_db, engine, ev, abcd, monkeypatch):
    set_limit(api_db, ev, 1)
    a, b = abcd[0].id, abcd[1].id
    outs = race(engine, lambda s: q.enter(s, a, ev).state, lambda s: q.enter(s, b, ev).state, module=q, monkeypatch=monkeypatch)
    assert sorted(o.value for o in outs) == ["active", "waiting"]


def test_same_user_two_tabs(api_db, engine, ev, abcd, monkeypatch):
    a = abcd[0].id
    outs = race(engine, lambda s: q.enter(s, a, ev).id, lambda s: q.enter(s, a, ev).id, module=q, monkeypatch=monkeypatch)
    assert outs[0].ok and outs[1].ok and outs[0].value == outs[1].value
    assert q.stats(api_db, ev) == {"active": 1, "waiting": 0}


def test_hold_and_confirm_do_not_deadlock(api_db, engine, ev, abcd, monkeypatch):
    """Hai tab của một người: tab này trả tiền đơn cũ, tab kia giữ vé mới. Cả hai kết thúc, kho đúng bằng số vé."""
    a = abcd[0]
    show = future_show(api_db, LIST_EVENT)
    want = body(LIST_EVENT, show, items=[("thuong", 1)])
    q.require_turn(api_db, a.id, ev)
    old = booking.hold_order(api_db, a, want)
    q.mark_holding(api_db, a.id, ev, old.expires_at)
    api_db.commit()
    uid, oid = a.id, old.id

    def pay(s):
        return booking.confirm_order(s, s.get(User, uid), oid, buyer=BUYER, method="qr", coupon=None).status

    def hold(s):
        q.require_turn(s, uid, ev)
        order = booking.hold_order(s, s.get(User, uid), want)
        q.mark_holding(s, uid, ev, order.expires_at)
        return order.status

    outs = race(engine, pay, hold, module=booking, monkeypatch=monkeypatch)
    assert any(o.ok for o in outs) and all(o.ok or o.value == 409 for o in outs)
    api_db.expire_all()
    tickets = api_db.scalar(select(func.coalesce(func.sum(OrderItem.qty), 0)).join(Order, Order.id == OrderItem.order_id)
                            .where(Order.user_id == uid, Order.status.in_(("paid", "pending"))))
    assert api_db.get(TierStock, (ev, show, "thuong")).sold == tickets


def test_buyer_with_a_turn_does_not_wait_for_people_joining(api_db, engine, ev, abcd):
    """Đông người vào hàng cùng lúc thì khoá của sự kiện luôn bận: người đã tới lượt vẫn phải mua được ngay"""
    a, b = abcd[0].id, abcd[1].id
    q.enter(api_db, a, ev)
    api_db.commit()
    with Session(engine) as joining, Session(engine) as buying:
        q.enter(joining, b, ev)  # chưa commit: đang giữ khoá
        buying.execute(text("SET LOCAL lock_timeout = '300ms'"))
        q.require_turn(buying, a, ev)


def test_cancelling_the_event_while_someone_rejoins_does_not_deadlock(api_db, engine, ev, abcd, monkeypatch):
    a = abcd[0].id
    q.enter(api_db, a, ev)
    api_db.commit()
    shift(api_db, ev, a, pick_until=-1, expires_at=-1)

    def cancel(s):
        org_events.cancel_event(s, None, ev, "Hủy để thử tranh chấp", by="admin")
        s.rollback()  # trả sự kiện về như cũ
        return "xong"

    def rejoin(s):
        time.sleep(0.1)  # bên hủy khoá dòng sự kiện trước
        return q.enter(s, a, ev).state

    outs = race(engine, cancel, rejoin, module=org_events, monkeypatch=monkeypatch)
    assert [o.value for o in outs] == ["xong", "active"]
