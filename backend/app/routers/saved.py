"""Sự kiện đã lưu, Ban tổ chức đang theo dõi, nhắc mở bán của tài khoản đang đăng nhập (migration 0033)"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import require_user
from app.models.users import User
from app.services import saved

router = APIRouter(prefix="/saved", tags=["Đã lưu"])


def _id(v: str) -> int:
    if not (v.isascii() and v.isdigit() and len(v) <= 9):
        raise HTTPException(404, "Không tìm thấy Ban tổ chức")
    return int(v)


def _done(db: Session, on: bool) -> dict:
    db.commit()
    return {"on": on}


@router.get("")
def overview(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Trang Đã lưu: sự kiện đã lưu, sự kiện đang chờ mở bán, Ban tổ chức đang theo dõi"""
    return saved.overview(db, user)


@router.get("/ids")
def ids(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Chỉ slug / id, để giao diện biết nút nào đang bật"""
    return saved.ids(db, user)


@router.put("/events/{slug}")
def save_event(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    saved.save_event(db, user, slug)
    return _done(db, True)


@router.delete("/events/{slug}")
def unsave_event(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    saved.unsave_event(db, user, slug)
    return _done(db, False)


@router.put("/organizers/{org_id}")
def follow(org_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    saved.follow(db, user, _id(org_id))
    return _done(db, True)


@router.delete("/organizers/{org_id}")
def unfollow(org_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    saved.unfollow(db, user, _id(org_id))
    return _done(db, False)


@router.put("/reminders/{slug}")
def remind(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Gửi một email khi sự kiện mở bán; cần tài khoản có email và sự kiện chưa mở bán"""
    saved.remind(db, user, slug)
    return _done(db, True)


@router.delete("/reminders/{slug}")
def cancel_reminder(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    saved.cancel_reminder(db, user, slug)
    return _done(db, False)
