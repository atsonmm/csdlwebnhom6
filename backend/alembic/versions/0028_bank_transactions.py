"""Sổ tiền chuyển khoản do SePay báo về

bank_transactions: mỗi giao dịch tiền vào một dòng, provider_id duy nhất để webhook gửi lại không xử lý hai lần.
Hạ phiên bản: xoá bảng (mất sổ đối soát), đơn hàng và vé không đổi.

Revision ID: 0028
Revises: 0027
Create Date: 2026-12-29
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0028"
down_revision: Union[str, Sequence[str], None] = "0027"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "bank_transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("provider_id", sa.BigInteger(), nullable=False, unique=True),
        sa.Column("order_id", sa.String(20), sa.ForeignKey("orders.id", ondelete="SET NULL")),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("content", sa.String(500), nullable=False),
        sa.Column("reference", sa.String(100)),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_bank_transactions_amount"),
        sa.CheckConstraint("status IN ('matched','short','late','duplicate','unknown')", name="ck_bank_transactions_status"),
        comment="Tiền chuyển khoản SePay báo về: khớp đơn nào, hay cần đối soát (thiếu tiền, trễ hạn, trùng, không rõ)",
    )
    op.create_index("ix_bank_transactions_order_id", "bank_transactions", ["order_id"])


def downgrade() -> None:
    op.drop_table("bank_transactions")
