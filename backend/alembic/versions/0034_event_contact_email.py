"""Email liên hệ của sự kiện (tuỳ chọn)

Ban tổ chức điền khi tạo / sửa sự kiện; có thì trang sự kiện mới hiện nút Liên hệ. Sự kiện cũ: NULL (không có nút).
Hạ phiên bản: xoá cột (mất email đã nhập).

Revision ID: 0034
Revises: 0033
Create Date: 2026-12-31
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0034"
down_revision: Union[str, Sequence[str], None] = "0033"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("events", sa.Column("contact_email", sa.String(254)))


def downgrade() -> None:
    op.drop_column("events", "contact_email")
