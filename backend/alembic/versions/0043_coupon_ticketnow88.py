"""Đổi mã giảm giá NHIP50 (tên web cũ) thành TICKETNOW88, cùng mức giảm và đơn tối thiểu

Đơn cũ vẫn trỏ tới NHIP50 nên mã cũ chỉ bị tắt, không xoá. CSDL mới chưa có NHIP50 thì không làm gì (seed tự nạp TICKETNOW88).
Hạ phiên bản: bật lại NHIP50, tắt TICKETNOW88.

Revision ID: 0043
Revises: 0042
Create Date: 2027-01-02
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0043"
down_revision: Union[str, Sequence[str], None] = "0042"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("INSERT INTO coupons (code, amount, min_order, active) SELECT 'TICKETNOW88', amount, min_order, active "
               "FROM coupons WHERE code = 'NHIP50' ON CONFLICT (code) DO UPDATE SET active = EXCLUDED.active")
    op.execute("UPDATE coupons SET active = false WHERE code = 'NHIP50'")


def downgrade() -> None:
    op.execute("UPDATE coupons SET active = true WHERE code = 'NHIP50'")
    op.execute("UPDATE coupons SET active = false WHERE code = 'TICKETNOW88' AND EXISTS (SELECT 1 FROM coupons WHERE code = 'NHIP50')")
