"""Chợ vé bán lại — các lỗi tìm được khi review (2026-11-11):
1) đăng bán đúng lúc vé được soát ở cổng (tranh chấp thật 2 kết nối) → chỉ một bên thắng;
   mua lại một vé đã soát → 409, không cấp vé mới cho ghế đã dùng;
2) huỷ sự kiện có vé đã bán lại → mỗi ghế chỉ được hoàn một lần (refund_amount, migration 0017);
3) mua lại khi sự kiện không còn 'approved' → 409."""
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.catalog import Event
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.sales import Order, Ticket
from app.models.users import User
from app.services import checkin, org_events, resale
from tests.booking_helpers import event_id, make_customer
from tests.concurrency import race, winner_loser
from tests.resale_helpers import BUYER, LIST_EVENT, buy, face_price

HOLD = 0.3


def test_list_vs_checkin_race_one_wins(api, api_db, auth_db, engine, monkeypatch):
    seller = make_customer(api_db, "dang-luc-soat@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    api_db.commit()
    # cả hai service gọi chung một móc → bên giành khoá dòng vé trước giữ khoá HOLD giây
    monkeypatch.setattr(checkin, "_after_lock", lambda: resale._after_lock())

    def list_it(s):
        return resale.create_listing(s, s.get(User, seller.id), codes, 100000, True).id

    def scan(s):
        return checkin.check_in(s, None, codes[0])["result"]

    win, lose = winner_loser(race(engine, list_it, scan, module=resale, hold=HOLD, monkeypatch=monkeypatch))
    assert lose.elapsed >= HOLD - 0.05, f"bên thua không bị chặn ở khoá dòng vé ({lose.elapsed:.3f}s)"
    with Session(engine) as s:
        checked = s.get(Ticket, codes[0]).checked_in_at is not None
        listed = s.scalar(select(ResaleListingTicket.listing_id).where(
            ResaleListingTicket.ticket_code == codes[0], ResaleListingTicket.status == "listed"))
        assert checked != (listed is not None)  # đúng một trong hai, không bao giờ vừa soát vừa đăng bán
        if win.value == "checked-in":
            assert lose.value == 400 and "soát" in lose.detail
        else:
            assert lose.value == 409 and lose.detail == checkin.LISTED


def test_buy_checked_in_ticket_409(api, api_db):
    seller = make_customer(api_db, "ban-ve-da-soat@x.vn")
    buyer = make_customer(api_db, "mua-ve-da-soat@x.vn")
    _o, codes = buy(api_db, seller, n=2)
    lst = resale.create_listing(api_db, seller, codes, 100000, True)
    api_db.commit()
    # mô phỏng dữ liệu xấu (vd. sinh ra trước khi có khoá dòng vé): một vé trong tin đã soát
    api_db.execute(update(Ticket).where(Ticket.code == codes[0]).values(checked_in_at=datetime.now(timezone.utc)))
    api_db.commit()
    with pytest.raises(HTTPException) as e:
        resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
    assert e.value.status_code == 409 and e.value.detail == resale.TICKET_USED
    api_db.rollback()
    assert api_db.scalar(select(Order.id).where(Order.user_id == buyer.id)) is None
    assert api_db.get(Ticket, codes[1]).transferred_at is None


def test_buy_when_event_not_approved_409(api, api_db):
    seller = make_customer(api_db, "ban-su-kien-go@x.vn")
    buyer = make_customer(api_db, "mua-su-kien-go@x.vn")
    _o, codes = buy(api_db, seller, n=1, slug=LIST_EVENT)
    lst = resale.create_listing(api_db, seller, codes, 100000, True)
    api_db.commit()
    eid = event_id(api_db, LIST_EVENT)
    api_db.execute(update(Event).where(Event.id == eid).values(status="rejected"))
    api_db.commit()
    try:
        with pytest.raises(HTTPException) as e:
            resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
        assert e.value.status_code == 409 and e.value.detail == resale.EVENT_CLOSED
        api_db.rollback()
    finally:
        api_db.execute(update(Event).where(Event.id == eid).values(status="approved"))
        api_db.commit()


def test_cancel_event_voids_resale_and_refunds_both_in_full(api, api_db):
    """Escrow: người bán mua 3 vé, bán lại 1 → huỷ sự kiện: giao dịch bán lại không thành — đơn gốc hoàn ĐỦ cho người bán,
    đơn mua lại hoàn đủ cho người mua cuối (mỗi người nhận lại đúng số mình đã trả)"""
    seller = make_customer(api_db, "ban-roi-huy@x.vn")
    buyer = make_customer(api_db, "mua-roi-huy@x.vn")
    first, codes = buy(api_db, seller, n=3, slug=LIST_EVENT)
    face = face_price(api_db, codes[0])
    lst = resale.create_listing(api_db, seller, codes[:1], face - 5000, True)
    api_db.commit()
    resold = resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
    api_db.commit()
    first_total, resold_total = first.total, resold.total

    eid = event_id(api_db, LIST_EVENT)
    out = org_events.cancel_event(api_db, None, eid, "Huỷ để kiểm tra hoàn tiền", by="admin")
    api_db.commit()
    api_db.expire_all()
    o1, o2 = api_db.get(Order, first.id), api_db.get(Order, resold.id)
    assert (o1.status, o2.status) == ("refunded", "refunded")
    assert o1.refund_amount == first_total  # người bán chưa được giải ngân → hoàn đủ như chưa từng bán lại
    assert o2.refund_amount == resold_total  # người mua lại nhận lại đúng số đã trả
    others = api_db.scalars(select(Order.refund_amount).where(Order.event_id == eid,
                                                              Order.id.not_in([first.id, resold.id]))).all()
    assert out["refundedAmount"] == o1.refund_amount + o2.refund_amount + sum(others)
    assert api_db.get(ResaleListing, lst.id).status == "sold"
