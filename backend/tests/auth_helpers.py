"""Đăng ký trong test: đi đủ hai bước (xin mã → nhập mã) qua API thật"""
from unittest.mock import patch

from app.config.settings import settings
from app.models.users import User
from app.services import signup_codes
from app.utils.security import hash_password

REGISTER = "/api/auth/register"
CODE = "246810"


def sign_up(client, identifier="an@x.vn", name="An", password="ve-thu-01", **extra):
    """→ response của bước tạo tài khoản. Bước xin mã luôn chạy ở chế độ dev nếu test chưa bật SMTP"""
    body = {"name": name, "identifier": identifier, "password": password, **extra}
    with patch.object(signup_codes, "new_code", return_value=CODE):
        env = settings.env
        if not signup_codes.mailer.configured():
            settings.env = "dev"
        try:
            r = client.post(REGISTER, json=body)
        finally:
            settings.env = env
    assert r.status_code == 202, r.text
    return client.post(REGISTER, json=body | {"code": CODE})


def add_phone_user(db, phone="0912345678", name="Bình", password="ve-thu-02") -> User:
    """Tài khoản cũ chỉ có số điện thoại (đăng ký mới không còn nhận số điện thoại)"""
    u = User(name=name, phone=phone, password_hash=hash_password(password))
    db.add(u)
    db.commit()
    return u
