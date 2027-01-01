"""Tặng vé: đơn loại 'gift' (0 đồng) cho người nhận và sổ vé cũ → vé mới

Một bảng mới, nới ck_orders_kind; không đụng dữ liệu cũ. Hạ phiên bản: chỉ chạy được khi chưa có đơn tặng vé nào.

Revision ID: 0036
Revises: 0035
Create Date: 2027-01-02
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0036"
down_revision: Union[str, Sequence[str], None] = "0035"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ck_orders_kind", "orders", type_="check")
    op.create_check_constraint("ck_orders_kind", "orders", "kind IN ('primary','resale','gift')")
    op.create_table(
        "ticket_gifts",
        sa.Column("ticket_code", sa.String(20), sa.ForeignKey("tickets.code", ondelete="CASCADE"), primary_key=True),
        sa.Column("new_ticket_code", sa.String(20), sa.ForeignKey("tickets.code", ondelete="CASCADE"), nullable=False),
        sa.Column("from_contact", sa.String(254), nullable=False),
        sa.Column("to_email", sa.String(254), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("new_ticket_code", name="uq_ticket_gifts_new_code"),
        comment="Vé đã tặng: mã cũ (hết hiệu lực) → mã mới trong đơn 'gift' của người nhận; chụp lại email hai bên")


def downgrade() -> None:
    op.drop_table("ticket_gifts")
    op.drop_constraint("ck_orders_kind", "orders", type_="check")
    op.create_check_constraint("ck_orders_kind", "orders", "kind IN ('primary','resale')")
