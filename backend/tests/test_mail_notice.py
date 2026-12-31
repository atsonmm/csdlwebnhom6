"""Cờ `mailed`: web chỉ nhắc xem Thư rác khi tài khoản MỚI thật sự được gửi thư chào mừng"""
import pytest

from app.services import mailer
from tests.auth_helpers import sign_up
from tests.test_api_auth_google import google, post, token  # noqa: F401  (google: fixture tự dùng)


@pytest.fixture
def mail_on(monkeypatch):
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "send_all", lambda messages: len(messages))


def register(c, identifier):
    r = sign_up(c, identifier)
    c.cookies.clear()
    return r.json()["mailed"]


def test_register_says_whether_mail_was_sent(c, mail_on):
    assert register(c, "an@x.vn") is True


def test_register_without_smtp_is_not_mailed(c):
    assert register(c, "an@x.vn") is False


def test_google_only_first_login_is_mailed(c, mail_on):
    assert post(c, token()).json()["mailed"] is True
    c.cookies.clear()
    assert post(c, token()).json()["mailed"] is False
