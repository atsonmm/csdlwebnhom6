"""Lưu sự kiện, theo dõi Ban tổ chức, nhắc mở bán (migration 0033)"""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.models.catalog import Event
from app.models.saved import SaleReminder
from app.models.users import User
from app.services import saved
from tests.api_helpers import drop_org_event, make_org_event
from tests.conftest import _login_as
from tests.resale_helpers import LIST_EVENT
from tests.test_mailer import smtp as fake_smtp  # noqa: F401


def put(client, url):
    return client.put(url, json={})  # máy chủ chỉ nhận JSON (chống CSRF)


def remove(client, url):
    return client.request("DELETE", url, json={})


def now():
    return datetime.now(timezone.utc)


@pytest.fixture
def smtp(fake_smtp, monkeypatch):  # noqa: F811
    monkeypatch.setattr("app.config.settings.settings.cookie_secure", False)
    return fake_smtp


@pytest.fixture
def coming(api_db):
    """Sự kiện của Ban tổ chức, một giờ nữa mới mở bán"""
    ev = make_org_event(api_db, slug="sap-mo-ban", reviewed_at=now() - timedelta(days=2))
    api_db.execute(update(Event).where(Event.id == ev.id).values(sale_start=now() + timedelta(hours=1)))
    api_db.commit()
    yield ev
    api_db.rollback()
    drop_org_event(api_db, ev)


def open_sale(api_db, ev, ago=timedelta(minutes=1)):
    api_db.execute(update(Event).where(Event.id == ev.id).values(sale_start=now() - ago))
    api_db.commit()


@pytest.fixture
def factory(engine):
    return sessionmaker(bind=engine)


# ------------------------------------------------------------------ lưu, theo dõi
def test_save_is_kept_in_the_account_and_repeatable(c, logged_customer):
    url = f"/api/saved/events/{LIST_EVENT}"
    assert put(c, url).json() == {"on": True} and put(c, url).json() == {"on": True}
    assert c.get("/api/saved/ids").json()["events"] == [LIST_EVENT]
    assert [e["slug"] for e in c.get("/api/saved").json()["events"]] == [LIST_EVENT]
    assert remove(c, url).json() == {"on": False} and remove(c, url).json() == {"on": False}
    assert c.get("/api/saved/ids").json() == {"events": [], "reminders": [], "organizers": []}


def test_follow_an_organizer(c, logged_customer, coming):
    url = f"/api/saved/organizers/{coming.organizer_id}"
    assert put(c, url).status_code == 200 and put(c, url).status_code == 200
    assert c.get("/api/saved/ids").json()["organizers"] == [coming.organizer_id]
    org, = c.get("/api/saved").json()["organizers"]
    assert set(org) == {"id", "orgName", "logoUrl"}  # không lộ điện thoại, ngân hàng
    remove(c, url)
    assert c.get("/api/saved").json()["organizers"] == []


def test_each_account_sees_only_its_own_list(c, logged_customer, api_db):
    put(c, f"/api/saved/events/{LIST_EVENT}")
    other = TestClient(app)
    _login_as(api_db, other, "nguoikhac@x.vn", "customer")
    assert other.get("/api/saved/ids").json()["events"] == []
    remove(other, f"/api/saved/events/{LIST_EVENT}")
    assert c.get("/api/saved/ids").json()["events"] == [LIST_EVENT]


@pytest.mark.parametrize("path", ["events/khong-co", "reminders/khong-co", "organizers/999999", "organizers/abc", "organizers/99999999999999"])
def test_unknown_target_is_404(c, logged_customer, path):
    assert put(c, f"/api/saved/{path}").status_code == 404


def test_hidden_event_cannot_be_saved_and_leaves_the_list(c, logged_customer, coming, api_db):
    url = f"/api/saved/events/{coming.slug}"
    assert put(c, url).status_code == 200
    api_db.execute(update(Event).where(Event.id == coming.id).values(status="cancelled", cancel_reason="Thử huỷ", cancelled_by="admin", cancelled_at=now()))
    api_db.commit()
    assert put(c, url).status_code == 404
    assert c.get("/api/saved").json()["events"] == []


# ------------------------------------------------------------------ nhắc mở bán
def test_reminder_is_refused_when_already_on_sale_or_without_email(c, logged_customer, coming, api_db):
    r = put(c, f"/api/saved/reminders/{LIST_EVENT}")
    assert r.status_code == 400 and r.json() == {"error": "Sự kiện đã mở bán, bạn có thể mua vé ngay"}
    api_db.execute(update(User).where(User.id == logged_customer.id).values(email=None, phone="0912345999"))
    api_db.commit()
    r = put(c, f"/api/saved/reminders/{coming.slug}")
    assert r.status_code == 400 and r.json() == {"error": "Hãy thêm email ở Trang cá nhân để nhận lời nhắc"}


def test_one_email_when_the_sale_opens(c, logged_customer, coming, api_db, smtp, factory):
    assert put(c, f"/api/saved/reminders/{coming.slug}").json() == {"on": True}
    assert c.get("/api/saved/ids").json()["reminders"] == [coming.slug]
    assert saved.send_due(factory) == 0 and smtp.sent == []  # chưa tới giờ
    open_sale(api_db, coming)
    assert saved.send_due(factory) == 1 and saved.send_due(factory) == 0
    msg, = smtp.sent
    body = msg.get_body(("plain",)).get_content()
    assert msg["To"] == "khach@x.vn" and msg["Subject"] == f"Đã mở bán: {coming.title}"
    assert f"https://ve.example.vn/su-kien/{coming.slug}" in body
    assert c.get("/api/saved/ids").json()["reminders"] == []


def test_cancelled_reminder_is_not_sent(c, logged_customer, coming, api_db, smtp, factory):
    put(c, f"/api/saved/reminders/{coming.slug}")
    remove(c, f"/api/saved/reminders/{coming.slug}")
    open_sale(api_db, coming)
    assert saved.send_due(factory) == 0 and smtp.sent == []


@pytest.mark.parametrize("ago,kept", [(timedelta(minutes=5), True), (timedelta(hours=3), False)])
def test_mail_server_down_retries_only_for_an_hour(c, logged_customer, coming, api_db, smtp, factory, monkeypatch, ago, kept):
    put(c, f"/api/saved/reminders/{coming.slug}")
    open_sale(api_db, coming, ago)
    monkeypatch.setattr("app.services.mailer.send_all", lambda messages: 0)
    assert saved.send_due(factory) == 0
    api_db.rollback()
    waiting = api_db.scalar(select(SaleReminder.sent_at).where(SaleReminder.event_id == coming.id)) is None
    assert waiting is kept


def test_nothing_is_consumed_while_mail_is_not_configured(c, logged_customer, coming, api_db, factory):
    put(c, f"/api/saved/reminders/{coming.slug}")
    open_sale(api_db, coming)
    assert saved.send_due(factory) == 0
    api_db.rollback()
    assert api_db.scalar(select(SaleReminder.sent_at).where(SaleReminder.event_id == coming.id)) is None


def test_two_servers_do_not_send_twice(c, logged_customer, coming, api_db, smtp, factory):
    from concurrent.futures import ThreadPoolExecutor

    put(c, f"/api/saved/reminders/{coming.slug}")
    open_sale(api_db, coming)
    with ThreadPoolExecutor(4) as pool:
        assert sum(pool.map(lambda _: saved.send_due(factory), range(4))) == 1
    assert len(smtp.sent) == 1


def test_reminder_can_be_set_again_after_the_sale_date_moves(c, logged_customer, coming, api_db, smtp, factory):
    put(c, f"/api/saved/reminders/{coming.slug}")
    open_sale(api_db, coming)
    saved.send_due(factory)
    api_db.execute(update(Event).where(Event.id == coming.id).values(sale_start=now() + timedelta(hours=1)))
    api_db.commit()
    assert put(c, f"/api/saved/reminders/{coming.slug}").status_code == 200
    assert c.get("/api/saved/ids").json()["reminders"] == [coming.slug]
