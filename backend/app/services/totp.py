"""Xác thực 2 lớp cho Quản trị bằng ứng dụng Authenticator (TOTP, RFC 6238: SHA-1, 6 số, 30 giây).

Khoá TOTP phải đọc lại được để tính mã nên lưu nguyên dạng, không băm như mật khẩu.
Mất điện thoại: người giữ máy chủ chạy `python -m app.reset_totp <email>`."""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote, urlencode

from fastapi import HTTPException
from sqlalchemy import delete, or_, update
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import LoginLimiter
from app.models.users import User, UserSession
from app.services import admin_tools
from app.utils.security import NO_PASSWORD, verify_password
from app.utils.validators import as_str, raw_str

STEP = 30
BAD_OTP = "Mã xác thực không đúng hoặc đã hết hạn"
WRONG_PASSWORD = "Mật khẩu không đúng"
NEED_PASSWORD = "Tài khoản chưa có mật khẩu. Hãy dùng “Quên mật khẩu” để đặt mật khẩu trước"


def code_at(secret: str, step: int) -> str:
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    at = digest[-1] & 15
    return f"{(struct.unpack('>I', digest[at:at + 4])[0] & 0x7FFFFFFF) % 10**6:06d}"


def clean_otp(v: Any) -> str:
    return "".join(as_str(v).split())


def use_code(db: Session, user: User, otp: str) -> bool:
    """Đúng mã (cho lệch một nhịp 30 giây) và mã chưa dùng. UPDATE có điều kiện: hai yêu cầu song song cùng mã chỉ một yêu cầu qua"""
    now = int(time.time()) // STEP
    if not (user.totp_secret and len(otp) == 6 and otp.isascii() and otp.isdigit()):
        return False
    for step in (now, now - 1, now + 1):
        if hmac.compare_digest(code_at(user.totp_secret, step), otp):
            return db.execute(update(User).where(User.id == user.id, or_(User.totp_last_step.is_(None), User.totp_last_step < step))
                              .values(totp_last_step=step).execution_options(synchronize_session=False)).rowcount == 1
    return False


def _check_password(user: User, password: Any, limiter: LoginLimiter) -> None:
    if user.password_hash == NO_PASSWORD:
        raise HTTPException(400, NEED_PASSWORD)
    key = f"totp|{user.id}"
    limiter.check(key)
    if not verify_password(raw_str(password), user.password_hash):
        limiter.fail(key)
        raise HTTPException(400, WRONG_PASSWORD)


def _check_code(db: Session, user: User, code: Any, limiter: LoginLimiter) -> None:
    key = f"totp|{user.id}"
    limiter.check(key)
    if not use_code(db, user, clean_otp(code)):
        limiter.fail(key)
        raise HTTPException(400, BAD_OTP)
    limiter.clear(key)


def setup(db: Session, user: User, password: Any, limiter: LoginLimiter) -> dict:
    """Sinh khoá mới, chưa có hiệu lực cho tới khi nhập đúng một mã (enable)"""
    if user.totp_enabled_at is not None:
        raise HTTPException(409, "Xác thực 2 lớp đang bật")
    _check_password(user, password, limiter)
    secret = base64.b32encode(secrets.token_bytes(20)).decode()
    user.totp_secret, user.totp_last_step = secret, None
    db.flush()
    label = quote(f"TicketNow:{user.email or user.phone}")
    return {"secret": secret, "uri": f"otpauth://totp/{label}?{urlencode({'secret': secret, 'issuer': 'TicketNow'})}"}


def enable(db: Session, user: User, code: Any, limiter: LoginLimiter, keep_session: str) -> None:
    """Bật và đăng xuất các thiết bị khác (chúng đăng nhập khi chưa có lớp thứ hai)"""
    if user.totp_enabled_at is not None:
        raise HTTPException(409, "Xác thực 2 lớp đang bật")
    if not user.totp_secret:
        raise HTTPException(409, "Hãy tạo mã QR trước")
    _check_code(db, user, code, limiter)
    user.totp_enabled_at = datetime.now(timezone.utc)
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.token_hash != keep_session))
    admin_tools.log(db, user, "totp_enable", "user", user.id, "Bật xác thực 2 lớp")


def disable(db: Session, user: User, password: Any, code: Any, limiter: LoginLimiter) -> None:
    if user.totp_enabled_at is None:
        raise HTTPException(409, "Xác thực 2 lớp chưa bật")
    _check_password(user, password, limiter)
    _check_code(db, user, code, limiter)
    user.totp_secret = user.totp_enabled_at = None
    admin_tools.log(db, user, "totp_disable", "user", user.id, "Tắt xác thực 2 lớp")
