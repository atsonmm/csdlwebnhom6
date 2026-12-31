"""Khách báo cáo sự kiện vi phạm (migration 0036)"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base

REASONS = ("scam", "wrong_info", "inappropriate", "copyright", "other")


class EventReport(Base):
    __tablename__ = "event_reports"
    __table_args__ = (
        UniqueConstraint("event_id", "user_id", name="uq_event_reports_event_user"),
        CheckConstraint("reason IN ('" + "','".join(REASONS) + "')", name="ck_event_reports_reason"),
        Index("ix_event_reports_open", "event_id", postgresql_where=text("resolved_at IS NULL")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    reason: Mapped[str] = mapped_column(String(20))
    detail: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
