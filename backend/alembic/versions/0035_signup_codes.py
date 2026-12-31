"""Mã xác nhận email khi đăng ký tài khoản

signup_codes: mã 6 số (chỉ lưu bản băm) gửi tới email trước khi tạo tài khoản. Không đụng tài khoản cũ.
Hạ phiên bản: xoá bảng; các mã đang chờ hỏng, không mất dữ liệu nào khác.

Revision ID: 0035
Revises: 0034
Create Date: 2026-12-31
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0035"
down_revision: Union[str, Sequence[str], None] = "0034"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COMMENT = "Mã xác nhận email khi đăng ký (chưa có tài khoản nên khoá theo email); chỉ lưu bản băm, dùng xong thì xoá"


def upgrade() -> None:
    op.create_table(
        "signup_codes",
        sa.Column("email", sa.String(254), primary_key=True),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        comment=COMMENT,
    )


def downgrade() -> None:
    op.drop_table("signup_codes")
