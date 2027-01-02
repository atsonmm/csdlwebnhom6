"""Hồ sơ đăng ký Ban tổ chức sửa được khi còn chờ duyệt: organizer_applications.edited_at

Revision ID: 0044
Revises: 0043
Create Date: 2027-01-02
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0044"
down_revision: Union[str, Sequence[str], None] = "0043"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("organizer_applications", sa.Column("edited_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    op.drop_column("organizer_applications", "edited_at")
