"""Báo cáo sự kiện vi phạm của khách

Một bảng mới, không đụng dữ liệu cũ. Hạ phiên bản: xoá bảng (mất các báo cáo đã nhận).

Revision ID: 0036
Revises: 0035
Create Date: 2026-12-31
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0036"
down_revision: Union[str, Sequence[str], None] = "0035"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "event_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("event_id", sa.Integer(), sa.ForeignKey("events.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reason", sa.String(20), nullable=False),
        sa.Column("detail", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True)),
        sa.Column("resolved_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.UniqueConstraint("event_id", "user_id", name="uq_event_reports_event_user"),
        sa.CheckConstraint("reason IN ('scam','wrong_info','inappropriate','copyright','other')", name="ck_event_reports_reason"),
        comment="Khách báo cáo sự kiện vi phạm (mỗi tài khoản một lần cho mỗi sự kiện); resolved_at NULL là Admin chưa xử lý")
    op.create_index("ix_event_reports_user_id", "event_reports", ["user_id"])
    op.create_index("ix_event_reports_open", "event_reports", ["event_id"], postgresql_where=sa.text("resolved_at IS NULL"))


def downgrade() -> None:
    op.drop_table("event_reports")
