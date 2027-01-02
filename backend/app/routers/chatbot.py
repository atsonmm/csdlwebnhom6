"""API chatbot — hỏi đáp về đơn / vé / sự kiện. Quyền theo phiên đăng nhập: khách vãng lai chỉ hỏi được thông tin công khai."""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import current_user
from app.middlewares.ratelimit import chatbot_quota
from app.models.users import User
from app.services import chatbot

router = APIRouter(prefix="/chatbot", tags=["Chatbot"])


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=5000)  # chỉ chặn rác quá lớn; service tự cắt còn 500 ký tự mỗi lượt


class ChatIn(BaseModel):
    message: str = Field(default="", max_length=chatbot.MAX_LEN)
    history: list[Turn] = Field(default_factory=list, max_length=chatbot.MAX_HISTORY)


@router.post("", dependencies=[Depends(chatbot_quota)])
def chat(body: ChatIn, user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """{reply, mode: "ai" | "offline", tools: [công cụ đã gọi], events: [{slug, title, city, start, minPrice}] tối đa 3 thẻ}"""
    return chatbot.answer(db, user, body.message, [t.model_dump() for t in body.history])
