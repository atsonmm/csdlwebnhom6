"""POST /api/orders/{id}/email: gửi lại vé. SMTP giả, không gửi ra mạng"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.middlewares.ratelimit import ticket_mail_quota
from app.models.catalog import Show
from app.models.sales import Order, Ticket
from tests.booking_helpers import make_customer
from tests.resale_helpers import buy
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)
from tests.test_mailer import FakeSMTP
from tests.test_mailer import smtp as fake_smtp  # noqa: F401


@pytest.fixture
def smtp(fake_smtp, monkeypatch):  # noqa: F811
    monkeypatch.setattr("app.config.settings.settings.cookie_secure", False)
    ticket_mail_quota.reset()
    return fake_smtp


@pytest.fixture
def bought(api_db, logged_customer):
    order, codes = buy(api_db, logged_customer, n=2)
    api_db.execute(update(Order).where(Order.id == order.id).values(buyer_email="go-sai@x.vn"))
    api_db.commit()
    return order, codes


def send(c, order_id, to="order"):
    return c.post(f"/api/orders/{order_id}/email", json={"to": to})


def test_sends_to_order_or_account_email_only(c, smtp, bought):
    order, codes = bought
    assert send(c, order.id).json() == {"email": "go-sai@x.vn"}
    assert send(c, order.id, "account").json() == {"email": "khach@x.vn"}
    assert [m["To"] for m in smtp.sent] == ["go-sai@x.vn", "khach@x.vn"]
    body = smtp.sent[1].get_body(("plain",)).get_content()
    assert all(code in body for code in codes) and "gửi lại vé" in body
    assert send(c, order.id, "nguoi-la@x.vn").status_code in (400, 422) and len(smtp.sent) == 2


def test_only_usable_tickets_are_sent(c, api_db, smtp, bought):
    order, (used, good) = bought
    api_db.execute(update(Ticket).where(Ticket.code == used).values(checked_in_at=datetime.now(timezone.utc)))
    api_db.commit()
    assert send(c, order.id).status_code == 200
    body = smtp.sent[0].get_body(("plain",)).get_content()
    assert good in body and used not in body
    api_db.execute(update(Order).where(Order.id == order.id).values(status="refunded"))
    api_db.commit()
    assert send(c, order.id).status_code == 409 and len(smtp.sent) == 1


def test_finished_show_has_nothing_to_send(c, api_db, smtp, bought):
    order, _ = bought
    show = api_db.get(Show, (order.event_id, order.show_id))
    old = show.starts_at
    show.starts_at = datetime.now(timezone.utc) - timedelta(days=2)
    api_db.commit()
    try:
        assert send(c, order.id).status_code == 409 and smtp.sent == []
    finally:
        show.starts_at = old
        api_db.commit()


def test_someone_elses_order_is_not_found(c, api_db, smtp, logged_customer):
    other, _ = buy(api_db, make_customer(api_db, "nguoikhac-mail@x.vn"))
    assert send(c, other.id).status_code == 404 and smtp.sent == []


def test_failures_are_reported_and_sends_are_limited(c, smtp, bought, monkeypatch):
    order, _ = bought
    FakeSMTP.fail = True
    assert send(c, order.id).status_code == 503
    FakeSMTP.fail = False
    assert [send(c, order.id).status_code for _ in range(5)] == [200] * 4 + [429]
    monkeypatch.setattr("app.config.settings.settings.smtp_host", "")
    assert send(c, order.id).status_code == 503
