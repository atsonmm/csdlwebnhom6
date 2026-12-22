"""Controller — xử lý request/response cho routers/resale.py: chợ vé bán lại (đăng bán, gỡ tin, mua lại)"""
from sqlalchemy.orm import Session

from app.models.users import User
from app.schemas.resale import HoldIn, ListingIn, ResaleWithdrawalIn
from app.services import booking, resale, resale_payouts


def _commit(db: Session, build):
    """Dựng JSON TRƯỚC khi commit (lỗi ở bước dựng → huỷ cả giao dịch), lỗi bất kỳ → rollback"""
    try:
        result = build()
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def mine(user: User, db: Session) -> dict:
    return resale.mine(db, user)


def create(body: ListingIn, user: User, db: Session) -> dict:
    def build():
        listing = resale.create_listing(db, user, body.ticketCodes, body.price, body.allowPartial)
        return {"listing": resale.listing_json(db, [listing], user.id)[0]}
    return _commit(db, build)


def cancel(listing_id: str, user: User, db: Session) -> dict:
    def build():
        listing = resale.cancel_listing(db, user, listing_id)
        return {"listing": resale.listing_json(db, [listing], user.id)[0]}
    return _commit(db, build)


def hold(listing_id: str, body: HoldIn, user: User, db: Session) -> dict:
    def build():
        order = resale.hold(db, user, listing_id, body.qty, body.seatIds)
        return {"hold": booking.hold_json(db, order)}
    return _commit(db, build)


def earnings(user: User, db: Session) -> dict:
    # GET /resale/earnings
    return {"balance": resale_payouts.balance(db, user.id), "ledger": resale_payouts.ledger(db, user.id),
            "withdrawals": [resale_payouts.to_json(w) for w in resale_payouts.list_for(db, user.id)]}


def request_withdrawal(body: ResaleWithdrawalIn, user: User, db: Session) -> dict:
    # POST /resale/withdrawals — khoá users + INSERT resale_withdrawals trong MỘT transaction
    def build():
        w = resale_payouts.request(db, user, body)
        return {"withdrawal": resale_payouts.to_json(w), "balance": resale_payouts.balance(db, user.id)}
    return _commit(db, build)
