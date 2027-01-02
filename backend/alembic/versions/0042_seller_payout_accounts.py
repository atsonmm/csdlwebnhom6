"""Tài khoản nhận tiền bán lại vé: lưu một lần như Ban tổ chức, không gõ lại ở từng yêu cầu rút

Hạ phiên bản: bỏ bảng (mất tài khoản đã lưu); các yêu cầu rút giữ nguyên vì đã chụp lại tài khoản lúc gửi.

Revision ID: 0042
Revises: 0041
Create Date: 2027-01-02
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0042"
down_revision: Union[str, Sequence[str], None] = "0041"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "seller_payout_accounts",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("bank_name", sa.Text, nullable=False),
        sa.Column("bank_account_number", sa.Text, nullable=False),
        sa.Column("bank_account_holder", sa.Text, nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("bank_account_number ~ '^[0-9]{6,20}$'", name="ck_seller_payout_accounts_number"),
        comment="Tài khoản ngân hàng nhận tiền bán lại vé của người bán; mỗi người một tài khoản, yêu cầu rút chụp lại từ đây",
    )


def downgrade() -> None:
    op.drop_table("seller_payout_accounts")
