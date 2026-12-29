"""Lệnh python -m app.check_mail: dùng SMTP giả, không gửi ra mạng"""
import smtplib

import pytest
from pydantic import SecretStr

from app import check_mail
from app.config.settings import settings

SECRET = "mat-khau-smtp-thu"


@pytest.fixture
def smtp(monkeypatch):
    class FakeSMTP:
        sent: list = []
        error: Exception | None = None

        def __init__(self, *a, **kw):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def starttls(self, **kw):
            pass

        def login(self, user, password):
            if FakeSMTP.error:
                raise FakeSMTP.error

        def send_message(self, msg):
            FakeSMTP.sent.append(msg)

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    for k, v in {"smtp_host": "smtp.test", "smtp_port": 587, "smtp_user": "san@ve.test", "smtp_from": "",
                 "smtp_password": SecretStr(SECRET), "public_url": "https://ve.example.vn", "env": "prod"}.items():
        monkeypatch.setattr(settings, k, v)
    return FakeSMTP


def test_sends_one_email(smtp, capsys):
    assert check_mail.main(["--to", "an@x.vn"]) == 0
    msg, = smtp.sent
    assert msg["To"] == "an@x.vn" and "Đã gửi" in capsys.readouterr().out


@pytest.mark.parametrize("key, empty, name", [("smtp_host", "", "SMTP_HOST"), ("smtp_user", "", "SMTP_USER"),
                                              ("smtp_password", SecretStr(""), "SMTP_PASSWORD"), ("public_url", "", "PUBLIC_URL")])
def test_missing_setting_is_named_and_nothing_sent(smtp, monkeypatch, capsys, key, empty, name):
    monkeypatch.setattr(settings, key, empty)
    assert check_mail.main(["--to", "an@x.vn"]) == 1
    assert name in capsys.readouterr().out and smtp.sent == []


@pytest.mark.parametrize("error, hint", [(smtplib.SMTPAuthenticationError(535, b"bad"), "mật khẩu ứng dụng"),
                                         (OSError("mất mạng"), "OSError")])
def test_failure_explains_without_leaking_password(smtp, capsys, error, hint):
    smtp.error = error
    assert check_mail.main(["--to", "an@x.vn"]) == 1
    out = capsys.readouterr().out
    assert hint in out and SECRET not in out and smtp.sent == []
