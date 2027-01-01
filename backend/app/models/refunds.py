"""Yêu cầu hoàn tiền một đơn (migration 0037)"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base

REASONS = ("date_changed", "event_changed", "payment_error", "other")


class RefundRequest(Base):
    __tablename__ = "refund_requests"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_refund_requests_amount"),
        CheckConstraint("reason IN ('" + "','".join(REASONS) + "')", name="ck_refund_requests_reason"),
        CheckConstraint("status IN ('pending','paid','rejected','cancelled')", name="ck_refund_requests_status"),
        CheckConstraint("(status = 'pending') = (processed_at IS NULL)", name="ck_refund_requests_processed"),
        CheckConstraint("status <> 'rejected' OR note IS NOT NULL", name="ck_refund_requests_reject_note"),
        Index("uq_refund_requests_one_pending", "order_id", unique=True, postgresql_where=text("status = 'pending'")),
        Index("ix_refund_requests_order", "order_id", "id"),
        Index("ix_refund_requests_status_created", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    reason: Mapped[str] = mapped_column(String(20))
    detail: Mapped[str | None] = mapped_column(Text)
    amount: Mapped[int] = mapped_column(Integer)  # = orders.total lúc gửi: hoàn cả đơn
    bank_name: Mapped[str] = mapped_column(Text)
    account_no: Mapped[str] = mapped_column(String(20))
    account_name: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending")
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    processed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
