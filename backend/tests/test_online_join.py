"""Link tham gia sự kiện online: chỉ người có vé còn hiệu lực mới thấy"""
from types import SimpleNamespace

import pytest
from sqlalchemy import select, update

from app.models.catalog import Event
from app.models.sales import Order, Ticket
from app.services import booking, notify
from app.utils.online import join_info, public_address
from tests.resale_helpers import LIST_EVENT, buy
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)

LINK = "https://zoom.us/j/123456?pwd=bimat"


@pytest.fixture
def online(api_db):
    old = api_db.execute(select(Event.is_online, Event.address).where(Event.slug == LIST_EVENT)).one()
    api_db.execute(update(Event).where(Event.slug == LIST_EVENT).values(is_online=True, address=LINK))
    api_db.commit()
    yield
    api_db.rollback()
    api_db.execute(update(Event).where(Event.slug == LIST_EVENT).values(is_online=old.is_online, address=old.address))
    api_db.commit()


def test_public_pages_never_show_the_link(c, online):
    for url in (f"/api/events/{LIST_EVENT}", f"/api/events/{LIST_EVENT}/resale"):
        r = c.get(url)
        assert r.status_code == 200 and "zoom.us" not in r.text, url


def test_only_a_valid_ticket_shows_the_link(c, api_db, online, logged_customer):
    buy(api_db, logged_customer)
    [order] = c.get("/api/orders").json()["orders"]
    assert order["isOnline"] is True and order["joinInfo"] == LINK and order["address"] == ""
    api_db.execute(update(Ticket).where(Ticket.order_id == order["id"]).values(transferred_at=select(Order.created_at).where(Order.id == order["id"]).scalar_subquery()))
    api_db.commit()
    r = c.get("/api/orders")
    assert r.json()["orders"][0]["joinInfo"] is None and "zoom.us" not in r.text


def test_ticket_email_carries_the_link(api_db, online, logged_customer):
    order, _ = buy(api_db, logged_customer)
    [msg] = notify.order_paid.__wrapped__(api_db, booking.orders_json(api_db, [order])[0])
    text = msg.get_body(("plain",)).get_content()
    assert LINK in text and "cổng" not in text


def test_refunded_order_has_no_link(c, api_db, online, logged_customer):
    buy(api_db, logged_customer)
    api_db.execute(update(Order).values(status="refunded"))
    api_db.commit()
    assert "zoom.us" not in c.get("/api/orders").text


def test_helpers():
    def ev(online, address):
        return SimpleNamespace(is_online=online, address=address)
    assert public_address(ev(False, "1 Tràng Tiền")) == "1 Tràng Tiền" and join_info(ev(False, "1 Tràng Tiền")) is None
    assert join_info(ev(True, "[ĐỊA CHỈ], Online")) is None  # Ban tổ chức để trống
