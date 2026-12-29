"""Phòng chờ gắn vào đặt vé: chưa tới lượt thì không giữ được vé; trả tiền / hủy thì trả chỗ (qua HTTP)"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models.sales import Order, TierStock
from app.services import booking, event_queue as q, hold_sweeper, org_events
from tests.booking_helpers import login, make_customer
from tests.queue_helpers import abcd, ev, row, set_limit, shift  # noqa: F401
from tests.resale_helpers import BUYER, LIST_EVENT, buy, future_show
from tests.test_api_hold import body
from tests.test_api_resale_buy import list_as

HOLD, URL = "/api/orders/hold", f"/api/events/{LIST_EVENT}/queue"


@pytest.fixture
def two(ev, abcd, api_db):
    """Mức 1 người; A và B đã đăng nhập, mỗi người một trình duyệt"""
    set_limit(api_db, ev, 1)
    out = []
    for u in abcd[:2]:
        client = TestClient(app)
        login(client, u.email)
        out.append((client, u))
    return out


def want(db, nth=0, n=1):
    return {"slug": LIST_EVENT, "showId": future_show(db, LIST_EVENT, nth), "items": [{"tierId": "thuong", "qty": n}]}


def sold(db, ev, nth=0):
    db.expire_all()
    return db.get(TierStock, (ev, future_show(db, LIST_EVENT, nth), "thuong")).sold


def take_slot(db, ev, user):
    q.enter(db, user.id, ev)
    db.commit()


@pytest.mark.parametrize("path,extra", [(HOLD, {}), ("/api/orders", {"buyer": BUYER, "method": "qr"})])
def test_out_of_turn_409(api_db, ev, two, path, extra):
    (_, a), (cb, b) = two
    take_slot(api_db, ev, a)
    r = cb.post(path, json=want(api_db) | extra)
    assert (r.status_code, r.json()) == (409, {"error": "Chưa tới lượt bạn"})
    assert sold(api_db, ev) == 0 and row(api_db, ev, b.id).state == "waiting"


def test_hold_without_joining_when_quiet(api_db, ev, two):
    ca, a = two[0]
    r = ca.post(HOLD, json=want(api_db))
    assert r.status_code == 201, r.text
    mine = row(api_db, ev, a.id)
    assert mine.state == "active" and mine.expires_at == api_db.get(Order, r.json()["hold"]["id"]).expires_at


def pay_one_step(ca, db):
    return ca.post("/api/orders", json=want(db) | {"buyer": BUYER, "method": "qr"}).status_code == 201


def cancel(ca, db):
    oid = ca.post(HOLD, json=want(db)).json()["hold"]["id"]
    return ca.request("DELETE", f"/api/orders/{oid}/hold", json={}).status_code == 204


@pytest.mark.parametrize("finish", [pay_one_step, cancel])
def test_finishing_frees_slot(api_db, ev, two, finish):
    (ca, a), (cb, _) = two
    take_slot(api_db, ev, a)
    assert cb.post(URL, json={}).json()["state"] == "waiting"
    assert finish(ca, api_db)
    assert row(api_db, ev, a.id) is None
    assert cb.get(URL).json()["state"] == "active"


def test_old_hold_can_still_pay(api_db, ev, two):
    """Đơn giữ từ trước khi có phòng chờ: không có dòng nào trong hàng, sự kiện đang đầy"""
    (_, a), (_, b) = two
    order = booking.hold_order(api_db, a, body(LIST_EVENT, future_show(api_db, LIST_EVENT), items=[("thuong", 1)]))
    api_db.commit()
    take_slot(api_db, ev, b)
    booking.confirm_order(api_db, a, order.id, buyer=BUYER, method="qr", coupon=None)
    api_db.commit()
    assert order.status == "paid" and row(api_db, ev, b.id).state == "active"


def test_pick_over_with_line(api_db, ev, two):
    (ca, a), (_, b) = two
    oid = ca.post(HOLD, json=want(api_db)).json()["hold"]["id"]
    take_slot(api_db, ev, b)
    shift(api_db, ev, a.id, pick_until=-1)
    r = ca.post(HOLD, json=want(api_db, n=2))
    assert (r.status_code, r.json()["error"]) == (409, "Đã hết thời gian chọn vé")
    assert sold(api_db, ev) == 1 and api_db.get(Order, oid).status == "pending"


def test_window_closing_during_hold_rolls_back(api_db, ev, two, monkeypatch):
    """Hết 5 phút đúng giữa lúc giữ vé: 409 và kho không lệch"""
    ca, a = two[0]
    real = booking.hold_order

    def slow(db, user, b):
        order = real(db, user, b)
        db.execute(q.update(q.EventQueue).where(q.EventQueue.user_id == a.id).values(pick_until=q.func.now()))
        return order

    monkeypatch.setattr(booking, "hold_order", slow)
    r = ca.post(HOLD, json=want(api_db))
    assert (r.status_code, r.json()["error"]) == (409, "Đã hết thời gian chọn vé")
    assert sold(api_db, ev) == 0 and api_db.scalar(select(Order).where(Order.user_id == a.id)) is None


def _listing(api_db):
    seller = make_customer(api_db, "ban@cho.test")
    _o, codes = buy(api_db, seller, n=1)
    c = TestClient(app)
    return list_as(c, "ban@cho.test", codes, 100000, True)["id"]


def test_resale_skips_queue_and_gives_back_slot(api_db, ev, two):
    (ca, a), (cb, b) = two
    lid = _listing(api_db)
    assert ca.post(HOLD, json=want(api_db)).status_code == 201
    r = cb.post(f"/api/resale/listings/{lid}/hold", json={"qty": 1})
    assert r.status_code == 201, r.text  # hết chỗ vẫn mua lại được
    assert row(api_db, ev, b.id) is None
    cb.request("DELETE", f"/api/orders/{r.json()['hold']['id']}/hold", json={})
    # A đổi sang vé bán lại cùng suất: đơn thường bị nhả nên trả chỗ
    assert ca.post(f"/api/resale/listings/{lid}/hold", json={"qty": 1}).status_code == 201
    assert row(api_db, ev, a.id) is None


def test_cancel_resale_hold_keeps_pick_slot(api_db, ev, two):
    ca, a = two[0]
    lid = _listing(api_db)
    oid = ca.post(f"/api/resale/listings/{lid}/hold", json={"qty": 1}).json()["hold"]["id"]
    take_slot(api_db, ev, a)
    assert ca.request("DELETE", f"/api/orders/{oid}/hold", json={}).status_code == 204
    assert row(api_db, ev, a.id).state == "active"


def test_cancel_event_clears_queue(api_db, ev, two):
    (ca, a), _ = two
    assert pay_one_step(ca, api_db)
    take_slot(api_db, ev, a)
    org_events.cancel_event(api_db, None, ev, "Hủy để thử phòng chờ", by="admin")  # không commit: trả sự kiện về như cũ
    assert q.stats(api_db, ev) == {"active": 0, "waiting": 0}
    api_db.rollback()


def test_sweeper_removes_dead_rows(api_db, engine, ev, two):
    from sqlalchemy.orm import Session

    (_, a), _ = two
    take_slot(api_db, ev, a)
    shift(api_db, ev, a.id, pick_until=-1, expires_at=-1)
    hold_sweeper.sweep_once(lambda: Session(engine))
    assert row(api_db, ev, a.id) is None
