"""Xác thực 2 lớp của tài khoản Quản trị (services/totp.py)"""
from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import COOKIE, require_role, sha256_hex
from app.middlewares.ratelimit import LoginLimiter, get_login_limiter
from app.models.users import User
from app.services import totp

router = APIRouter(prefix="/admin/totp", tags=["Xác thực 2 lớp"])
ADMIN = require_role("admin")


class TotpIn(BaseModel):
    password: Any = ""  # mật khẩu hiện tại: bắt buộc khi tạo khoá và khi tắt
    code: Any = ""  # mã 6 số trong ứng dụng Authenticator: bắt buộc khi bật và khi tắt


@router.get("")
def status(admin: User = Depends(ADMIN)) -> dict:
    return {"enabled": admin.totp_enabled_at is not None}


@router.post("/setup")
def setup(body: TotpIn, admin: User = Depends(ADMIN), db: Session = Depends(get_db), limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    """Sinh khoá mới → {secret, uri}; uri hiện thành mã QR. Chưa có hiệu lực cho tới khi gọi /enable"""
    out = totp.setup(db, admin, body.password, limiter)
    db.commit()
    return out


@router.post("/enable")
def enable(body: TotpIn, request: Request, admin: User = Depends(ADMIN), db: Session = Depends(get_db),
           limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    totp.enable(db, admin, body.code, limiter, sha256_hex(request.cookies[COOKIE]))
    db.commit()
    return {"enabled": True}


@router.post("/disable")
def disable(body: TotpIn, admin: User = Depends(ADMIN), db: Session = Depends(get_db), limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    totp.disable(db, admin, body.password, body.code, limiter)
    db.commit()
    return {"enabled": False}
