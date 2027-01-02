"""Chi trả cho Ban tổ chức: yêu cầu rút tiền về ngân hàng (Admin duyệt đã chuyển / từ chối)"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class Withdrawal(Base):
    __tablename__ = "withdrawals"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_withdrawals_amount"),
        CheckConstraint("status IN ('pending','paid','rejected')", name="ck_withdrawals_status"),
        # chờ xử lý ⇔ chưa có thời điểm xử lý
        CheckConstraint("(status = 'pending') = (processed_at IS NULL)", name="ck_withdrawals_processed"),
        # từ chối thì phải có lý do
        CheckConstraint("status <> 'rejected' OR note IS NOT NULL", name="ck_withdrawals_reject_note"),
        Index("ix_withdrawals_organizer_created", "organizer_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organizer_id: Mapped[int] = mapped_column(ForeignKey("organizers.user_id", ondelete="CASCADE"))
    amount: Mapped[int] = mapped_column(Integer)
    bank_name: Mapped[str] = mapped_column(Text)
    account_no: Mapped[str] = mapped_column(String(20))
    account_name: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending")
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    processed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class ResaleEarning(Base):
    """Sổ tiền bán lại (migration 0024) — MỘT dòng cho mỗi đơn mua lại đã thanh toán: tiền người bán sẽ nhận (escrow).
    Sàn giữ tiền tới khi sự kiện kết thúc; đơn mua lại bị hoàn / sự kiện bị huỷ thì dòng này không còn tính
    (trạng thái giữ / rút được suy ra lúc đọc từ đơn + sự kiện, xem sql/queries/resale_balance.sql)."""
    __tablename__ = "resale_earnings"
    __table_args__ = (
        CheckConstraint("qty > 0 AND gross > 0 AND fee >= 0", name="ck_resale_earnings_amounts"),
        CheckConstraint("net = gross - fee", name="ck_resale_earnings_net"),
        Index("ix_resale_earnings_seller_created", "seller_id", "created_at"),
        Index("ix_resale_earnings_event", "event_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    listing_id: Mapped[str] = mapped_column(ForeignKey("resale_listings.id", ondelete="CASCADE"))
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), unique=True)  # đơn mua lại
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    qty: Mapped[int] = mapped_column(Integer)
    gross: Mapped[int] = mapped_column(Integer)  # giá tin × số vé
    fee: Mapped[int] = mapped_column(Integer)  # phí sàn (fee_pct chụp lúc đăng bán)
    net: Mapped[int] = mapped_column(Integer)  # người bán nhận = gross − fee
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SellerPayoutAccount(Base):
    """Tài khoản nhận tiền bán lại vé (migration 0042): lưu một lần, mọi yêu cầu rút chụp lại từ đây, như organizers.bank_*"""
    __tablename__ = "seller_payout_accounts"
    __table_args__ = (CheckConstraint("bank_account_number ~ '^[0-9]{6,20}$'", name="ck_seller_payout_accounts_number"),)

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    bank_name: Mapped[str] = mapped_column(Text)
    bank_account_number: Mapped[str] = mapped_column(Text)
    bank_account_holder: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class ResaleWithdrawal(Base):
    """Yêu cầu rút tiền bán lại của người bán (khách thường, không phải BTC); Admin duyệt đã chuyển / từ chối"""
    __tablename__ = "resale_withdrawals"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_resale_withdrawals_amount"),
        CheckConstraint("status IN ('pending','paid','rejected')", name="ck_resale_withdrawals_status"),
        CheckConstraint("(status = 'pending') = (processed_at IS NULL)", name="ck_resale_withdrawals_processed"),
        CheckConstraint("status <> 'rejected' OR note IS NOT NULL", name="ck_resale_withdrawals_reject_note"),
        Index("ix_resale_withdrawals_user_created", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    amount: Mapped[int] = mapped_column(Integer)
    bank_name: Mapped[str] = mapped_column(Text)
    account_no: Mapped[str] = mapped_column(String(20))
    account_name: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending")
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    processed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
