"""Giữ vé 15 phút (spec 2026-11-11-checkout-hold-questions): hold_order, nhả giữ chỗ, xác nhận đơn.
Gọi thẳng service bằng một Session (CSDL test đã nạp catalog bằng fixture api_db)."""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy import func, select, text, update

from app.models.catalog import Event, MapSeat
from app.models.sales import Order, SeatHold, Ticket, TierStock
from app.schemas.booking import OrderIn
from app.services import booking
from tests.booking_helpers import event_id, make_customer
from tests.resale_helpers import LIST_EVENT, SEAT_EVENT, future_show

PAST = lambda: datetime.now(timezone.utc) - timedelta(minutes=1)  # noqa: E731


@pytest.fixture(autouse=True)
def clean(api, api_db):
    """Mỗi test: kho về sold = 0, xoá đơn của khách thử (cascade dòng đơn, vé, ghế giữ)"""
    yield
    api_db.rollback()
    api_db.execute(text("DELETE FROM orders WHERE buyer_email IS NULL OR user_id IN "
                        "(SELECT id FROM users WHERE email LIKE '%@hold.test')"))
    api_db.execute(text("UPDATE tier_stock SET sold = 0"))
    api_db.commit()


def body(slug, show, items=None, seats=None) -> OrderIn:
    b = OrderIn(slug=slug, showId=show)
    if items is not None:
        b.items = [{"tierId": t, "qty": q} for t, q in items]
    if seats is not None:
        b.seats = seats
    return b


def sold(db, slug, show, tier) -> int:
    db.expire_all()
    return db.get(TierStock, (event_id(db, slug), show, tier)).sold


def free_seats(db, n: int, tier: str = "thuong") -> list[str]:
    ev = db.get(Event, event_id(db, SEAT_EVENT))
    show = future_show(db, SEAT_EVENT)
    held = select(SeatHold.seat_id).where(SeatHold.event_id == ev.id, SeatHold.show_id == show)
    return list(db.scalars(select(MapSeat.id).where(MapSeat.map_id == ev.map_id, MapSeat.group_id == tier,
                                                    MapSeat.id.not_in(held)).order_by(MapSeat.sort_order).limit(n)))


def expire_now(db, order_id: str) -> None:
    db.execute(update(Order).where(Order.id == order_id).values(expires_at=PAST()))
    db.commit()


def test_hold_takes_stock_and_makes_no_tickets(api_db):
    user = make_customer(api_db, "giu1@hold.test")
    show = future_show(api_db, LIST_EVENT)
    order = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 2)]))
    api_db.commit()
    assert order.status == "pending" and order.buyer_email is None and order.method is None
    left = (order.expires_at - datetime.now(timezone.utc)).total_seconds()
    assert 14 * 60 + 50 < left <= 15 * 60 + 5
    assert sold(api_db, LIST_EVENT, show, "thuong") == 2
    assert api_db.scalar(select(func.count()).select_from(Ticket).where(Ticket.order_id == order.id)) == 0


def test_hold_seats_blocks_other_user(api_db):
    a, b = make_customer(api_db, "ghe-a@hold.test"), make_customer(api_db, "ghe-b@hold.test")
    show = future_show(api_db, SEAT_EVENT)
    seats = free_seats(api_db, 2)
    booking.hold_order(api_db, a, body(SEAT_EVENT, show, seats=seats))
    api_db.commit()
    with pytest.raises(HTTPException) as e:
        booking.hold_order(api_db, b, body(SEAT_EVENT, show, seats=seats[:1]))
    assert e.value.status_code == 409 and "vừa có người mua" in e.value.detail
    api_db.rollback()


def test_release_expired_restores_stock_once(api_db):
    user = make_customer(api_db, "het-han@hold.test")
    show = future_show(api_db, LIST_EVENT)
    order = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 3)]))
    api_db.commit()
    assert booking.release_expired(api_db) == []  # chưa hết hạn
    expire_now(api_db, order.id)
    assert booking.release_expired(api_db) == [order.id]
    api_db.commit()
    assert sold(api_db, LIST_EVENT, show, "thuong") == 0
    assert booking.release_expired(api_db) == []  # lần hai: không hoàn kho thêm lần nữa
    api_db.commit()
    assert sold(api_db, LIST_EVENT, show, "thuong") == 0
    api_db.expire_all()
    assert api_db.get(Order, order.id).status == "expired"


def test_release_expired_frees_seats(api_db):
    user = make_customer(api_db, "het-han-ghe@hold.test")
    show = future_show(api_db, SEAT_EVENT)
    seats = free_seats(api_db, 2)
    order = booking.hold_order(api_db, user, body(SEAT_EVENT, show, seats=seats))
    api_db.commit()
    expire_now(api_db, order.id)
    booking.release_expired(api_db, event_id=order.event_id, show_id=show)
    api_db.commit()
    assert api_db.scalar(select(func.count()).select_from(SeatHold).where(SeatHold.order_id == order.id)) == 0
    assert set(free_seats(api_db, 2)) == set(seats)


def test_cancel_hold_other_user_404(api_db):
    a, b = make_customer(api_db, "chu-don@hold.test"), make_customer(api_db, "nguoi-la@hold.test")
    show = future_show(api_db, LIST_EVENT)
    order = booking.hold_order(api_db, a, body(LIST_EVENT, show, items=[("thuong", 1)]))
    api_db.commit()
    with pytest.raises(HTTPException) as e:
        booking.cancel_hold(api_db, b, order.id)
    assert e.value.status_code == 404
    api_db.rollback()
    booking.cancel_hold(api_db, a, order.id)
    api_db.commit()
    assert sold(api_db, LIST_EVENT, show, "thuong") == 0
    with pytest.raises(HTTPException) as again:  # đã nhả rồi → không còn đơn đang giữ
        booking.cancel_hold(api_db, a, order.id)
    assert again.value.status_code == 404
    api_db.rollback()


def test_new_hold_replaces_old_hold_same_show(api_db):
    user = make_customer(api_db, "hai-lan@hold.test")
    show = future_show(api_db, LIST_EVENT)
    first = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 2)]))
    api_db.commit()
    second = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 1)]))
    api_db.commit()
    api_db.expire_all()
    assert api_db.get(Order, first.id).status == "expired" and api_db.get(Order, second.id).status == "pending"
    assert sold(api_db, LIST_EVENT, show, "thuong") == 1  # chỉ còn phần của đơn mới


# ------------------------------------------------------------------ xác nhận đơn giữ chỗ
BUYER = {"name": "Người Nhận", "email": "nhan@hold.test", "phone": "0912345678"}


def _held(db, email: str, qty: int = 2, tier: str = "thuong"):
    user = make_customer(db, email)
    show = future_show(db, LIST_EVENT)
    order = booking.hold_order(db, user, body(LIST_EVENT, show, items=[(tier, qty)]))
    db.commit()
    return user, show, order


def test_confirm_creates_tickets_and_marks_paid(api_db):
    user, show, held = _held(api_db, "xacnhan@hold.test")
    order = booking.confirm_order(api_db, user, held.id, buyer=BUYER, method="qr", coupon=None)
    api_db.commit()
    assert order.status == "paid" and order.buyer_email == "nhan@hold.test" and order.method == "qr"
    assert order.total == order.subtotal and order.discount == 0
    codes = api_db.scalars(select(Ticket.code).where(Ticket.order_id == order.id)).all()
    assert len(codes) == 2 and len(set(codes)) == 2
    assert sold(api_db, LIST_EVENT, show, "thuong") == 2  # kho đã trừ lúc giữ, xác nhận không trừ lần nữa


def test_confirm_expired_returns_409_then_release_restores_once(api_db):
    user, show, held = _held(api_db, "xacnhan-muon@hold.test", qty=3)
    expire_now(api_db, held.id)
    with pytest.raises(HTTPException) as e:
        booking.confirm_order(api_db, user, held.id, buyer=BUYER, method="qr", coupon=None)
    assert e.value.status_code == 409 and e.value.detail == booking.HOLD_GONE
    api_db.rollback()
    assert api_db.get(Order, held.id).status == "pending"  # confirm thất bại không đổi gì
    assert booking.release_expired(api_db) == [held.id]
    api_db.commit()
    assert sold(api_db, LIST_EVENT, show, "thuong") == 0
    assert booking.release_expired(api_db) == []


def test_confirm_applies_coupon_and_recomputes_total(api_db):
    from app.models.sales import Coupon

    api_db.add(Coupon(code="HOLDTEST", amount=5000, min_order=0, active=True))
    api_db.commit()
    try:
        user, _show, held = _held(api_db, "magiam@hold.test")
        order = booking.confirm_order(api_db, user, held.id, buyer=BUYER, method="wallet", coupon="holdtest")
        api_db.commit()
        assert order.coupon_code == "HOLDTEST" and order.discount == 5000 and order.total == order.subtotal - 5000
    finally:
        api_db.execute(text("DELETE FROM orders WHERE coupon_code = 'HOLDTEST'"))
        api_db.execute(text("DELETE FROM coupons WHERE code = 'HOLDTEST'"))
        api_db.commit()


def test_confirm_bad_phone_rolls_back_to_pending(api_db):
    user, _show, held = _held(api_db, "sai-sdt@hold.test")
    with pytest.raises(HTTPException) as e:
        booking.confirm_order(api_db, user, held.id, buyer=BUYER | {"phone": "123"}, method="qr", coupon=None)
    assert e.value.status_code == 400
    api_db.rollback()
    api_db.expire_all()
    assert api_db.get(Order, held.id).status == "pending"
    assert api_db.scalar(select(func.count()).select_from(Ticket).where(Ticket.order_id == held.id)) == 0


def test_confirm_other_user_404(api_db):
    _user, _show, held = _held(api_db, "chu@hold.test", qty=1)
    other = make_customer(api_db, "ke-la@hold.test")
    with pytest.raises(HTTPException) as e:
        booking.confirm_order(api_db, other, held.id, buyer=BUYER, method="qr", coupon=None)
    assert e.value.status_code == 404
    api_db.rollback()


# ------------------------------------------------------------------ hạn mức tài khoản (đơn giữ chỗ không tự cộng dồn)
def _cap(db) -> int:
    from app.models.catalog import TicketTier

    return db.get(TicketTier, (event_id(db, LIST_EVENT), "thuong")).max_per_order


def test_hold_replacing_itself_never_hits_quota(api_db):
    user = make_customer(api_db, "tu-thay@hold.test")
    show = future_show(api_db, LIST_EVENT)
    cap = _cap(api_db)
    for _ in range(3):  # giữ lại nhiều lần đúng hạn mức: mỗi lần thay đơn cũ, không bao giờ 409
        booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", cap)]))
        api_db.commit()
    assert sold(api_db, LIST_EVENT, show, "thuong") == cap


def test_paid_plus_new_hold_over_quota_409(api_db):
    user, show, held = _held(api_db, "qua-han-muc@hold.test", qty=_cap(api_db) - 1)
    booking.confirm_order(api_db, user, held.id, buyer=BUYER, method="qr", coupon=None)
    api_db.commit()
    with pytest.raises(HTTPException) as e:
        booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 2)]))
    assert e.value.status_code == 409 and e.value.detail.startswith(f"Bạn đã có {_cap(api_db) - 1} vé")
    api_db.rollback()


def test_pending_hold_not_counted_in_held_by_tier(api_db):
    user, show, _held_order = _held(api_db, "chua-tinh@hold.test", qty=3)
    assert booking.held_by_tier(api_db, user.id, event_id(api_db, LIST_EVENT), show) == {}
