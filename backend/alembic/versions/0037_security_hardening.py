"""Siết bảo mật theo checklist pentest: xác thực 2 lớp, hạn mức dùng chung, dung lượng ảnh

- users: khoá TOTP của Quản trị.
- rate_counters: bộ đếm hạn mức / khoá đăng nhập chung cho mọi tiến trình backend.
- uploaded_files: ai tải ảnh nào, bao nhiêu byte → tính tổng dung lượng mỗi tài khoản.
- Nhật ký nhận thêm: xử lý báo cáo sự kiện, bật / tắt xác thực 2 lớp.
- Xoá các phiên Quản trị đang mở: phiên cũ sống 30 ngày, phiên mới chỉ 12 giờ → Quản trị phải đăng nhập lại một lần.

Hạ phiên bản: xoá hai bảng, các cột TOTP (Quản trị chỉ còn mật khẩu) và các dòng nhật ký thuộc ba loại mới.

Revision ID: 0037
Revises: 0036
Create Date: 2027-01-01
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0037"
down_revision: Union[str, Sequence[str], None] = "0036"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = ("event_approve", "event_reject", "event_cancel", "withdraw_paid", "withdraw_reject", "resale_withdraw_paid", "resale_withdraw_reject",
       "user_lock", "user_unlock", "listing_remove", "money_refund", "money_ignore", "organizer_approve", "organizer_reject")
ADDED = ("report_resolve", "totp_enable", "totp_disable")


def _actions(names: tuple[str, ...]) -> None:
    op.drop_constraint("ck_admin_audit_action", "admin_audit_log", type_="check")
    op.create_check_constraint("ck_admin_audit_action", "admin_audit_log", "action IN ('" + "','".join(names) + "')")


def upgrade() -> None:
    op.add_column("users", sa.Column("totp_secret", sa.String(64)))
    op.add_column("users", sa.Column("totp_enabled_at", sa.DateTime(timezone=True)))
    op.add_column("users", sa.Column("totp_last_step", sa.BigInteger()))
    op.create_check_constraint("ck_users_totp", "users", "totp_enabled_at IS NULL OR totp_secret IS NOT NULL")
    op.create_table(
        "rate_counters",
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("hits", sa.Integer(), nullable=False),
        sa.Column("until", sa.DateTime(timezone=True), nullable=False),
        comment="Bộ đếm hạn mức gọi API và khoá đăng nhập, chung cho mọi tiến trình; key là SHA-256 nên không lộ IP hay email")
    op.create_index("ix_rate_counters_until", "rate_counters", ["until"])
    op.create_table(
        "uploaded_files",
        sa.Column("name", sa.String(40), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("bytes", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("bytes > 0", name="ck_uploaded_files_bytes"),
        comment="Ảnh người dùng đã tải lên và dung lượng, để giới hạn tổng dung lượng mỗi tài khoản")
    op.create_index("ix_uploaded_files_user_id", "uploaded_files", ["user_id"])
    _actions(OLD + ADDED)
    op.execute("DELETE FROM sessions USING users WHERE users.id = sessions.user_id AND users.role = 'admin'")


def downgrade() -> None:
    op.execute("DELETE FROM admin_audit_log WHERE action IN ('" + "','".join(ADDED) + "')")
    _actions(OLD)
    op.drop_table("uploaded_files")
    op.drop_table("rate_counters")
    op.drop_constraint("ck_users_totp", "users", type_="check")
    for col in ("totp_last_step", "totp_enabled_at", "totp_secret"):
        op.drop_column("users", col)
