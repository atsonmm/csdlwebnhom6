"""Yêu cầu hoàn tiền một đơn: POST/DELETE /api/orders/{id}/refund-request và phần duyệt của Admin"""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app.main import app
from app.middlewares.ratelimit import gift_quota, refund_quota
from app.models.audit import AdminAudit
from app.models.catalog import Event, Show
from app.models.refunds import RefundRequest
from app.models.sales import Order, SeatHold, Ticket, TierStock
from app.models.users import Organizer
from app.schemas.booking import RefundIn
from app.services import booking, checkin, notify, org_events, refunds
from tests.booking_helpers import event_id, login, make_customer
from tests.concurrency import race, winner_loser
from tests.resale_helpers import LIST_EVENT, buy, buy_seats
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)

BODY = {"reason": "date_changed", "detail": "Ngày mới tôi không đi được", "bankName": "Vietcombank", "accountNo": "0123456789",
        "accountName": "NGUYEN VAN A"}


@pytest.fixture
def admin(api_db, logged_customer):
    refund_quota.reset()
    gift_quota.reset()
    a = make_customer(api_db, "quantri-hoan@x.vn")
    a.role = "admin"
    make_customer(api_db, "ban-hoan@x.vn")
    api_db.commit()
    client = TestClient(app)
    login(client, a.email)
    return client


@pytest.fixture
def owner(api_db):
    ev = api_db.get(Event, event_id(api_db, LIST_EVENT))
    old, org = ev.organizer_id, make_customer(api_db, "btc-hoan@x.vn")
    org.role = "organizer"
    api_db.add(Organizer(user_id=org.id, org_name="BTC Hoàn tiền", phone="0912345671"))
    api_db.flush()
    ev.organizer_id = org.id
    api_db.commit()
    yield org.id
    api_db.rollback()
    api_db.execute(update(Event).where(Event.slug == LIST_EVENT).values(organizer_id=old))
    api_db.commit()


def ask(c, oid, **over):
    return c.post(f"/api/orders/{oid}/refund-request", json=BODY | over)


def undo(c, oid):
    return c.request("DELETE", f"/api/orders/{oid}/refund-request", json={})


def mine(c, oid):
    return next(o for o in c.get("/api/orders").json()["orders"] if o["id"] == oid)


def decide(a, oid, decision, note=None):
    rid = next(r["id"] for r in a.get("/api/admin/refund-requests", params={"status": "all"}).json()["refunds"] if r["orderId"] == oid)
    return a.post(f"/api/admin/refund-requests/{rid}/decide", json={"decision": decision, "note": note})


def sold(db, order):
    db.expire_all()
    return db.scalar(select(TierStock.sold).where(TierStock.event_id == order.event_id, TierStock.show_id == order.show_id,
                                                  TierStock.tier_id == "thuong"))


def test_waiting_order_is_locked_until_the_request_is_withdrawn(c, api_db, logged_customer, admin, owner):
    order, (a, _) = buy(api_db, logged_customer)
    r = ask(c, order.id)
    assert r.status_code == 201, r.text
    got = mine(c, order.id)["refundRequest"]
    assert got["status"] == "pending" and got["last4"] == "6789" and got["amount"] == order.total and "0123456789" not in str(got)
    assert ask(c, order.id).status_code == 409
    assert c.post(f"/api/orders/{order.id}/tickets/{a}/gift", json={"email": "ban-hoan@x.vn"}).status_code == 409
    assert c.post("/api/resale/listings", json={"ticketCodes": [a], "price": 50000, "allowPartial": True}).status_code == 409
    assert a not in str(c.get("/api/resale/mine").json()["eligible"])
    assert c.post(f"/api/orders/{order.id}/email", json={"to": "order"}).status_code == 409
    with pytest.raises(HTTPException, match="hoàn tiền"):
        checkin.check_in(api_db, owner, a)
    api_db.rollback()
    assert undo(c, order.id).status_code == 200
    assert undo(c, order.id).status_code == 409
    assert mine(c, order.id)["refundRequest"] is None
    assert checkin.check_in(api_db, owner, a)["result"] == "checked-in"
    api_db.commit()
    assert ask(c, order.id).status_code == 409  # đã vào cổng


def test_approve_refunds_and_reopens_the_stock_once(c, api_db, logged_customer, admin, owner):
    order, (a, _) = buy(api_db, logged_customer)
    before = sold(api_db, order)
    ask(c, order.id)
    [row] = [r for r in admin.get("/api/admin/refund-requests").json()["refunds"] if r["orderId"] == order.id]
    assert row["accountNo"] == "0123456789" and row["detail"] == BODY["detail"] and row["userName"]
    assert decide(admin, order.id, "paid", "FT123").status_code == 200
    got = mine(c, order.id)
    assert got["status"] == "refunded" and got["refundAmount"] == order.total and got["refundRequest"]["status"] == "paid"
    assert sold(api_db, order) == before - 2
    assert decide(admin, order.id, "paid").status_code == 409
    assert sold(api_db, order) == before - 2
    with pytest.raises(HTTPException, match="hoàn tiền"):
        checkin.check_in(api_db, owner, a)
    api_db.rollback()
    assert booking.held_by_tier(api_db, logged_customer.id, order.event_id, order.show_id).get("thuong", 0) == 0
    log = api_db.scalar(select(AdminAudit).where(AdminAudit.action == "order_refund", AdminAudit.target_id == order.id))
    assert order.id in log.summary


def test_approve_frees_the_seats(c, api_db, logged_customer, admin):
    order, _codes, seats = buy_seats(api_db, logged_customer)
    ask(c, order.id)
    assert decide(admin, order.id, "paid").status_code == 200
    assert api_db.scalar(select(func.count()).select_from(SeatHold).where(
        SeatHold.event_id == order.event_id, SeatHold.show_id == order.show_id, SeatHold.seat_id.in_(seats))) == 0


def test_reject_needs_a_reason_and_unlocks_the_tickets(c, api_db, logged_customer, admin, owner):
    order, (a, _) = buy(api_db, logged_customer)
    before = sold(api_db, order)
    ask(c, order.id)
    assert decide(admin, order.id, "rejected", " ").status_code == 400
    assert decide(admin, order.id, "rejected", "Lý do cá nhân").status_code == 200
    got = mine(c, order.id)
    assert got["status"] == "paid" and got["refundRequest"]["status"] == "rejected" and got["refundRequest"]["note"] == "Lý do cá nhân"
    assert sold(api_db, order) == before
    assert checkin.check_in(api_db, owner, a)["result"] == "checked-in"
    api_db.commit()


@pytest.mark.parametrize("over,msg", [({"reason": "x"}, "lý do"), ({"detail": "ngắn"}, "ít nhất 10"), ({"detail": "x" * 1001}, "tối đa"),
                                      ({"accountNo": "12ab"}, ""), ({"bankName": ""}, ""), ({"accountName": None}, "")])
def test_bad_input(c, api_db, logged_customer, admin, over, msg):
    order, _ = buy(api_db, logged_customer)
    r = ask(c, order.id, **over)
    assert r.status_code == 400 and msg in r.text


def test_who_and_what_can_be_refunded(c, api_db, logged_customer, admin):
    friend = TestClient(app)
    login(friend, "ban-hoan@x.vn")
    order, (a, b) = buy(api_db, logged_customer)
    assert ask(friend, order.id).status_code == 404  # đơn người khác
    assert undo(friend, order.id).status_code == 409
    assert c.get("/api/admin/refund-requests").status_code == 403
    lid = c.post("/api/resale/listings", json={"ticketCodes": [a], "price": 50000, "allowPartial": True})
    assert lid.status_code in (200, 201), lid.text
    assert "đăng bán" in ask(c, order.id).text
    assert c.post(f"/api/orders/{order.id}/tickets/{b}/gift", json={"email": "ban-hoan@x.vn"}).status_code == 200
    assert "đã tặng" in ask(c, order.id).text
    gift = friend.get("/api/orders").json()["orders"][0]
    assert ask(friend, gift["id"]).status_code == 409


def test_not_after_the_show_started_nor_for_a_free_order(c, api_db, logged_customer, admin):
    order, _ = buy(api_db, logged_customer)
    api_db.execute(update(Order).where(Order.id == order.id).values(discount=Order.subtotal, total=0))
    api_db.commit()
    assert "0 đồng" in ask(c, order.id).text
    api_db.execute(update(Order).where(Order.id == order.id).values(discount=0, total=Order.subtotal))
    show = api_db.get(Show, (order.event_id, order.show_id))
    old = show.starts_at
    try:
        show.starts_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        api_db.commit()
        assert "đã bắt đầu" in ask(c, order.id).text
    finally:
        show.starts_at = old
        api_db.commit()


def test_cancelled_event_closes_the_request(c, api_db, logged_customer, admin):
    order, _ = buy(api_db, logged_customer)
    ask(c, order.id)
    org_events._refund_paid_orders(api_db, order.event_id)
    refunds.close_event(api_db, order.event_id)
    api_db.commit()
    assert decide(admin, order.id, "paid").status_code == 409
    got = mine(c, order.id)
    assert got["status"] == "refunded" and got["refundRequest"] is None


def test_mails_hide_the_account_number(c, api_db, logged_customer, admin, monkeypatch):
    order, _ = buy(api_db, logged_customer)
    ask(c, order.id)
    r = api_db.scalar(select(RefundRequest).where(RefundRequest.order_id == order.id))
    sent = notify.refund_requested.__wrapped__(api_db, r, logged_customer.email)
    decide(admin, order.id, "rejected", "Không đủ điều kiện")
    api_db.expire_all()
    done = notify.refund_decided.__wrapped__(api_db, r)
    assert {m["To"] for m in done} == {"nhan@x.vn", logged_customer.email}
    for m in sent + done:
        text = m.get_body(("plain",)).get_content()
        assert order.id in text and "6789" in text and "0123456789" not in text
    assert "Không đủ điều kiện" in done[0].get_body(("plain",)).get_content()


def test_checkin_and_request_at_the_same_time(engine, api_db, logged_customer, admin, owner, monkeypatch):
    order, (a, _) = buy(api_db, logged_customer)
    oid, user = order.id, logged_customer
    uid = user.id
    from app.models.users import User
    for module in (refunds, checkin):  # lần lượt từng bên giữ khoá trước
        won, lost = winner_loser(race(engine, lambda s: refunds.create(s, s.get(User, uid), oid, RefundIn(**BODY)).id,
                                      lambda s: checkin.check_in(s, owner, a)["result"], module=module, monkeypatch=monkeypatch))
        assert lost.value == 409
        api_db.rollback()
        api_db.execute(update(Ticket).where(Ticket.order_id == oid).values(checked_in_at=None))
        api_db.query(RefundRequest).filter_by(order_id=oid).delete()
        api_db.commit()


def test_two_admins_decide_once(engine, api_db, c, logged_customer, admin, monkeypatch):
    order, _ = buy(api_db, logged_customer)
    before = sold(api_db, order)
    ask(c, order.id)
    rid = api_db.scalar(select(RefundRequest.id).where(RefundRequest.order_id == order.id))
    from app.models.users import User
    aid = api_db.scalar(select(User.id).where(User.email == "quantri-hoan@x.vn"))
    api_db.commit()
    go = lambda s: refunds.decide(s, s.get(User, aid), rid, "paid", None).id  # noqa: E731
    _, lost = winner_loser(race(engine, go, go, module=refunds, monkeypatch=monkeypatch))
    assert lost.value == 409 and sold(api_db, order) == before - 2
