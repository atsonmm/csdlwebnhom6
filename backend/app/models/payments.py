"""Sổ tiền chuyển khoản do SePay báo về (migration 0028)"""
from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class BankTransaction(Base):
    __tablename__ = "bank_transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_bank_transactions_amount"),
        CheckConstraint("status IN ('matched','short','late','duplicate','unknown')", name="ck_bank_transactions_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    provider_id: Mapped[int] = mapped_column(BigInteger, unique=True)  # id giao dịch của SePay: chặn xử lý trùng
    order_id: Mapped[str | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    content: Mapped[str] = mapped_column(String(500))
    reference: Mapped[str | None] = mapped_column(String(100))
    # matched: đã sinh vé · short: thiếu tiền · late: đơn hết hạn · duplicate: đơn đã trả trước đó · unknown: không có mã đơn
    status: Mapped[str] = mapped_column(String(10))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
