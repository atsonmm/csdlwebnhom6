"""Nhật ký thao tác của Admin (bảng admin_audit_log, migration 0025)"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base

ACTIONS = ("event_approve", "event_reject", "event_cancel", "withdraw_paid", "withdraw_reject",
           "resale_withdraw_paid", "resale_withdraw_reject", "user_lock", "user_unlock", "listing_remove",
           "money_refund", "money_ignore",
           "organizer_approve", "organizer_reject",
           "report_resolve", "totp_enable", "totp_disable", "order_refund", "order_refund_reject")


class AdminAudit(Base):
    __tablename__ = "admin_audit_log"
    __table_args__ = (
        CheckConstraint("action IN ('" + "','".join(ACTIONS) + "')", name="ck_admin_audit_action"),
        Index("ix_admin_audit_created", "created_at"),
        Index("ix_admin_audit_action_created", "action", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    admin_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(30))
    target_type: Mapped[str] = mapped_column(String(20))
    target_id: Mapped[str] = mapped_column(String(40))
    summary: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
