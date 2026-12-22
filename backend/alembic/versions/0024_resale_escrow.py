"""Tiền bán lại vé theo mô hình escrow (spec 2026-11-22-resale-escrow-design)

resale_earnings: MỘT dòng cho mỗi đơn mua lại đã trả — gross (giá tin × vé), fee (fee_pct của tin), net = gross − fee.
resale_withdrawals: yêu cầu rút tiền bán lại của người bán (khách thường), giống withdrawals của BTC nhưng khoá theo users.
Dữ liệu cũ: dòng resale_listing_tickets 'sold' được gom theo (tin, đơn mua) thành resale_earnings, dùng fee_pct đã chụp
trên tin (không dùng hằng số hiện tại). Hạ phiên bản: bỏ hai bảng (mất sổ tiền bán lại, đơn / vé giữ nguyên).

Revision ID: 0024
Revises: 0023
Create Date: 2026-11-22
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0024"
down_revision: Union[str, Sequence[str], None] = "0023"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "resale_earnings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("listing_id", sa.String(12), sa.ForeignKey("resale_listings.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_id", sa.String(20), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("seller_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("event_id", sa.Integer, sa.ForeignKey("events.id", ondelete="CASCADE"), nullable=False),
        sa.Column("qty", sa.Integer, nullable=False),
        sa.Column("gross", sa.Integer, nullable=False),
        sa.Column("fee", sa.Integer, nullable=False),
        sa.Column("net", sa.Integer, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("qty > 0 AND gross > 0 AND fee >= 0", name="ck_resale_earnings_amounts"),
        sa.CheckConstraint("net = gross - fee", name="ck_resale_earnings_net"),
        comment="Sổ tiền bán lại (escrow): mỗi đơn mua lại đã trả một dòng gross / phí / net cho người bán; sàn giữ tới khi sự kiện diễn xong",
    )
    op.create_index("ix_resale_earnings_seller_created", "resale_earnings", ["seller_id", "created_at"])
    op.create_index("ix_resale_earnings_event", "resale_earnings", ["event_id"])
    op.create_table(
        "resale_withdrawals",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Integer, nullable=False),
        sa.Column("bank_name", sa.Text, nullable=False),
        sa.Column("account_no", sa.String(20), nullable=False),
        sa.Column("account_name", sa.Text, nullable=False),
        sa.Column("status", sa.String(10), nullable=False, server_default="pending"),
        sa.Column("note", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("processed_at", sa.DateTime(timezone=True)),
        sa.Column("processed_by", sa.Integer, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.CheckConstraint("amount > 0", name="ck_resale_withdrawals_amount"),
        sa.CheckConstraint("status IN ('pending','paid','rejected')", name="ck_resale_withdrawals_status"),
        sa.CheckConstraint("(status = 'pending') = (processed_at IS NULL)", name="ck_resale_withdrawals_processed"),
        sa.CheckConstraint("status <> 'rejected' OR note IS NOT NULL", name="ck_resale_withdrawals_reject_note"),
        comment="Yêu cầu rút tiền bán lại của người bán (khách thường): chờ xử lý → Admin đánh dấu đã chuyển hoặc từ chối",
    )
    op.create_index("ix_resale_withdrawals_user_created", "resale_withdrawals", ["user_id", "created_at"])
    # Dữ liệu có sẵn: mỗi (tin, đơn mua) → một dòng sổ; phí mỗi vé = floor(giá × fee_pct / 100) như services/resale.fee_of
    op.execute("""
        INSERT INTO resale_earnings (listing_id, order_id, seller_id, event_id, qty, gross, fee, net, created_at)
        SELECT l.id, rlt.buyer_order_id, l.seller_id, l.event_id, count(*),
               l.price * count(*), (l.price * l.fee_pct / 100) * count(*),
               l.price * count(*) - (l.price * l.fee_pct / 100) * count(*), min(o.created_at)
        FROM resale_listing_tickets rlt
        JOIN resale_listings l ON l.id = rlt.listing_id
        JOIN orders o ON o.id = rlt.buyer_order_id
        WHERE rlt.status = 'sold'
        GROUP BY l.id, rlt.buyer_order_id, l.seller_id, l.event_id, l.price, l.fee_pct
    """)


def downgrade() -> None:
    op.drop_table("resale_withdrawals")
    op.drop_table("resale_earnings")
