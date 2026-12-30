"""Mã xác nhận qua email cho thao tác tiền

money_codes: mã 6 số (chỉ lưu bản băm) cho rút tiền của Ban tổ chức, đổi tài khoản nhận tiền, rút tiền bán lại vé.
Hạ phiên bản: xoá bảng; các mã đang chờ hỏng, không mất dữ liệu nào khác.

Revision ID: 0032
Revises: 0031
Create Date: 2026-12-30
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0032"
down_revision: Union[str, Sequence[str], None] = "0031"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COMMENT = "Mã xác nhận gửi qua email cho thao tác tiền (rút tiền, đổi tài khoản nhận tiền); chỉ lưu bản băm, dùng xong thì xoá"


def upgrade() -> None:
    op.create_table(
        "money_codes",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("purpose", sa.String(20), primary_key=True),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("payload_hash", sa.String(64), nullable=False),
        sa.Column("attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("purpose IN ('withdraw','payout','resale_withdraw')", name="ck_money_codes_purpose"),
        comment=COMMENT,
    )


def downgrade() -> None:
    op.drop_table("money_codes")
