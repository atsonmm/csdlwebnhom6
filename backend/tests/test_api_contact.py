"""POST /api/events/{slug}/contact: khách gửi câu hỏi cho Ban tổ chức. SMTP giả, không gửi ra mạng"""
import pytest
from sqlalchemy import update

from app.models.catalog import Event
from app.models.users import User
from tests.api_helpers import drop_org_event, make_org_event
from tests.test_mailer import smtp as fake_smtp  # noqa: F401

URL = "/api/events/hoi-btc/contact"
ASK = {"message": "Sự kiện có chỗ gửi xe máy không ạ?"}


@pytest.fixture
def smtp(fake_smtp, monkeypatch):  # noqa: F811
    monkeypatch.setattr("app.config.settings.settings.cookie_secure", False)
    return fake_smtp


@pytest.fixture
def event(api_db):
    ev = make_org_event(api_db, slug="hoi-btc")
    ev.contact_email = "hotro@btc.vn"
    api_db.commit()
    yield ev
    drop_org_event(api_db, ev)


def test_question_reaches_the_organizer_and_reply_goes_to_the_asker(c, event, smtp, logged_customer):
    r = c.post(URL, json=ASK)
    assert r.status_code == 200 and r.json() == {"ok": True}  # không lộ email Ban tổ chức
    [msg] = smtp.sent
    assert msg["To"] == "hotro@btc.vn" and msg["Reply-To"] == "khach@x.vn"
    body = msg.get_body(("plain",)).get_content()
    assert ASK["message"] in body and event.title in body


def test_question_cannot_inject_html(c, event, smtp, logged_customer):
    assert c.post(URL, json={"message": "<a href='http://xau.vn'>bấm vào đây</a>"}).status_code == 200
    assert "<a href='http://xau.vn'" not in smtp.sent[0].get_body(("html",)).get_content()


def test_login_is_required(c, event, smtp):
    assert c.post(URL, json=ASK).status_code == 401
    assert smtp.sent == []


@pytest.mark.parametrize("message", ["", "ngắn", "a" * 1001, None, 5])
def test_bad_question(c, event, smtp, logged_customer, message):
    assert c.post(URL, json={"message": message}).status_code == 400
    assert smtp.sent == []


def test_unknown_or_hidden_event(c, api_db, event, smtp, logged_customer):
    assert c.post("/api/events/khong-co/contact", json=ASK).status_code == 404
    api_db.execute(update(Event).where(Event.id == event.id).values(status="pending"))
    api_db.commit()
    assert c.post(URL, json=ASK).status_code == 404


def test_button_follows_the_contact_email_and_the_address_stays_private(c, api_db, event, smtp, logged_customer):
    r = c.get("/api/events/hoi-btc")
    assert r.json()["canContact"] is True and "hotro@btc.vn" not in r.text
    api_db.execute(update(Event).where(Event.id == event.id).values(contact_email=None))
    api_db.commit()
    assert c.get("/api/events/hoi-btc").json()["canContact"] is False
    assert c.post(URL, json=ASK).status_code == 409
    assert smtp.sent == []


def test_account_without_email(c, api_db, event, smtp, logged_customer):
    api_db.execute(update(User).where(User.id == logged_customer.id).values(email=None, phone="0900000123"))
    api_db.commit()
    assert "email" in c.post(URL, json=ASK).json()["error"]
    assert smtp.sent == []


def test_five_questions_an_hour(c, event, smtp, logged_customer):
    assert [c.post(URL, json=ASK).status_code for _ in range(6)] == [200] * 5 + [429]
    assert len(smtp.sent) == 5


def test_mail_failure_is_reported(c, event, smtp, logged_customer, monkeypatch):
    smtp.fail = True
    assert c.post(URL, json=ASK).status_code == 503
    monkeypatch.setattr("app.config.settings.settings.smtp_host", "")
    assert c.post(URL, json=ASK).status_code == 503
