"""Công cụ vận hành của Admin: khoá tài khoản + nhật ký thao tác

users.locked_at / locked_reason: tài khoản bị khoá không đăng nhập được và mọi phiên đang mở bị thu hồi.
admin_audit_log: mỗi thao tác của Admin (duyệt, huỷ, chuyển tiền, khoá, gỡ tin…) một dòng, ghi CÙNG transaction với thao tác;
admin_id SET NULL khi xoá tài khoản admin để nhật ký không mất. Hạ phiên bản: bỏ bảng và hai cột.

Revision ID: 0025
Revises: 0024
Create Date: 2026-11-22
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0025"
down_revision: Union[str, Sequence[str], None] = "0024"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("locked_at", sa.DateTime(timezone=True)))
    op.add_column("users", sa.Column("locked_reason", sa.Text))
    op.create_check_constraint("ck_users_locked_reason", "users", "locked_at IS NOT NULL OR locked_reason IS NULL")
    op.create_table(
        "admin_audit_log",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("admin_id", sa.Integer, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("action", sa.String(30), nullable=False),
        sa.Column("target_type", sa.String(20), nullable=False),
        sa.Column("target_id", sa.String(40), nullable=False),
        sa.Column("summary", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "action IN ('event_approve','event_reject','event_cancel','withdraw_paid','withdraw_reject',"
            "'resale_withdraw_paid','resale_withdraw_reject','user_lock','user_unlock','listing_remove')",
            name="ck_admin_audit_action"),
        comment="Nhật ký thao tác của Admin: duyệt / huỷ sự kiện, chuyển tiền, khoá tài khoản, gỡ tin bán lại — ghi cùng transaction với thao tác",
    )
    op.create_index("ix_admin_audit_created", "admin_audit_log", ["created_at"])
    op.create_index("ix_admin_audit_action_created", "admin_audit_log", ["action", "created_at"])


def downgrade() -> None:
    op.drop_table("admin_audit_log")
    op.drop_constraint("ck_users_locked_reason", "users")
    op.drop_column("users", "locked_reason")
    op.drop_column("users", "locked_at")
