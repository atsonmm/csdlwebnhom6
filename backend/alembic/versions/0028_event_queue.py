"""Phòng chờ theo từng sự kiện

events.queue_limit: số người được chọn vé / thanh toán cùng lúc ở một sự kiện (mặc định 50).
event_queue: ai đang mua, ai đang xếp hàng. Dữ liệu tạm: mất bảng này chỉ mất thứ tự xếp hàng, không mất đơn hay vé.
Hạ phiên bản: bỏ bảng và cột.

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
    op.add_column("events", sa.Column("queue_limit", sa.Integer(), server_default="50", nullable=False))
    op.create_check_constraint("ck_events_queue_limit", "events", "queue_limit BETWEEN 1 AND 1000")
    op.create_table(
        "event_queue",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("event_id", sa.Integer(), sa.ForeignKey("events.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("state", sa.String(7), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("ahead_at_join", sa.Integer(), server_default="0", nullable=False),
        sa.Column("pick_until", sa.DateTime(timezone=True)),
        sa.Column("expires_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("event_id", "user_id", name="uq_event_queue_event_user"),
        sa.CheckConstraint("state IN ('waiting','active')", name="ck_event_queue_state"),
        sa.CheckConstraint("state = 'waiting' OR (pick_until IS NOT NULL AND expires_at IS NOT NULL)", name="ck_event_queue_deadlines"),
        sa.CheckConstraint("ahead_at_join >= 0", name="ck_event_queue_ahead"),
        comment="Phòng chờ theo sự kiện: người đang mua (active) và người đang xếp hàng (waiting); id tăng dần là thứ tự",
    )
    op.create_index("ix_event_queue_line", "event_queue", ["event_id", "state", "id"])
    op.create_index("ix_event_queue_user_id", "event_queue", ["user_id"])


def downgrade() -> None:
    op.drop_table("event_queue")
    op.drop_constraint("ck_events_queue_limit", "events")
    op.drop_column("events", "queue_limit")
