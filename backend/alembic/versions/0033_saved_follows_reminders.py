"""Sự kiện đã lưu, Ban tổ chức đang theo dõi, lời nhắc mở bán

Ba bảng mới, không đụng dữ liệu cũ. Hạ phiên bản: xoá ba bảng (mất danh sách đã lưu, theo dõi và lời nhắc).

Revision ID: 0033
Revises: 0031
Create Date: 2026-12-30
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0033"
down_revision: Union[str, Sequence[str], None] = "0031"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _user() -> sa.Column:
    return sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)


def _event() -> sa.Column:
    return sa.Column("event_id", sa.Integer(), sa.ForeignKey("events.id", ondelete="CASCADE"), primary_key=True)


def _created() -> sa.Column:
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    op.create_table("saved_events", _user(), _event(), _created(), comment="Sự kiện khách bấm Lưu để xem lại")
    op.create_index("ix_saved_events_event_id", "saved_events", ["event_id"])
    op.create_table(
        "organizer_follows", _user(),
        sa.Column("organizer_id", sa.Integer(), sa.ForeignKey("organizers.user_id", ondelete="CASCADE"), primary_key=True),
        _created(), comment="Ban tổ chức khách đang theo dõi")
    op.create_index("ix_organizer_follows_organizer_id", "organizer_follows", ["organizer_id"])
    op.create_table("sale_reminders", _user(), _event(), _created(), sa.Column("sent_at", sa.DateTime(timezone=True)),
                    comment="Lời nhắc mở bán: sent_at NULL là còn chờ, có giá trị là đã gửi email")
    op.create_index("ix_sale_reminders_waiting", "sale_reminders", ["event_id"], postgresql_where=sa.text("sent_at IS NULL"))


def downgrade() -> None:
    for table in ("sale_reminders", "organizer_follows", "saved_events"):
        op.drop_table(table)
