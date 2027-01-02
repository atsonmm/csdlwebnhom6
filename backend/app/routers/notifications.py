"""Trung tâm thông báo của tài khoản đang đăng nhập (migration 0040)"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import require_user
from app.models.users import User
from app.services import inbox

router = APIRouter(prefix="/notifications", tags=["Thông báo"])
MAX_ID = 2_147_483_647


class ReadIn(BaseModel):
    id: int | None = Field(None, ge=1, le=MAX_ID)  # một thông báo
    upTo: int | None = Field(None, ge=1, le=MAX_ID)  # mọi thông báo có id tới số này


@router.get("")
def overview(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """20 thông báo mới nhất {items, unread}; unread đếm mọi thông báo chưa đọc"""
    return inbox.overview(db, user)


@router.post("/read")
def read(body: ReadIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Đánh dấu đã đọc: {id} một thông báo, {upTo} mọi thông báo tới id đó → {unread}"""
    if body.id is None and body.upTo is None:
        raise HTTPException(400, "Thiếu thông báo cần đánh dấu")
    result = inbox.mark_read(db, user, body.id, body.upTo)
    db.commit()
    return result
