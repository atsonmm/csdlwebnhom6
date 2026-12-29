"""Phòng chờ theo từng sự kiện (migration 0028)"""
from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Identity, Index, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class EventQueue(Base):
    """Một người ở một sự kiện: 'waiting' = đang xếp hàng, 'active' = đang chọn vé hoặc giữ vé chờ thanh toán.
    id tăng dần chính là thứ tự xếp hàng (cấp khi đang giữ khoá của sự kiện, xem services/event_queue.py)."""

    __tablename__ = "event_queue"
    __table_args__ = (
        UniqueConstraint("event_id", "user_id", name="uq_event_queue_event_user"),
        CheckConstraint("state IN ('waiting','active')", name="ck_event_queue_state"),
        CheckConstraint("state = 'waiting' OR (pick_until IS NOT NULL AND expires_at IS NOT NULL)", name="ck_event_queue_deadlines"),
        CheckConstraint("ahead_at_join >= 0", name="ck_event_queue_ahead"),
        Index("ix_event_queue_line", "event_id", "state", "id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    state: Mapped[str] = mapped_column(String(7))
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    ahead_at_join: Mapped[int] = mapped_column(Integer, default=0, server_default="0")  # cho thanh tiến độ
    pick_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # hạn chọn vé
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # lúc trả chỗ (giữ vé rồi: = hạn của đơn)
