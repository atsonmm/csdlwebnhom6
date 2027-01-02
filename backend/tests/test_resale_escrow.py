"""Tiền bán lại theo mô hình escrow (migration 0024): ghi sổ, giữ → rút được, hoàn / huỷ, rút tiền, duyệt, đồng thời"""
from datetime import timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config.rules import RESALE_FEE_PCT
from app.models.catalog import Event
from app.models.payouts import ResaleEarning, ResaleWithdrawal, SellerPayoutAccount
from app.models.sales import Order
from app.models.users import User
from app.services import manage, org_events, payments, payout_accounts, resale, resale_payouts
from tests.api_helpers import with_code
from tests.booking_helpers import event_id, login, make_customer
from tests.concurrency import race, winner_loser
from tests.resale_helpers import BUYER, LIST_EVENT, buy, face_price

BANK = {"bankName": "Vietcombank", "accountNo": "0123456789", "accountName": "NGUOI BAN VE"}
HOLD = 0.3


def sold_listing(db, seller_email, buyer_email, *, tickets=2, buy_qty=None):
    """Người bán đăng `tickets` vé giá (giá gốc − 10.000), người mua lại `buy_qty` vé (mặc định cả tin).
    Trả (seller, buyer, listing, đơn mua lại, net mong đợi)."""
    seller, buyer = make_customer(db, seller_email), make_customer(db, buyer_email)
    _o, codes = buy(db, seller, n=tickets, slug=LIST_EVENT)
    price = face_price(db, codes[0]) - 10000
    lst = resale.create_listing(db, seller, codes, price, True)
    db.commit()
    qty = buy_qty or tickets
    order = resale.buy(db, buyer, lst.id, qty if buy_qty else None, None, "qr", BUYER)
    db.commit()
    net = (price - price * RESALE_FEE_PCT // 100) * qty
    return seller, buyer, lst, order, net


def save_bank(db, user):
    """Tài khoản nhận tiền đã lưu (điều kiện để gửi yêu cầu rút)"""
    db.merge(SellerPayoutAccount(user_id=user.id, bank_name=BANK["bankName"], bank_account_number=BANK["accountNo"],
                                 bank_account_holder=BANK["accountName"]))
    db.commit()


def after_event(monkeypatch, days=400):
    """Đẩy 'bây giờ' sang sau ngày diễn → sự kiện đã diễn xong (Q9 nhận :now từ manage.now_utc)"""
    real = manage.now_utc
    monkeypatch.setattr(manage, "now_utc", lambda: real() + timedelta(days=days))


def test_buy_records_earning_and_holds_money(api, api_db):
    seller, _b, lst, order, net = sold_listing(api_db, "es-ban-1@x.vn", "es-mua-1@x.vn", buy_qty=1)
    e = api_db.scalar(select(ResaleEarning).where(ResaleEarning.order_id == order.id))
    assert (e.seller_id, e.listing_id, e.qty) == (seller.id, lst.id, 1)
    assert e.gross == lst.price and e.fee == lst.price * RESALE_FEE_PCT // 100 and e.net == net == e.gross - e.fee
    bal = resale_payouts.balance(api_db, seller.id)
    assert bal == {"held": net, "settled": 0, "pending": 0, "paid": 0, "available": 0}  # sự kiện chưa diễn → sàn giữ
    assert [r["status"] for r in resale_payouts.ledger(api_db, seller.id)] == ["held"]


def test_money_released_after_event_ended(api, api_db, monkeypatch):
    seller, _b, _l, _o, net = sold_listing(api_db, "es-ban-2@x.vn", "es-mua-2@x.vn")
    after_event(monkeypatch)
    bal = resale_payouts.balance(api_db, seller.id)
    assert bal["held"] == 0 and bal["settled"] == net and bal["available"] == net
    assert [r["status"] for r in resale_payouts.ledger(api_db, seller.id)] == ["settled"]


def test_refunded_resale_order_is_not_counted(api, api_db):
    seller, _b, _l, order, _net = sold_listing(api_db, "es-ban-3@x.vn", "es-mua-3@x.vn")
    api_db.execute(update(Order).where(Order.id == order.id).values(status="refunded", refunded_at=manage.now_utc()))
    api_db.commit()
    assert resale_payouts.balance(api_db, seller.id)["held"] == 0
    assert [r["status"] for r in resale_payouts.ledger(api_db, seller.id)] == ["void"]


def test_cancelled_event_voids_earnings_and_refunds_seller_in_full(api, api_db):
    seller, _b, _l, order, _net = sold_listing(api_db, "es-ban-4@x.vn", "es-mua-4@x.vn", tickets=3, buy_qty=1)
    first = api_db.scalar(select(Order).where(Order.user_id == seller.id, Order.kind == "primary"))
    total = first.total
    org_events.cancel_event(api_db, None, event_id(api_db, LIST_EVENT), "Huỷ thử escrow", by="admin")
    api_db.commit()
    api_db.expire_all()
    assert resale_payouts.balance(api_db, seller.id) == {"held": 0, "settled": 0, "pending": 0, "paid": 0, "available": 0}
    assert [r["status"] for r in resale_payouts.ledger(api_db, seller.id)] == ["void"]
    assert api_db.get(Order, first.id).refund_amount == total  # người bán nhận lại đủ như chưa bán
    assert api_db.get(Order, order.id).status == "refunded"  # người mua cuối được hoàn đơn mua lại
    api_db.execute(update(Event).where(Event.id == event_id(api_db, LIST_EVENT))  # trả sự kiện về như cũ cho test sau
                   .values(status="approved", cancelled_at=None, cancelled_by=None, cancel_reason=None))
    api_db.commit()


def test_withdrawal_rules(api, api_db, monkeypatch):
    seller, *_ = sold_listing(api_db, "es-ban-5@x.vn", "es-mua-5@x.vn")
    save_bank(api_db, seller)
    with pytest.raises(HTTPException) as e:  # sự kiện chưa diễn → chưa có gì để rút
        resale_payouts.request(api_db, seller, {"amount": 50000})
    assert e.value.status_code == 409 and e.value.detail == resale_payouts.NOT_ENOUGH
    api_db.rollback()
    after_event(monkeypatch)
    avail = resale_payouts.balance(api_db, seller.id)["available"]
    with pytest.raises(HTTPException) as e:
        resale_payouts.request(api_db, seller, {"amount": 49999})
    assert e.value.status_code == 400
    api_db.rollback()
    w = resale_payouts.request(api_db, seller, {"amount": 50000})
    api_db.commit()
    assert resale_payouts.balance(api_db, seller.id)["available"] == avail - 50000  # khoản chờ duyệt đã trừ
    with pytest.raises(HTTPException) as e:
        resale_payouts.request(api_db, seller, {"amount": avail})  # vượt phần còn lại
    assert e.value.status_code == 409
    api_db.rollback()
    admin = make_customer(api_db, "es-admin-1@x.vn")
    resale_payouts.decide(api_db, admin, w.id, "rejected", "Sai số tài khoản")
    api_db.commit()
    assert resale_payouts.balance(api_db, seller.id)["available"] == avail  # từ chối → tiền trả về số dư
    w2 = resale_payouts.request(api_db, seller, {"amount": 50000})
    api_db.commit()
    resale_payouts.decide(api_db, admin, w2.id, "paid", None)
    api_db.commit()
    bal = resale_payouts.balance(api_db, seller.id)
    assert bal["paid"] == 50000 and bal["available"] == avail - 50000


def test_two_withdrawals_cannot_overdraw(api, api_db, engine, monkeypatch):
    seller, *_ = sold_listing(api_db, "es-ban-6@x.vn", "es-mua-6@x.vn")
    save_bank(api_db, seller)
    after_event(monkeypatch)
    avail = resale_payouts.balance(api_db, seller.id)["available"]
    amount, uid = avail * 6 // 10, seller.id  # hai yêu cầu 60% số dư: chỉ một yêu cầu được qua

    def ask(s: Session):
        return resale_payouts.request(s, s.get(User, uid), {"amount": amount}).id

    outs = race(engine, ask, ask, module=resale_payouts, hold=HOLD, monkeypatch=monkeypatch)
    _win, lose = winner_loser(outs)
    assert lose.value == 409 and lose.detail == resale_payouts.NOT_ENOUGH
    assert lose.elapsed >= HOLD - 0.05, f"bên thua không bị chặn ở khoá dòng ({lose.elapsed:.3f}s)"
    with Session(engine) as s:
        assert s.scalar(select(ResaleWithdrawal.id).where(ResaleWithdrawal.user_id == uid).limit(2)) is not None
        assert len(s.scalars(select(ResaleWithdrawal.id).where(ResaleWithdrawal.user_id == uid)).all()) == 1


def test_decide_twice_409(api, api_db, monkeypatch):
    seller, *_ = sold_listing(api_db, "es-ban-7@x.vn", "es-mua-7@x.vn")
    save_bank(api_db, seller)
    after_event(monkeypatch)
    w = resale_payouts.request(api_db, seller, {"amount": 50000})
    api_db.commit()
    admin = make_customer(api_db, "es-admin-2@x.vn")
    resale_payouts.decide(api_db, admin, w.id, "paid", None)
    api_db.commit()
    with pytest.raises(HTTPException) as e:
        resale_payouts.decide(api_db, admin, w.id, "rejected", "Nhầm lẫn lần hai")
    assert e.value.status_code == 409 and e.value.detail == resale_payouts.ALREADY_DONE
    api_db.rollback()


def test_http_earnings_withdraw_and_admin(c, api, api_db, auth_db, monkeypatch):
    seller, *_ = sold_listing(api_db, "es-ban-8@x.vn", "es-mua-8@x.vn")
    save_bank(api_db, seller)
    net = resale_payouts.balance(api_db, seller.id)["held"]
    login(c, seller.email)
    r = c.get("/api/resale/earnings")
    assert r.status_code == 200 and r.json()["balance"]["held"] == net and r.json()["ledger"][0]["status"] == "held"
    assert c.get("/api/resale/mine").json()["balance"]["held"] == net
    assert c.post("/api/resale/withdrawals", json={"amount": 50000}).status_code == 409  # chưa diễn xong
    after_event(monkeypatch)
    r = with_code(lambda body: c.post("/api/resale/withdrawals", json=body), {"amount": 50000})
    assert r.status_code == 201 and r.json()["balance"]["pending"] == 50000
    wid = r.json()["withdrawal"]["id"]
    assert c.get("/api/admin/resale-withdrawals").status_code == 403  # người bán không phải Admin
    admin = make_customer(api_db, "es-admin-3@x.vn")
    admin.role = "admin"
    api_db.commit()
    login(c, admin.email)
    rows = c.get("/api/admin/resale-withdrawals").json()["withdrawals"]
    mine = [w for w in rows if w["id"] == wid]  # các test trước còn để lại yêu cầu của người khác
    assert len(mine) == 1 and mine[0]["userId"] == seller.id and mine[0]["userAvailable"] == net - 50000
    # QR điền sẵn cho Admin: mã RB… để không lẫn với RT… của Ban tổ chức (hai bảng trùng số id)
    memo = f"RB{wid:06d}"
    assert mine[0]["code"] == f"RB-{wid:06d}" and mine[0]["covered"] is True
    assert mine[0]["userBalance"]["settled"] == net and mine[0]["userBalance"]["pending"] == 50000
    assert mine[0]["transfer"] == {"memo": memo, "qr": payments.vietqr(payout_accounts.bin_of(BANK["bankName"]), BANK["accountNo"], 50000, memo)}
    api_db.get(ResaleWithdrawal, wid).bank_name = "Ngân hàng lạ"
    api_db.commit()
    assert [w for w in c.get("/api/admin/resale-withdrawals").json()["withdrawals"] if w["id"] == wid][0]["transfer"]["qr"] is None
    d = c.post(f"/api/admin/resale-withdrawals/{wid}/decide", json={"decision": "paid"})
    assert d.status_code == 200 and d.json()["withdrawal"]["status"] == "paid"
    assert c.post(f"/api/admin/resale-withdrawals/{wid}/decide", json={"decision": "paid"}).status_code == 409
