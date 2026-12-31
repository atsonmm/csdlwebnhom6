"""Khách gửi câu hỏi tới email liên hệ Ban tổ chức điền cho sự kiện (Event.contact_email). Địa chỉ đó không bao giờ trả về cho khách"""
import logging
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import contact_quota
from app.models.catalog import Event
from app.models.users import User
from app.services import mailer, notify
from app.services.catalog import public_events_query
from app.utils.validators import as_str

log = logging.getLogger("ticketnow.mail")
MIN, MAX = 10, 1000
SEND_FAILED = "Chưa gửi được câu hỏi. Vui lòng thử lại sau ít phút."


def ask_organizer(db: Session, user: User, slug: str, raw: Any) -> None:
    message = as_str(raw).strip()
    if not MIN <= len(message) <= MAX:
        raise HTTPException(400, f"Câu hỏi cần từ {MIN} đến {MAX} ký tự")
    if not user.email:
        raise HTTPException(400, "Hãy thêm email ở Trang cá nhân để Ban tổ chức trả lời bạn")
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        raise HTTPException(404, "Không tìm thấy sự kiện")
    if not ev.contact_email:
        raise HTTPException(409, "Sự kiện này không nhận câu hỏi qua TicketNow")
    if not mailer.configured():
        log.error("[LIÊN HỆ BTC] Chưa cấu hình SMTP_HOST: không gửi được email")
        raise HTTPException(503, SEND_FAILED)
    contact_quota.hit(f"user:{user.id}")
    messages = notify.organizer_question(ev.contact_email, user, ev, message)
    db.commit()  # chỉ đọc: trả kết nối CSDL về pool trước khi gửi email (có thể lâu)
    if not mailer.send_all(messages):
        raise HTTPException(503, SEND_FAILED)
