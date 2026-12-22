"""Phí bán lại: resale_listings.fee_pct (spec 2026-11-22-resale-guards)

Tỉ lệ phí (% giá tin) người bán trả, chụp lúc đăng để đổi hằng số RESALE_FEE_PCT không viết lại lịch sử.
Tin cũ = 0 (không thu phí). CHECK 0..50.

Revision ID: 0022
Revises: 0021
Create Date: 2026-11-22
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0022"
down_revision: Union[str, Sequence[str], None] = "0021"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("resale_listings", sa.Column("fee_pct", sa.SmallInteger(), nullable=False, server_default="0"))
    op.create_check_constraint("ck_resale_listings_fee_pct", "resale_listings", "fee_pct BETWEEN 0 AND 50")


def downgrade() -> None:
    op.drop_constraint("ck_resale_listings_fee_pct", "resale_listings", type_="check")
    op.drop_column("resale_listings", "fee_pct")
