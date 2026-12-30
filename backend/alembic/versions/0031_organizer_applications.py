"""Hồ sơ đăng ký Ban tổ chức có Admin duyệt

organizer_applications: khách gửi hồ sơ, Admin duyệt mới ghi vào organizers và đổi vai trò. Ban tổ chức có sẵn không đổi.
admin_audit_log: thêm hai thao tác organizer_approve, organizer_reject.
Hạ phiên bản: xoá bảng (mất lịch sử hồ sơ) và hai loại nhật ký mới; Ban tổ chức đã duyệt vẫn giữ nguyên.

Revision ID: 0031
Revises: 0030
Create Date: 2026-12-30
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0031"
down_revision: Union[str, Sequence[str], None] = "0030"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = ("event_approve", "event_reject", "event_cancel", "withdraw_paid", "withdraw_reject",
       "resale_withdraw_paid", "resale_withdraw_reject", "user_lock", "user_unlock", "listing_remove", "money_refund", "money_ignore")
NEW = ("organizer_approve", "organizer_reject")


def _actions(names: tuple[str, ...]) -> None:
    op.drop_constraint("ck_admin_audit_action", "admin_audit_log")
    op.create_check_constraint("ck_admin_audit_action", "admin_audit_log", "action IN ('" + "','".join(names) + "')")


def upgrade() -> None:
    op.create_table(
        "organizer_applications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(10), server_default="pending", nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("org_name", sa.Text(), nullable=False),
        sa.Column("tax_code", sa.String(14)),
        sa.Column("category_id", sa.String(40), sa.ForeignKey("categories.id"), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("website", sa.Text()),
        sa.Column("logo_url", sa.Text()),
        sa.Column("contact_name", sa.Text(), nullable=False),
        sa.Column("contact_title", sa.Text()),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("province_code", sa.SmallInteger(), sa.ForeignKey("provinces.code"), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("bank_name", sa.Text(), nullable=False),
        sa.Column("bank_account_number", sa.Text(), nullable=False),
        sa.Column("bank_account_holder", sa.Text(), nullable=False),
        sa.Column("bank_branch", sa.Text()),
        sa.Column("reject_reason", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True)),
        sa.Column("decided_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.CheckConstraint("kind IN ('individual','company')", name="ck_org_applications_kind"),
        sa.CheckConstraint("(kind = 'company') = (tax_code IS NOT NULL)", name="ck_org_applications_tax_code"),
        sa.CheckConstraint("status IN ('pending','approved','rejected')", name="ck_org_applications_status"),
        sa.CheckConstraint("(status = 'pending') = (decided_at IS NULL)", name="ck_org_applications_decided"),
        sa.CheckConstraint("(status = 'rejected') = (reject_reason IS NOT NULL)", name="ck_org_applications_reason"),
        sa.CheckConstraint("bank_account_number ~ '^[0-9]{6,20}$'", name="ck_org_applications_bank_account"),
        comment="Hồ sơ đăng ký Ban tổ chức: khách gửi, Admin duyệt (ghi vào organizers) hoặc trả lại kèm lý do",
    )
    op.create_index("uq_org_applications_one_pending", "organizer_applications", ["user_id"], unique=True,
                    postgresql_where=sa.text("status = 'pending'"))
    op.create_index("ix_org_applications_status_created", "organizer_applications", ["status", "created_at"])
    op.create_index("ix_org_applications_user_id", "organizer_applications", ["user_id"])
    _actions(OLD + NEW)


def downgrade() -> None:
    op.execute("DELETE FROM admin_audit_log WHERE action IN ('organizer_approve','organizer_reject')")
    _actions(OLD)
    op.drop_table("organizer_applications")
