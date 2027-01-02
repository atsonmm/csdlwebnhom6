"""Vé đã tặng (migration 0038)"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class TicketGift(Base):
    __tablename__ = "ticket_gifts"
    __table_args__ = (UniqueConstraint("new_ticket_code", name="uq_ticket_gifts_new_code"),)

    ticket_code: Mapped[str] = mapped_column(ForeignKey("tickets.code", ondelete="CASCADE"), primary_key=True)
    new_ticket_code: Mapped[str] = mapped_column(ForeignKey("tickets.code", ondelete="CASCADE"))
    from_contact: Mapped[str] = mapped_column(String(254))  # email người tặng, hoặc số điện thoại đã che
    to_email: Mapped[str] = mapped_column(String(254))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
