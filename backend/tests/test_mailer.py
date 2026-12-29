"""Gửi email đặt lại mật khẩu: dùng SMTP giả, không gửi ra mạng"""
import logging
import smtplib

import pytest
from pydantic import SecretStr

from app.config.settings import settings
from app.services import mailer

FORGOT = "/api/auth/forgot"
SECRET = "mat-khau-smtp-thu"


class FakeSMTP:
    sent: list = []
    calls: list = []
    fail = False

    def __init__(self, host, port, **kw):
        if FakeSMTP.fail:
            raise OSError("không kết nối được")

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def starttls(self, **kw):
        FakeSMTP.calls.append("tls")

    def login(self, user, password):
        FakeSMTP.calls.append(("login", password))

    def send_message(self, msg):
        FakeSMTP.sent.append(msg)


@pytest.fixture
def smtp(monkeypatch):
    FakeSMTP.sent, FakeSMTP.calls, FakeSMTP.fail = [], [], False
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    for k, v in {"smtp_host": "smtp.test", "smtp_port": 587, "smtp_user": "san@ve.test", "smtp_from": "", "smtp_password": SecretStr(SECRET),
                 "public_url": "https://ve.example.vn", "env": "prod"}.items():
        monkeypatch.setattr(settings, k, v)
    return FakeSMTP


@pytest.fixture
def registered(c):
    for ident in ("an@x.vn", "0912345671"):
        assert c.post("/api/auth/register", json={"name": "An", "identifier": ident, "password": "matkhau1"}).status_code == 201
        c.cookies.clear()


def test_reset_link_is_emailed_over_tls_and_works(c, registered, smtp, caplog):
    with caplog.at_level(logging.DEBUG):
        r = c.post(FORGOT, json={"identifier": "an@x.vn"})
    assert r.json() == {"ok": True}
    msg, = smtp.sent
    assert msg["To"] == "an@x.vn" and msg["From"] == "san@ve.test" and smtp.calls == ["tls", ("login", SECRET)]
    link = next(x for x in msg.get_body(("plain",)).get_content().splitlines() if x.startswith("https://ve.example.vn/?reset="))
    html = msg.get_body(("html",)).get_content()
    assert f'href="{link}"' in html and "cid:logo@ticketnow" in html
    token = link.split("reset=")[1]
    assert token not in caplog.text and SECRET not in caplog.text  # log không được chứa liên kết
    assert c.post("/api/auth/reset", json={"token": token, "password": "matkhaumoi"}).status_code == 200


def test_unknown_or_phone_only_account_same_answer_no_email(c, registered, smtp):
    for ident in ("khongco@x.vn", "0912345671"):
        assert c.post(FORGOT, json={"identifier": ident}).json() == {"ok": True}
    assert smtp.sent == []


def test_mail_server_down_is_not_shown_to_customer(c, registered, smtp, caplog):
    smtp.fail = True
    r = c.post(FORGOT, json={"identifier": "an@x.vn"})
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert "Không gửi được email: OSError" in caplog.text and "reset=" not in caplog.text


def test_prod_without_public_url_never_emails_a_host_header_link(c, registered, smtp, monkeypatch):
    monkeypatch.setattr(settings, "public_url", "")
    assert c.post(FORGOT, json={"identifier": "an@x.vn"}, headers={"host": "ke-xau.example"}).json() == {"ok": True}
    assert smtp.sent == []


def test_prod_without_smtp_does_not_log_the_link(c, registered, monkeypatch, caplog):
    monkeypatch.setattr(settings, "env", "prod")
    assert c.post(FORGOT, json={"identifier": "an@x.vn"}).json() == {"ok": True}
    assert "SMTP_HOST" in caplog.text and "reset=" not in caplog.text


def test_dev_with_smtp_sends_email_instead_of_showing_link(c, registered, smtp, monkeypatch):
    monkeypatch.setattr(settings, "env", "dev")
    assert c.post(FORGOT, json={"identifier": "an@x.vn"}).json() == {"ok": True} and len(smtp.sent) == 1


def test_line_break_in_address_cannot_add_headers(smtp):
    assert mailer.send("a@x.vn\nBcc: b@x.vn", "x", "y") is False and smtp.sent == []
