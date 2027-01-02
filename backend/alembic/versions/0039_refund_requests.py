"""Yêu cầu hoàn tiền một đơn: khách gửi, Admin chuyển khoản rồi duyệt hoặc từ chối

Một bảng mới và hai loại nhật ký Admin (order_refund, order_refund_reject); không đụng dữ liệu cũ.
Hạ phiên bản: xoá bảng (mất lịch sử yêu cầu) và hai loại nhật ký; đơn đã hoàn vẫn giữ nguyên.

Revision ID: 0039
Revises: 0038
Create Date: 2027-01-02
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0039"
down_revision: Union[str, Sequence[str], None] = "0038"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = ("event_approve", "event_reject", "event_cancel", "withdraw_paid", "withdraw_reject",
       "resale_withdraw_paid", "resale_withdraw_reject", "user_lock", "user_unlock", "listing_remove", "money_refund", "money_ignore",
       "organizer_approve", "organizer_reject", "report_resolve", "totp_enable", "totp_disable")
NEW = ("order_refund", "order_refund_reject")


def _actions(names: tuple[str, ...]) -> None:
    op.drop_constraint("ck_admin_audit_action", "admin_audit_log")
    op.create_check_constraint("ck_admin_audit_action", "admin_audit_log", "action IN ('" + "','".join(names) + "')")


def upgrade() -> None:
    op.create_table(
        "refund_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("order_id", sa.String(20), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reason", sa.String(20), nullable=False),
        sa.Column("detail", sa.Text()),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("bank_name", sa.Text(), nullable=False),
        sa.Column("account_no", sa.String(20), nullable=False),
        sa.Column("account_name", sa.Text(), nullable=False),
        sa.Column("status", sa.String(10), server_default="pending", nullable=False),
        sa.Column("note", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("processed_at", sa.DateTime(timezone=True)),
        sa.Column("processed_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.CheckConstraint("amount > 0", name="ck_refund_requests_amount"),
        sa.CheckConstraint("reason IN ('date_changed','event_changed','payment_error','other')", name="ck_refund_requests_reason"),
        sa.CheckConstraint("status IN ('pending','paid','rejected','cancelled')", name="ck_refund_requests_status"),
        sa.CheckConstraint("(status = 'pending') = (processed_at IS NULL)", name="ck_refund_requests_processed"),
        sa.CheckConstraint("status <> 'rejected' OR note IS NOT NULL", name="ck_refund_requests_reject_note"),
        comment="Khách xin hoàn tiền một đơn: chờ duyệt → Admin đã chuyển tiền (đơn hoàn) hoặc từ chối; cancelled = khách rút lại / sự kiện huỷ",
    )
    op.create_index("uq_refund_requests_one_pending", "refund_requests", ["order_id"], unique=True,
                    postgresql_where=sa.text("status = 'pending'"))
    op.create_index("ix_refund_requests_order", "refund_requests", ["order_id", "id"])
    op.create_index("ix_refund_requests_status_created", "refund_requests", ["status", "created_at"])
    _actions(OLD + NEW)


def downgrade() -> None:
    op.execute("DELETE FROM admin_audit_log WHERE action IN ('order_refund','order_refund_reject')")
    _actions(OLD)
    op.drop_table("refund_requests")
