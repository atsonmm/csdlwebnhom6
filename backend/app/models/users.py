"""Người dùng, phiên đăng nhập, khôi phục mật khẩu, hồ sơ Ban tổ chức"""
from datetime import date, datetime

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.config.database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('customer','organizer','admin')", name="ck_users_role"),
        CheckConstraint("email IS NOT NULL OR phone IS NOT NULL", name="ck_users_contact"),
        CheckConstraint("locked_at IS NOT NULL OR locked_reason IS NULL", name="ck_users_locked_reason"),
        CheckConstraint("email_verified_at IS NULL OR email IS NOT NULL", name="ck_users_email_verified"),
        CheckConstraint("gender IN ('male','female','other')", name="ck_users_gender"),
        CheckConstraint("totp_enabled_at IS NULL OR totp_secret IS NOT NULL", name="ck_users_totp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(Text)
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    phone: Mapped[str | None] = mapped_column(String(20), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(10), default="customer", server_default="customer")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Admin khoá tài khoản (migration 0025): không đăng nhập được, mọi phiên bị thu hồi
    locked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    locked_reason: Mapped[str | None] = mapped_column(Text)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True)  # tài khoản Google đã liên kết (migration 0026)
    # Trang cá nhân (migration 0027)
    avatar_url: Mapped[str | None] = mapped_column(Text)
    birth_date: Mapped[date | None] = mapped_column(Date)
    gender: Mapped[str | None] = mapped_column(String(6))
    # Xác thực 2 lớp của Quản trị (migration 0037, services/totp.py): có khoá nhưng enabled_at trống = đang cài dở, chưa có hiệu lực
    totp_secret: Mapped[str | None] = mapped_column(String(64))
    totp_enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    totp_last_step: Mapped[int | None] = mapped_column(BigInteger)  # nhịp 30 giây của mã dùng gần nhất: một mã không dùng được hai lần
    # Chủ tài khoản đã chứng minh đọc được hộp thư này; đổi email thì về NULL (migration 0041)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UserSession(Base):
    """Bảng `sessions`: chỉ lưu SHA-256 của token phiên, không lưu token gốc"""

    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class PasswordReset(Base):
    __tablename__ = "password_resets"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")


class Organizer(Base):
    __tablename__ = "organizers"
    __table_args__ = (
        CheckConstraint("bank_account_number IS NULL OR bank_account_number ~ '^[0-9]{6,20}$'",
                        name="ck_organizers_bank_account"),
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    org_name: Mapped[str] = mapped_column(Text)
    phone: Mapped[str] = mapped_column(String(20))
    description: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Thông tin nhận tiền (migration 0009) — bước 4 của wizard, điền sẵn hộp rút tiền
    bank_name: Mapped[str | None] = mapped_column(Text)
    bank_account_number: Mapped[str | None] = mapped_column(Text)
    bank_account_holder: Mapped[str | None] = mapped_column(Text)
    bank_branch: Mapped[str | None] = mapped_column(Text)
    logo_url: Mapped[str | None] = mapped_column(Text)  # logo 275×275 (migration 0010), dùng cho mọi sự kiện
