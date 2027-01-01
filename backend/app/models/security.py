"""Bộ đếm hạn mức dùng chung và sổ ảnh đã tải lên (migration 0037)"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class RateCounter(Base):
    """Xem middlewares/ratelimit.py"""

    __tablename__ = "rate_counters"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    hits: Mapped[int] = mapped_column(Integer)
    until: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class UploadedFile(Base):
    """Xem services/uploads.py"""

    __tablename__ = "uploaded_files"
    __table_args__ = (CheckConstraint("bytes > 0", name="ck_uploaded_files_bytes"),)

    name: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
