"""Trang cá nhân người dùng, trang công khai Ban tổ chức, hồ sơ người dùng cho Quản trị"""
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.config.database import get_db
from app.middlewares.auth import COOKIE, current_user, require_role, sha256_hex
from app.middlewares.ratelimit import LoginLimiter, get_login_limiter, upload_quota
from app.models.users import User
from app.services import notify, profiles, uploads

router = APIRouter(tags=["Trang cá nhân"])
ADMIN = require_role("admin")


class ProfileIn(BaseModel):
    name: Any = ""
    email: Any = ""
    phone: Any = ""
    birthDate: Any = None  # "YYYY-MM-DD"; "" = xoá
    gender: Any = None  # male | female | other; "" = xoá
    currentPassword: Any = ""  # bắt buộc khi đổi email


class PasswordIn(BaseModel):
    current: Any = ""
    password: Any = ""


def _login(user: User | None) -> User:
    if user is None:
        raise HTTPException(401, "Vui lòng đăng nhập")
    return user


def _id(v: str) -> int:
    if not v.isdigit():
        raise HTTPException(404, "Không tìm thấy")
    return int(v)


@router.get("/auth/profile")
def get_profile(user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return profiles.my_profile(db, _login(user))


@router.patch("/auth/profile")
def patch_profile(body: ProfileIn, tasks: BackgroundTasks, user: User | None = Depends(current_user), db: Session = Depends(get_db),
                  limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    old = _login(user).email
    out = profiles.update_profile(db, user, body, limiter)
    db.commit()
    if old and old != out["user"]["email"]:
        notify.email_changed(tasks, db, old, out["user"]["email"])
    return out


@router.post("/auth/avatar", status_code=201)
async def post_avatar(request: Request, user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """Đổi ảnh đại diện: multipart, trường `file`, ≤ 2 MB, JPG / PNG / WebP"""
    _login(user)
    await run_in_threadpool(upload_quota.hit, str(user.id))
    form = await request.form(max_files=1, max_fields=2)
    file = form.get("file")
    if file is None or isinstance(file, str):
        raise HTTPException(400, "Thiếu tệp ảnh")
    data = await file.read(uploads.MAX_BYTES + 1)
    return await run_in_threadpool(profiles.change_avatar, db, user, data)


@router.post("/auth/password")
def post_password(body: PasswordIn, request: Request, tasks: BackgroundTasks, user: User | None = Depends(current_user), db: Session = Depends(get_db),
                  limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    """Đổi mật khẩu; phiên trên các thiết bị khác bị đăng xuất"""
    out = profiles.change_password(db, _login(user), body, limiter, sha256_hex(request.cookies[COOKIE]))
    db.commit()
    notify.password_changed(tasks, db, user.email)
    return out


@router.get("/organizers/{org_id}")
def get_organizer(org_id: str, db: Session = Depends(get_db)) -> dict:
    return profiles.organizer_public(db, _id(org_id))


@router.get("/admin/users/{user_id}")
def admin_user(user_id: str, _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    return profiles.admin_user_detail(db, _id(user_id))


@router.get("/admin/events")
def admin_events(group: str = "open", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Sự kiện theo nhóm: open = Đang mở bán (sắp mở + đang bán), closed = Đã đóng đơn (đang diễn, đã diễn, huỷ, bị trả lại)"""
    return profiles.admin_events(db, group)
