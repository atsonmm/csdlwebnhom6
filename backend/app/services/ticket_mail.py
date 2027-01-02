"""Gửi lại vé của một đơn qua email. Chỉ gửi tới email trên đơn hoặc email tài khoản: ai có mã vé là vào cổng được"""
import logging
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import ticket_mail_quota
from app.models.sales import Order
from app.models.users import User
from app.services import booking, mailer, notify, refunds

log = logging.getLogger("ticketnow.mail")
SEND_FAILED = "Chưa gửi được email. Vui lòng thử lại sau ít phút."


def _over(order: dict) -> bool:
    """Suất đã diễn xong (giống isOver ở giao diện)"""
    def minutes(hhmm: str | None) -> int:
        h, m = (hhmm or order["startTime"]).split(":")
        return int(h) * 60 + int(m)

    length = (minutes(order["endTime"]) - minutes(order["startTime"])) % 1440
    return datetime.fromisoformat(order["start"]) + timedelta(minutes=length) <= datetime.now(timezone.utc)


def resend(db: Session, user: User, order_id: str, to: str) -> str:
    """Gửi lại các vé còn dùng được → địa chỉ đã gửi. to: "order" (email trên đơn) | "account" (email tài khoản)"""
    row = db.get(Order, order_id)
    if row is None or row.user_id != user.id or row.status in booking.HOLD_STATUSES:
        raise HTTPException(404, "Không tìm thấy đơn hàng")
    order = booking.orders_json(db, [row])[0]
    tickets = [t for t in order["tickets"] if booking.usable(t) and not t["checkedInAt"]]
    if (order["refundRequest"] or {}).get("status") == "pending":
        raise HTTPException(409, refunds.WAITING)
    if order["status"] != "paid" or not tickets or _over(order):
        raise HTTPException(409, "Đơn này không còn vé nào dùng được để gửi")
    email = user.email if to == "account" else order["buyer"]["email"]
    if not email:
        raise HTTPException(400, "Chưa có địa chỉ email để gửi vé")
    if not mailer.configured():
        log.error("[GỬI LẠI VÉ] Chưa cấu hình SMTP_HOST: không gửi được email")
        raise HTTPException(503, SEND_FAILED)
    ticket_mail_quota.hit(f"user:{user.id}")
    messages = notify.ticket_mail(order, email, tickets, "TicketNow gửi lại vé theo yêu cầu của bạn.")
    db.commit()  # chỉ đọc: trả kết nối CSDL về pool trước khi gửi email (có thể lâu)
    if not mailer.send_all(messages):
        raise HTTPException(503, SEND_FAILED)
    return email
