"""Khách gửi câu hỏi cho Ban tổ chức của một sự kiện"""
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import require_user
from app.models.users import User
from app.services import contact

router = APIRouter(tags=["Liên hệ Ban tổ chức"])


class QuestionIn(BaseModel):
    message: Any = ""


@router.post("/events/{slug}/contact")
def ask_organizer(slug: str, body: QuestionIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Gửi câu hỏi tới email Ban tổ chức (10–1000 ký tự, tối đa 5 câu mỗi giờ); Ban tổ chức trả lời thẳng vào email người hỏi"""
    contact.ask_organizer(db, user, slug, body.message)
    return {"ok": True}
