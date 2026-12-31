"""Mã xác nhận email khi đăng ký tài khoản (migration 0035)"""
from datetime import datetime

from sqlalchemy import DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class SignupCode(Base):
    """Mỗi email có tối đa MỘT mã đang chờ: xin mã mới thì mã cũ hỏng, dùng xong thì xoá. Chưa có tài khoản nên không gắn users"""

    __tablename__ = "signup_codes"

    email: Mapped[str] = mapped_column(String(254), primary_key=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
