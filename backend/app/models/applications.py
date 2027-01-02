"""Hồ sơ đăng ký Ban tổ chức (migration 0031): khách gửi → Admin duyệt hoặc trả lại"""
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class OrganizerApplication(Base):
    __tablename__ = "organizer_applications"
    __table_args__ = (
        CheckConstraint("kind IN ('individual','company')", name="ck_org_applications_kind"),
        CheckConstraint("(kind = 'company') = (tax_code IS NOT NULL)", name="ck_org_applications_tax_code"),
        CheckConstraint("status IN ('pending','approved','rejected')", name="ck_org_applications_status"),
        CheckConstraint("(status = 'pending') = (decided_at IS NULL)", name="ck_org_applications_decided"),
        CheckConstraint("(status = 'rejected') = (reject_reason IS NOT NULL)", name="ck_org_applications_reason"),
        CheckConstraint("bank_account_number ~ '^[0-9]{6,20}$'", name="ck_org_applications_bank_account"),
        # mỗi tài khoản chỉ có một hồ sơ đang chờ (bấm gửi hai lần cũng không ra hai hồ sơ)
        Index("uq_org_applications_one_pending", "user_id", unique=True, postgresql_where=text("status = 'pending'")),
        Index("ix_org_applications_status_created", "status", "created_at"),
        Index("ix_org_applications_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending")
    kind: Mapped[str] = mapped_column(String(10))
    org_name: Mapped[str] = mapped_column(Text)
    tax_code: Mapped[str | None] = mapped_column(String(14))
    category_id: Mapped[str] = mapped_column(ForeignKey("categories.id"))
    description: Mapped[str] = mapped_column(Text)
    website: Mapped[str | None] = mapped_column(Text)
    logo_url: Mapped[str | None] = mapped_column(Text)
    contact_name: Mapped[str] = mapped_column(Text)
    contact_title: Mapped[str | None] = mapped_column(Text)
    phone: Mapped[str] = mapped_column(String(20))
    email: Mapped[str] = mapped_column(Text)
    province_code: Mapped[int] = mapped_column(ForeignKey("provinces.code"))
    address: Mapped[str] = mapped_column(Text)
    bank_name: Mapped[str] = mapped_column(Text)
    bank_account_number: Mapped[str] = mapped_column(Text)
    bank_account_holder: Mapped[str] = mapped_column(Text)
    bank_branch: Mapped[str | None] = mapped_column(Text)
    reject_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # lần sửa cuối khi còn chờ duyệt
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
