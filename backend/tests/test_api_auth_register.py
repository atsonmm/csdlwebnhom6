"""POST /api/auth/register, GET /api/auth/me, POST /api/auth/logout"""
import pytest
from sqlalchemy import select

from app.middlewares.auth import COOKIE, sha256_hex
from app.models.users import User, UserSession
from app.utils.security import verify_password
from tests.auth_helpers import sign_up

REG = "/api/auth/register"
OK = {"name": " Nguyễn An ", "identifier": " An@X.VN ", "password": "Ve-thu-01"}


def test_register_email_creates_user_and_logs_in(c):
    r = sign_up(c, " An@X.VN ", " Nguyễn An ")
    assert r.status_code == 201
    user = r.json()["user"]
    assert user | {"id": 0} == {"id": 0, "name": "Nguyễn An", "email": "an@x.vn", "phone": None, "role": "customer", "avatarUrl": None, "emailVerified": True}
    assert c.get("/api/auth/me").json()["user"]["email"] == "an@x.vn"


def test_register_duplicate_email_case_insensitive_409(c):
    sign_up(c)
    r = c.post(REG, json=OK | {"identifier": "AN@x.vn"})
    assert r.status_code == 409 and r.json() == {"error": "Email này đã được đăng ký"}


@pytest.mark.parametrize("patch,msg", [
    ({"name": "A"}, "Vui lòng nhập họ và tên (2–80 ký tự)"),
    ({"name": "x" * 81}, "Vui lòng nhập họ và tên (2–80 ký tự)"),
    ({"name": 123}, "Vui lòng nhập họ và tên (2–80 ký tự)"),
    ({"identifier": "abc"}, "Email không hợp lệ"),
    ({"identifier": None}, "Email không hợp lệ"),
    ({"password": "123"}, "Mật khẩu tối thiểu 8 ký tự"),
    ({"password": "ve-thu-01"}, "Mật khẩu cần có ít nhất 1 chữ in hoa"),
    ({"password": 12345678}, "Mật khẩu tối thiểu 8 ký tự"),
])
def test_register_validation_messages(c, patch, msg):
    r = c.post(REG, json=OK | patch)
    assert r.status_code == 400 and r.json() == {"error": msg}


def test_register_empty_body_object(c):
    r = c.post(REG, json={})
    assert r.status_code == 400 and r.json() == {"error": "Vui lòng nhập họ và tên (2–80 ký tự)"}


def test_password_stored_as_scrypt(c, auth_db):
    sign_up(c)
    h = auth_db.scalar(select(User.password_hash).where(User.email == "an@x.vn"))
    assert h.startswith("scrypt$") and verify_password("Ve-thu-01", h)


def test_me_anonymous_is_null(c):
    r = c.get("/api/auth/me")
    assert r.status_code == 200 and r.json() == {"user": None}


def test_logout_clears_cookie_and_session(c, auth_db):
    sign_up(c)
    token = c.cookies.get(COOKIE)
    r = c.post("/api/auth/logout", json={})
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert c.get("/api/auth/me").json() == {"user": None}
    assert auth_db.scalar(select(UserSession).where(UserSession.token_hash == sha256_hex(token))) is None


def test_logout_when_anonymous_is_ok(c):
    assert c.post("/api/auth/logout", json={}).json() == {"ok": True}


def test_malformed_json_400(c):
    r = c.post(REG, content="{", headers={"content-type": "application/json"})
    assert r.status_code == 400 and r.json() == {"error": "Dữ liệu gửi lên không hợp lệ"}


def test_non_object_json_400(c):
    r = c.post(REG, json=["a"])
    assert r.status_code == 400 and r.json() == {"error": "Dữ liệu gửi lên không hợp lệ"}
