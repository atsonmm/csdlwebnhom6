"""Controller — xử lý request/response cho routers/resale.py: chợ vé bán lại (đăng bán, gỡ tin, mua lại)"""
from fastapi import BackgroundTasks
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import LoginLimiter
from app.models.users import User
from app.schemas.organizer import PayoutAccountIn
from app.schemas.resale import HoldIn, ListingIn, PriceIn, ResaleWithdrawalIn
from app.services import booking, money_codes, notify, payout_accounts, resale, resale_payouts


def _commit(db: Session, build):
    """Dựng JSON TRƯỚC khi commit (lỗi ở bước dựng → huỷ cả giao dịch), lỗi bất kỳ → rollback"""
    try:
        result = build()
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def events(db: Session) -> dict:
    return {"events": resale.resale_events(db)}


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


def update_price(listing_id: str, body: PriceIn, user: User, db: Session) -> dict:
    def build():
        listing = resale.update_price(db, user, listing_id, body.price)
        return {"listing": resale.listing_json(db, [listing], user.id)[0]}
    return _commit(db, build)


def hold(listing_id: str, body: HoldIn, user: User, db: Session) -> dict:
    def build():
        order = resale.hold(db, user, listing_id, body.qty, body.seatIds, body.price)
        return {"hold": booking.hold_json(db, order)}
    return _commit(db, build)


def earnings(user: User, db: Session) -> dict:
    # GET /resale/earnings
    return {"balance": resale_payouts.balance(db, user.id), "ledger": resale_payouts.ledger(db, user.id),
            "withdrawals": [resale_payouts.to_json(w) for w in resale_payouts.list_for(db, user.id)],
            **payout_accounts.seller_view(db, user)}


def save_payout(body: PayoutAccountIn, user: User, db: Session, tasks: BackgroundTasks, limiter: LoginLimiter) -> dict | JSONResponse:
    # PUT /resale/payout — khoá users + kiểm yêu cầu đang chờ + dùng mã trong MỘT transaction
    email = user.email

    def action() -> money_codes.Done:
        acc = payout_accounts.save_seller(db, user, body, limiter)
        return money_codes.Done(payout_accounts.seller_view(db, user), acc.bank_name, acc.bank_account_number, acc.bank_account_holder)

    result, done = money_codes.guard(db, user, "payout", body.code, action)
    if not done:
        return JSONResponse(result, 202)
    notify.payout_account_changed(tasks, db, email, result["account"], True)
    return result


def request_withdrawal(body: ResaleWithdrawalIn, user: User, db: Session) -> dict | JSONResponse:
    # POST /resale/withdrawals — khoá users + INSERT resale_withdrawals + dùng mã trong MỘT transaction
    def action() -> money_codes.Done:
        w = resale_payouts.request(db, user, body)
        return money_codes.Done({"withdrawal": resale_payouts.to_json(w), "balance": resale_payouts.balance(db, user.id)},
                                w.bank_name, w.account_no, w.account_name, w.amount)

    result, done = money_codes.guard(db, user, "resale_withdraw", body.code, action)
    return result if done else JSONResponse(result, 202)
