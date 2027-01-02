"""Xác minh email bằng mã 6 số; đổi email thì phải xác minh lại; Google và liên kết đặt lại mật khẩu tính là đã xác minh"""
from datetime import timedelta

import pytest
from sqlalchemy import select, update

from app.config.settings import settings
from app.main import app
from app.middlewares.ratelimit import LoginLimiter, get_login_limiter
from app.models.money_codes import MoneyCode
from app.models.users import User
from app.services import money_codes
from tests.booking_helpers import PASSWORD
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)
from tests.test_mailer import smtp as fake_smtp  # noqa: F401

URL = "/api/auth/verify-email"


@pytest.fixture(autouse=True)
def dev(monkeypatch):
    monkeypatch.setattr(settings, "env", "dev")  # chưa có SMTP: mã trả kèm trong devCode
    fresh = LoginLimiter()  # test khác có thể đã nhập sai mật khẩu của cùng khách này tới mức bị khoá
    monkeypatch.setitem(app.dependency_overrides, get_login_limiter, lambda: fresh)


def ask(c):
    return c.post(URL, json={})


def verified(c) -> bool:
    return c.get("/api/auth/me").json()["user"]["emailVerified"]


def again(api_db):
    """Qua 30 giây chờ giữa hai lần lấy mã"""
    api_db.execute(update(MoneyCode).values(created_at=MoneyCode.created_at - timedelta(minutes=1)))
    api_db.commit()


def test_code_verifies_the_email_once(c, logged_customer):
    assert verified(c) is False
    r = ask(c)
    assert r.status_code == 202, r.text
    code = r.json()["codeSent"]["devCode"]
    assert ask(c).status_code == 429  # lấy mã liên tiếp
    wrong = "000000" if code != "000000" else "111111"
    assert "còn 4 lần thử" in c.post(URL, json={"code": wrong}).json()["error"] and verified(c) is False
    assert c.post(URL, json={"code": code}).json()["user"]["emailVerified"] is True
    assert verified(c) is True and ask(c).status_code == 409


def test_wrong_codes_run_out(c, logged_customer):
    code = ask(c).json()["codeSent"]["devCode"]
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        assert c.post(URL, json={"code": wrong}).status_code == 400
    assert c.post(URL, json={"code": code}).status_code == 400 and verified(c) is False


def test_new_email_must_be_verified_again_and_old_code_dies(c, logged_customer, api_db):
    def save(email):
        r = c.patch("/api/auth/profile", json={"name": "Khách Hàng", "email": email, "phone": "", "currentPassword": PASSWORD})
        assert r.status_code == 200, r.text
    save("khach@x.vn")
    c.post(URL, json={"code": ask(c).json()["codeSent"]["devCode"]})
    assert verified(c) is True
    save("khach@x.vn")
    assert verified(c) is True  # lưu hồ sơ mà không đổi email
    try:
        save("khach-moi@x.vn")
        assert verified(c) is False
        again(api_db)
        old = ask(c).json()["codeSent"]["devCode"]
        save("khach-khac@x.vn")
        assert c.post(URL, json={"code": old}).status_code == 400 and verified(c) is False
    finally:
        save("khach@x.vn")


def test_code_is_tied_to_the_address(c, logged_customer, api_db):
    """Email bị đổi đúng lúc đang nhập mã: mã của địa chỉ cũ không xác minh được địa chỉ mới"""
    code = ask(c).json()["codeSent"]["devCode"]
    uid = api_db.scalar(select(User.id).where(User.email == "khach@x.vn"))
    api_db.execute(update(User).where(User.id == uid).values(email="doi-ngang@x.vn"))
    api_db.commit()
    try:
        assert c.post(URL, json={"code": code}).status_code == 400 and verified(c) is False
    finally:
        api_db.execute(update(User).where(User.id == uid).values(email="khach@x.vn"))
        api_db.commit()


def test_reset_link_counts_as_verified_but_never_for_a_changed_address(c, logged_customer, api_db):
    def link():
        return c.post("/api/auth/forgot", json={"identifier": "khach@x.vn"}).json()["devResetUrl"].split("reset=")[1]
    token = link()
    change = {"name": "Khách Hàng", "email": "nan-nhan@x.vn", "phone": "", "currentPassword": PASSWORD}
    assert c.patch("/api/auth/profile", json=change).status_code == 200
    try:
        assert c.post("/api/auth/reset", json={"token": token, "password": PASSWORD}).status_code == 400
        assert verified(c) is False
    finally:
        assert c.patch("/api/auth/profile", json=change | {"email": "khach@x.vn"}).status_code == 200
    r = c.post("/api/auth/reset", json={"token": link(), "password": PASSWORD})
    assert r.status_code == 200 and r.json()["user"]["emailVerified"] is True


def test_email_contains_the_code_and_nothing_about_the_account(c, logged_customer, fake_smtp, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "cookie_secure", False)
    monkeypatch.setattr(money_codes, "new_code", lambda: "246810")
    r = ask(c)
    assert r.status_code == 202 and "devCode" not in r.json()["codeSent"]
    msg, = fake_smtp.sent
    text = msg.get_body(("plain",)).get_content()
    assert msg["To"] == "khach@x.vn" and "246810" in text and logged_name(c) not in text
    assert c.post(URL, json={"code": "246 810"}).status_code == 200


def logged_name(c) -> str:
    return c.get("/api/auth/me").json()["user"]["name"]


def test_needs_login(c):
    assert ask(c).status_code == 401


def test_old_phone_only_account_has_no_email_to_verify(c, logged_customer, api_db):
    """Nay chỉ đăng ký được bằng email, nhưng tài khoản cũ có thể chỉ có số điện thoại"""
    api_db.execute(update(User).where(User.email == "khach@x.vn").values(email=None, phone="0911222333", email_verified_at=None))
    api_db.commit()
    assert ask(c).status_code == 409


def test_no_mail_server_in_production(c, logged_customer, monkeypatch):
    monkeypatch.setattr(settings, "cookie_secure", False)
    monkeypatch.setattr(settings, "env", "prod")
    assert ask(c).status_code == 503
