"""Xác minh email: users.email_verified_at và loại mã xác nhận verify_email

Tài khoản đã liên kết Google: email đã được Google xác minh nên tính là đã xác minh. Tài khoản khác: chưa xác minh.
Hạ phiên bản: bỏ cột (mất trạng thái xác minh) và các mã verify_email đang chờ.

Revision ID: 0039
Revises: 0038
Create Date: 2027-01-02
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0039"
down_revision: Union[str, Sequence[str], None] = "0038"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = ("withdraw", "payout", "resale_withdraw")


def _purposes(names: tuple[str, ...]) -> None:
    op.drop_constraint("ck_money_codes_purpose", "money_codes")
    op.create_check_constraint("ck_money_codes_purpose", "money_codes", "purpose IN ('" + "','".join(names) + "')")


def upgrade() -> None:
    op.add_column("users", sa.Column("email_verified_at", sa.DateTime(timezone=True)))
    op.execute("UPDATE users SET email_verified_at = now() WHERE google_sub IS NOT NULL AND email IS NOT NULL")
    op.create_check_constraint("ck_users_email_verified", "users", "email_verified_at IS NULL OR email IS NOT NULL")
    _purposes(OLD + ("verify_email",))


def downgrade() -> None:
    op.execute("DELETE FROM money_codes WHERE purpose = 'verify_email'")
    _purposes(OLD)
    op.drop_constraint("ck_users_email_verified", "users")
    op.drop_column("users", "email_verified_at")
