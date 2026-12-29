"""Trang cá nhân người dùng, trang công khai Ban tổ chức, hồ sơ người dùng cho Quản trị"""
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import current_user, require_role
from app.models.users import User
from app.services import notify, profiles

router = APIRouter(tags=["Trang cá nhân"])
ADMIN = require_role("admin")


class ProfileIn(BaseModel):
    name: Any = ""
    email: Any = ""
    phone: Any = ""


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
def patch_profile(body: ProfileIn, user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    out = profiles.update_profile(db, _login(user), body)
    db.commit()
    return out


@router.post("/auth/password")
def post_password(body: PasswordIn, tasks: BackgroundTasks, user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    out = profiles.change_password(db, _login(user), body)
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
