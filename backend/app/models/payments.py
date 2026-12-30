"""Sổ tiền chuyển khoản do SePay báo về (migration 0029; kết quả đối soát: 0030)"""
from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class BankTransaction(Base):
    __tablename__ = "bank_transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_bank_transactions_amount"),
        CheckConstraint("status IN ('matched','short','late','duplicate','unknown')", name="ck_bank_transactions_status"),
        CheckConstraint("resolution IN ('refunded','ignored') AND status <> 'matched' AND resolved_at IS NOT NULL "
                        "OR resolution IS NULL AND resolved_at IS NULL", name="ck_bank_transactions_resolution"),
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
    # Admin xử lý khoản không ra vé (services/bank_ledger.py): refunded = đã hoàn tay · ignored = không phải tiền vé
    resolution: Mapped[str | None] = mapped_column(String(10))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    resolution_note: Mapped[str | None] = mapped_column(String(300))
