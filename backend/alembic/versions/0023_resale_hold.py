"""Giữ chỗ khi mua lại vé (spec 2026-11-22-resale-hold-confirm-design)

resale_listing_tickets: thêm trạng thái 'held' (vé đang bị một đơn giữ chỗ 'pending' kind 'resale' giữ) + cột held_order_id.
- CHECK: (status = 'held') = (held_order_id IS NOT NULL)
- uq_resale_ticket_listed phủ cả 'listed' và 'held' → một vé không nằm ở hai tin đang mở / đang giữ
Dữ liệu cũ nguyên vẹn (chưa có dòng 'held'). Hạ phiên bản: các dòng 'held' quay về 'listed' trước khi siết lại CHECK.

Revision ID: 0023
Revises: 0022
Create Date: 2026-11-22
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0023"
down_revision: Union[str, Sequence[str], None] = "0022"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

T = "resale_listing_tickets"


def upgrade() -> None:
    op.add_column(T, sa.Column("held_order_id", sa.String(20), sa.ForeignKey("orders.id", ondelete="CASCADE"),
                               nullable=True))
    op.drop_constraint("ck_resale_listing_tickets_status", T, type_="check")
    op.create_check_constraint("ck_resale_listing_tickets_status", T, "status IN ('listed','held','sold','cancelled')")
    op.create_check_constraint("ck_resale_listing_tickets_held", T, "(status = 'held') = (held_order_id IS NOT NULL)")
    op.drop_index("uq_resale_ticket_listed", table_name=T)
    op.create_index("uq_resale_ticket_listed", T, ["ticket_code"], unique=True,
                    postgresql_where=sa.text("status IN ('listed','held')"))


def downgrade() -> None:
    op.drop_index("uq_resale_ticket_listed", table_name=T)
    op.execute(f"UPDATE {T} SET status = 'listed', held_order_id = NULL WHERE status = 'held'")
    op.create_index("uq_resale_ticket_listed", T, ["ticket_code"], unique=True,
                    postgresql_where=sa.text("status = 'listed'"))
    op.drop_constraint("ck_resale_listing_tickets_held", T, type_="check")
    op.drop_constraint("ck_resale_listing_tickets_status", T, type_="check")
    op.create_check_constraint("ck_resale_listing_tickets_status", T, "status IN ('listed','sold','cancelled')")
    op.drop_column(T, "held_order_id")
