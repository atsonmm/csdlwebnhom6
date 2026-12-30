"""Đăng nhập bằng Google

users.google_sub: mã tài khoản Google (claim `sub`, không đổi kể cả khi người dùng đổi email). NULL = chưa liên kết.
Hạ phiên bản: bỏ cột; tài khoản vẫn còn, đăng nhập lại bằng "Quên mật khẩu".

Revision ID: 0026
Revises: 0025
Create Date: 2026-12-29
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0026"
down_revision: Union[str, Sequence[str], None] = "0025"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("google_sub", sa.String(255)))
    op.create_unique_constraint("users_google_sub_key", "users", ["google_sub"])


def downgrade() -> None:
    op.drop_constraint("users_google_sub_key", "users")
    op.drop_column("users", "google_sub")
