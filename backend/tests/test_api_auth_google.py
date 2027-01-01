"""POST /api/auth/google — ID token giả ký bằng khoá RSA của test, không gọi tới Google"""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import func, select

from app.config.settings import settings
from app.models.users import User
from app.services import google_auth

URL = "/api/auth/google"
CLIENT_ID = "thu.apps.googleusercontent.com"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PASSWORD = "matkhau1"


@pytest.fixture(autouse=True)
def google(monkeypatch, auth_db):
    monkeypatch.setattr(settings, "google_client_id", CLIENT_ID)
    monkeypatch.setattr(google_auth._keys, "get_signing_key_from_jwt", lambda token: SimpleNamespace(key=KEY.public_key()))


def token(key=KEY, **over) -> str:
    now = datetime.now(timezone.utc)
    claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "g-1", "email": "An@x.vn", "email_verified": True,
              "name": "An Nguyễn", "iat": now, "exp": now + timedelta(hours=1)} | over
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm="RS256")


def post(c, credential, password=""):
    return c.post(URL, json={"credential": credential, "password": password})


def register(c, email="an@x.vn"):
    assert c.post("/api/auth/register", json={"name": "An", "identifier": email, "password": PASSWORD}).status_code == 201
    c.cookies.clear()


def test_first_time_creates_account_then_same_account(c, auth_db):
    r = post(c, token())
    assert r.status_code == 200, r.text
    user = r.json()["user"]
    assert (user["email"], user["name"], user["role"]) == ("an@x.vn", "An Nguyễn", "customer")
    assert c.get("/api/auth/me").json()["user"]["id"] == user["id"]
    c.cookies.clear()
    again = post(c, token(email="doi-email@x.vn"))  # đổi email Google: nhận ra theo sub, không tạo tài khoản mới
    assert again.json()["user"]["id"] == user["id"]
    assert auth_db.scalar(select(func.count()).select_from(User).where(User.google_sub == "g-1")) == 1


@pytest.mark.parametrize("bad", [
    {"key": OTHER_KEY}, {"aud": "ung-dung-khac"}, {"iss": "https://ke-xau.vn"}, {"email_verified": False}, {"email_verified": None},
    {"email": None}, {"sub": None}, {"exp": datetime(2020, 1, 1, tzinfo=timezone.utc)}])
def test_bad_token_401_and_no_account(c, auth_db, bad):
    r = post(c, token(**bad))
    assert r.status_code == 401 and r.json() == {"error": google_auth.BAD_TOKEN}
    assert auth_db.scalar(select(User.id).where(User.email == "an@x.vn")) is None


def test_unsigned_and_garbage_tokens_401(c):
    now = datetime.now(timezone.utc)
    unsigned = jwt.encode({"iss": ISS, "aud": CLIENT_ID, "sub": "g-1", "email": "an@x.vn", "email_verified": True, "iat": now,
                           "exp": now + timedelta(hours=1)}, None, algorithm="none")
    for bad in (unsigned, "abc", "", None, 5):
        assert post(c, bad).status_code == 401


ISS = google_auth.ISSUERS[0]


def test_existing_password_account_needs_password_to_link(c, auth_db):
    register(c)
    r = post(c, token())
    assert r.status_code == 409 and c.get("/api/auth/me").json()["user"] is None
    assert post(c, token(), "saimatkhau").status_code == 401
    assert auth_db.scalar(select(User.google_sub).where(User.email == "an@x.vn")) is None
    assert post(c, token(), PASSWORD).status_code == 200
    c.cookies.clear()
    assert post(c, token()).status_code == 200  # đã liên kết: lần sau không hỏi mật khẩu
    c.cookies.clear()
    assert c.post("/api/auth/login", json={"identifier": "an@x.vn", "password": PASSWORD}).status_code == 200  # mật khẩu cũ vẫn dùng được
    assert post(c, token(sub="g-2")).status_code == 403


def test_google_account_has_no_password_until_reset(c, monkeypatch):
    """Tạo bằng Google: trang cá nhân ẩn phần đổi mật khẩu (hasPassword = false); muốn có mật khẩu thì dùng Quên mật khẩu"""
    post(c, token())
    assert c.get("/api/auth/me").json()["user"]["emailVerified"] is True  # Google đã xác minh email
    assert c.get("/api/auth/profile").json()["user"]["hasPassword"] is False
    for guess in ("", PASSWORD):  # chưa có mật khẩu: không đoán được, cũng không đổi được
        assert c.post("/api/auth/login", json={"identifier": "an@x.vn", "password": guess}).status_code in (400, 401)
        assert c.post("/api/auth/password", json={"current": guess, "password": "matkhau2"}).status_code == 400
    monkeypatch.setattr(settings, "env", "dev")
    url = c.post("/api/auth/forgot", json={"identifier": "an@x.vn"}).json()["devResetUrl"]
    assert c.post("/api/auth/reset", json={"token": url.split("reset=")[1], "password": PASSWORD}).status_code == 200
    assert c.get("/api/auth/profile").json()["user"]["hasPassword"] is True


def test_locked_account_403(c, auth_db):
    post(c, token())
    c.cookies.clear()
    auth_db.scalar(select(User).where(User.google_sub == "g-1")).locked_at = datetime.now(timezone.utc)
    auth_db.commit()
    assert post(c, token()).status_code == 403


def test_google_unreachable_503(c, monkeypatch):
    def down(_token):
        raise jwt.PyJWKClientConnectionError("mất mạng")

    monkeypatch.setattr(google_auth._keys, "get_signing_key_from_jwt", down)
    assert post(c, token()).status_code == 503


def test_config_and_disabled(c, monkeypatch):
    assert c.get("/api/auth/config").json() == {"googleClientId": CLIENT_ID}
    monkeypatch.setattr(settings, "google_client_id", "")
    assert c.get("/api/auth/config").json() == {"googleClientId": None}
    assert post(c, token()).status_code == 404
