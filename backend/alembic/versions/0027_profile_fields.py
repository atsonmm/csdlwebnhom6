"""Trang cá nhân: ảnh đại diện, ngày sinh, giới tính

users.avatar_url: ảnh đại diện đã tải lên (/api/uploads/…). NULL = hiện chữ cái đầu của tên.
users.birth_date, users.gender: không bắt buộc, chỉ chủ tài khoản xem được.
Hạ phiên bản: bỏ cột (mất ba thông tin này, tài khoản và đơn vé giữ nguyên).

Revision ID: 0027
Revises: 0026
Create Date: 2026-12-29
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0027"
down_revision: Union[str, Sequence[str], None] = "0026"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_url", sa.Text()))
    op.add_column("users", sa.Column("birth_date", sa.Date()))
    op.add_column("users", sa.Column("gender", sa.String(6)))
    op.create_check_constraint("ck_users_gender", "users", "gender IN ('male','female','other')")


def downgrade() -> None:
    op.drop_constraint("ck_users_gender", "users")
    for col in ("gender", "birth_date", "avatar_url"):
        op.drop_column("users", col)
