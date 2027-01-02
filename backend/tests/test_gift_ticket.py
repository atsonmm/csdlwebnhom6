"""POST /api/orders/{id}/tickets/{code}/gift: tặng vé cho tài khoản khác"""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.main import app
from app.middlewares.ratelimit import gift_quota
from app.models.catalog import Event, Show
from app.models.sales import Order, SeatHold, Ticket
from app.services import checkin, notify, org_events
from tests.booking_helpers import event_id, login, make_customer
from tests.resale_helpers import LIST_EVENT, buy, buy_seats
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)

TO = "ban-nhan@x.vn"


@pytest.fixture
def friend(api_db, logged_customer):
    gift_quota.reset()
    make_customer(api_db, TO)
    other = TestClient(app)
    login(other, TO)
    return other


@pytest.fixture
def owner(api_db):
    """Gán tạm sự kiện thử cho một Ban tổ chức để soát vé được"""
    ev = api_db.get(Event, event_id(api_db, LIST_EVENT))
    old, org = ev.organizer_id, make_customer(api_db, "btc-tang@x.vn")
    org.role = "organizer"
    from app.models.users import Organizer
    if api_db.get(Organizer, org.id) is None:
        api_db.add(Organizer(user_id=org.id, org_name="BTC Tặng vé", phone="0912345670"))
    api_db.flush()
    ev.organizer_id = org.id
    api_db.commit()
    yield org.id
    api_db.rollback()
    api_db.execute(update(Event).where(Event.slug == LIST_EVENT).values(organizer_id=old))
    api_db.commit()


def give(c, order_id, code, email=TO):
    return c.post(f"/api/orders/{order_id}/tickets/{code}/gift", json={"email": email})


def orders(c):
    return c.get("/api/orders").json()["orders"]


def test_receiver_gets_a_new_code_and_the_old_one_stops_working(c, api_db, logged_customer, friend, owner):
    order, (a, b) = buy(api_db, logged_customer, n=2)
    assert give(c, order.id, a, " BAN-nhan@X.vn ").json() == {"email": TO}
    [mine] = orders(c)
    left = {t["code"]: t for t in mine["tickets"]}
    assert left[a]["giftedTo"] == TO and left[a]["transferredAt"] and left[b]["giftedTo"] is None
    [got] = orders(friend)
    [ticket] = got["tickets"]
    assert got["kind"] == "gift" and got["giftFrom"] == "khach@x.vn" and got["total"] == 0 and ticket["price"] == 0
    assert ticket["code"] not in (a, b) and "khach@x.vn" not in str(got["buyer"])
    with pytest.raises(Exception, match="chuyển nhượng"):
        checkin.check_in(api_db, owner, a)
    api_db.rollback()
    assert checkin.check_in(api_db, owner, ticket["code"])["result"] == "checked-in"
    api_db.commit()
    assert give(c, order.id, a).status_code == 409  # không tặng hai lần
    assert give(friend, got["id"], ticket["code"], "khach@x.vn").status_code == 409  # đã vào cổng


def test_gift_can_be_passed_on_but_not_resold(c, api_db, logged_customer, friend):
    order, (a, _) = buy(api_db, logged_customer, n=2)
    assert give(c, order.id, a).status_code == 200
    [got] = orders(friend)
    code = got["tickets"][0]["code"]
    r = friend.post("/api/resale/listings", json={"ticketCodes": [code], "price": 50000, "allowPartial": True})
    assert r.status_code == 400 and "được tặng" in r.text
    mine = friend.get("/api/resale/mine").json()
    assert code not in str(mine["eligible"])
    assert give(friend, got["id"], code, "khach@x.vn").status_code == 200
    assert [o["kind"] for o in orders(c)].count("gift") == 1


def test_seat_follows_the_ticket(c, api_db, logged_customer, friend):
    order, codes, seats = buy_seats(api_db, logged_customer, n=2)
    first = api_db.scalar(select(Ticket.seat_id).where(Ticket.code == codes[0]))
    assert give(c, order.id, codes[0]).status_code == 200
    [got] = orders(friend)
    api_db.expire_all()
    holders = dict(api_db.execute(select(SeatHold.seat_id, SeatHold.order_id)
                                  .where(SeatHold.event_id == order.event_id, SeatHold.show_id == order.show_id, SeatHold.seat_id.in_(seats))).all())
    assert holders == {s: (got["id"] if s == first else order.id) for s in seats} and got["tickets"][0]["seat"]


def test_cancelled_event_refunds_only_the_buyer(c, api_db, logged_customer, friend):
    order, (a, _) = buy(api_db, logged_customer, n=2)
    total = order.total
    assert give(c, order.id, a).status_code == 200
    ev = api_db.get(Event, order.event_id)
    org_events._refund_paid_orders(api_db, ev.id)
    api_db.commit()
    assert orders(c)[0]["refundAmount"] == total
    [got] = orders(friend)
    assert got["status"] == "refunded" and got["refundAmount"] == 0
    mails = {m["To"]: m.get_body(("plain",)).get_content() for m in notify.event_cancelled.__wrapped__(api_db, ev.id)}
    assert "hoàn" not in mails[TO] and "hoàn tiền" in mails["nhan@x.vn"]


def test_revenue_does_not_change(c, api_db, logged_customer, friend, owner):
    order, (a, _) = buy(api_db, logged_customer, n=2)
    before = c.get("/api/orders").status_code, _revenue(api_db, owner)
    assert give(c, order.id, a).status_code == 200
    assert (200, _revenue(api_db, owner)) == before


def _revenue(db, org):
    from app.services import org_orders
    p = org_orders.parse_list_params(q="", event_id="", status="", day_from="", day_to="", page="", page_size="")
    db.commit()
    return org_orders.list_orders(db, org, **p)["summary"]


@pytest.mark.parametrize("email,status", [("khach@x.vn", 400), ("khong-phai-email", 400), ("chua-dang-ky@x.vn", 404)])
def test_wrong_receiver(c, api_db, logged_customer, friend, email, status):
    order, (a, _) = buy(api_db, logged_customer, n=2)
    assert give(c, order.id, a, email).status_code == status
    assert orders(c)[0]["tickets"][0]["transferredAt"] is None


def test_only_the_owner_before_the_show_and_not_while_listed(c, api_db, logged_customer, friend):
    order, (a, b) = buy(api_db, logged_customer, n=2)
    assert give(friend, order.id, a, "khach@x.vn").status_code == 404
    assert c.post("/api/resale/listings", json={"ticketCodes": [a], "price": 50000, "allowPartial": True}).status_code == 201
    assert give(c, order.id, a).status_code == 409
    show = api_db.get(Show, (order.event_id, order.show_id))
    old = show.starts_at
    show.starts_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    api_db.commit()
    try:
        assert give(c, order.id, b).status_code == 409
    finally:
        show.starts_at = old
        api_db.commit()


def test_receiver_cannot_go_over_the_account_limit(c, api_db, logged_customer, friend, monkeypatch):
    order, (a, b) = buy(api_db, logged_customer, n=2)
    monkeypatch.setattr("app.services.booking.tier_cap", lambda tier: 1)
    assert give(c, order.id, a).status_code == 200
    r = give(c, order.id, b)
    assert r.status_code == 409 and "đã có đủ 1 vé" in r.text


def test_same_ticket_given_twice_at_once_goes_to_one_person(c, api_db, logged_customer, friend):
    """Hai yêu cầu cùng lúc: bên sau chờ khoá rồi thấy vé đã chuyển"""
    import threading

    from fastapi import HTTPException

    from app.models.users import User
    from app.services import gifts

    make_customer(api_db, "ban-nhan-2@x.vn")
    order, (a, _) = buy(api_db, logged_customer, n=2)
    oid, uid, out, gate = order.id, logged_customer.id, [], threading.Barrier(2)
    api_db.commit()

    def run(email):
        with Session(api_db.get_bind()) as s:
            me = s.get(User, uid)
            gate.wait()
            try:
                gifts.give(s, me, oid, a, email)
                s.commit()
                out.append(200)
            except HTTPException as e:
                s.rollback()
                out.append(e.status_code)

    ts = [threading.Thread(target=run, args=(e,)) for e in (TO, "ban-nhan-2@x.vn")]
    [t.start() for t in ts]
    [t.join(20) for t in ts]
    assert sorted(out) == [200, 409]
    assert api_db.scalar(select(func.count()).select_from(Order).where(Order.kind == "gift", Order.event_id == order.event_id)) == 1


def test_gift_emails(c, api_db, logged_customer, friend):
    from app.services import booking

    order, (a, _) = buy(api_db, logged_customer, n=2)
    assert give(c, order.id, a).status_code == 200
    gift = booking.orders_json(api_db, [api_db.scalar(select(Order).where(Order.kind == "gift", Order.event_id == order.event_id))])[0]
    to, back = notify.ticket_given.__wrapped__(api_db, gift, "khach@x.vn")
    body = to.get_body(("plain",)).get_content()
    assert to["To"] == TO and gift["tickets"][0]["code"] in body and "Tổng tiền" not in body
    receipt = back.get_body(("plain",)).get_content()
    assert back["To"] == "khach@x.vn" and gift["tickets"][0]["code"] not in receipt  # người tặng không thấy mã mới
