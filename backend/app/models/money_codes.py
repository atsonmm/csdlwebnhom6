"""Mã xác nhận gửi qua email cho thao tác tiền (migration 0032) và xác minh email (0041)"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class MoneyCode(Base):
    """Mỗi tài khoản có tối đa MỘT mã đang chờ cho mỗi việc: xin mã mới thì mã cũ hỏng, dùng xong thì xoá"""

    __tablename__ = "money_codes"
    __table_args__ = (CheckConstraint("purpose IN ('withdraw','payout','resale_withdraw','verify_email')", name="ck_money_codes_purpose"),)

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    purpose: Mapped[str] = mapped_column(String(20), primary_key=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    payload_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
