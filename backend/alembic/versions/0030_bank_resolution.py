"""Admin đối soát tiền chuyển khoản không ra vé

bank_transactions: thêm kết quả xử lý (refunded: đã hoàn tay cho khách · ignored: không phải tiền vé), ai xử lý, lúc nào, ghi chú.
admin_audit_log: thêm loại thao tác money_refund, money_ignore.
Hạ phiên bản: mất kết quả xử lý và các dòng nhật ký của hai thao tác này; sổ tiền vẫn còn.

Revision ID: 0030
Revises: 0029
Create Date: 2026-12-30
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0030"
down_revision: Union[str, Sequence[str], None] = "0029"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = ("'event_approve','event_reject','event_cancel','withdraw_paid','withdraw_reject',"
       "'resale_withdraw_paid','resale_withdraw_reject','user_lock','user_unlock','listing_remove'")


def _audit_check(actions: str) -> None:
    op.drop_constraint("ck_admin_audit_action", "admin_audit_log")
    op.create_check_constraint("ck_admin_audit_action", "admin_audit_log", f"action IN ({actions})")


def upgrade() -> None:
    op.add_column("bank_transactions", sa.Column("resolution", sa.String(10)))
    op.add_column("bank_transactions", sa.Column("resolved_at", sa.DateTime(timezone=True)))
    op.add_column("bank_transactions", sa.Column("resolved_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")))
    op.add_column("bank_transactions", sa.Column("resolution_note", sa.String(300)))
    op.create_check_constraint("ck_bank_transactions_resolution", "bank_transactions",
                               "resolution IN ('refunded','ignored') AND status <> 'matched' AND resolved_at IS NOT NULL "
                               "OR resolution IS NULL AND resolved_at IS NULL")
    _audit_check(OLD + ",'money_refund','money_ignore'")


def downgrade() -> None:
    op.execute("DELETE FROM admin_audit_log WHERE action IN ('money_refund','money_ignore')")
    _audit_check(OLD)
    op.drop_constraint("ck_bank_transactions_resolution", "bank_transactions")
    for col in ("resolution_note", "resolved_by", "resolved_at", "resolution"):
        op.drop_column("bank_transactions", col)
