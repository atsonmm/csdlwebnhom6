"""Chống phe vé (spec 2026-11-11-one-tier-per-order): một đơn chỉ một hạng vé; mỗi tài khoản / suất / hạng giữ tối đa
max_per_order vé, tính trên mọi đơn đã trả (đơn gốc VÀ vé mua lại ở chợ, từ 2026-11-22), trừ vé đã bán đi"""
import pytest
from fastapi import HTTPException
from sqlalchemy import select, update

from app.models.catalog import TicketTier
from app.models.sales import Order, Ticket
from app.services import booking, resale
from tests.booking_helpers import event_id, insert_order, login, make_customer
from tests.resale_helpers import BUYER, LIST_EVENT, SEAT_EVENT, future_show
from tests.test_api_venue_maps_builder import _approved_mixed_event, _order

ORDERS = "/api/orders"


def body(slug, show, items=None, seats=None):
    b = {"slug": slug, "showId": show, "buyer": BUYER, "method": "qr"}
    if items is not None:
        b["items"] = [{"tierId": t, "qty": q} for t, q in items]
    if seats is not None:
        b["seats"] = seats
    return b


def quota_msg(held, name, cap):
    return f"Bạn đã có {held} vé {name} cho suất này — tối đa {cap} vé mỗi tài khoản"


def cap_of(db, slug, tier):
    return db.get(TicketTier, (event_id(db, slug), tier)).max_per_order


def test_two_tiers_one_order_400(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    r = c.post(ORDERS, json=body(LIST_EVENT, show, items=[("vip", 1), ("thuong", 1)]))
    assert r.status_code == 400 and r.json() == {"error": booking.ONE_TIER}


def test_mixed_items_and_seats_400(c, logged_organizer, api_db, auth_db):
    _eid, slug = _approved_mixed_event(c, api_db)
    show = c.get(f"/api/events/{slug}").json()["shows"][0]["id"]
    buyer = make_customer(api_db, "khach-gop-1hang@x.vn")
    login(c, buyer.email)
    r = c.post(ORDERS, json=_order(slug, show, buyer.email, items=[{"tierId": "ga-trai", "qty": 1}], seats=["khoi-a-A1"]))
    assert r.status_code == 400 and r.json() == {"error": booking.ONE_TIER}


def test_seated_tier_max_per_order(c, logged_customer, api_db):
    eid = event_id(api_db, SEAT_EVENT)
    api_db.execute(update(TicketTier).where(TicketTier.event_id == eid, TicketTier.id == "thuong").values(max_per_order=2))
    api_db.commit()
    try:
        seats = c.get(f"/api/events/{SEAT_EVENT}").json()
        show = future_show(api_db, SEAT_EVENT)
        avail = set(c.get(f"/api/events/{SEAT_EVENT}/availability", params={"show": show}).json()["unavailableSeats"])
        from app.models.catalog import Event, MapSeat
        ev = api_db.get(Event, eid)
        free = [s for s in api_db.scalars(select(MapSeat.id).where(MapSeat.map_id == ev.map_id, MapSeat.group_id == "thuong")
                                          .order_by(MapSeat.sort_order)) if s not in avail][:3]
        name = api_db.get(TicketTier, (eid, "thuong")).name
        r = c.post(ORDERS, json=body(SEAT_EVENT, show, seats=free))
        assert r.status_code == 400 and r.json() == {"error": f"{name}: tối đa 2 vé mỗi đơn"}
        assert seats  # chi tiết sự kiện vẫn đọc được
    finally:
        api_db.execute(update(TicketTier).where(TicketTier.event_id == eid, TicketTier.id == "thuong").values(max_per_order=10))
        api_db.commit()


def test_second_order_over_quota_409(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT, 1)
    cap = cap_of(api_db, LIST_EVENT, "thuong")
    assert c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", cap - 1)])).status_code == 201
    r = c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", 2)]))
    name = api_db.get(TicketTier, (event_id(api_db, LIST_EVENT), "thuong")).name
    assert r.status_code == 409 and r.json() == {"error": quota_msg(cap - 1, name, cap)}
    assert c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", 1)])).status_code == 201


def test_refunded_not_counted(c, api, api_db):
    user = make_customer(api_db, "hoan-khong-tinh@x.vn")
    show = future_show(api_db, LIST_EVENT)
    cap = cap_of(api_db, LIST_EVENT, "vip")
    o = insert_order(api_db, user, LIST_EVENT, show, items=[("vip", cap)])
    o.status = "refunded"
    api_db.commit()
    login(c, user.email)
    assert c.post(ORDERS, json=body(LIST_EVENT, show, items=[("vip", cap)])).status_code == 201


def test_resold_tickets_free_quota(c, api, api_db):
    seller = make_customer(api_db, "ban-roi-mua-tiep@x.vn")
    other = make_customer(api_db, "mua-cua-nguoi-ban@x.vn")
    show = future_show(api_db, LIST_EVENT)
    cap = cap_of(api_db, LIST_EVENT, "thuong")
    o = insert_order(api_db, seller, LIST_EVENT, show, items=[("thuong", cap)])
    api_db.commit()
    codes = list(api_db.scalars(select(Ticket.code).where(Ticket.order_id == o.id).order_by(Ticket.code)))
    lst = resale.create_listing(api_db, seller, codes[:2], 100000, True)
    api_db.commit()
    resale.buy(api_db, other, lst.id, None, None, "qr", BUYER)
    api_db.commit()
    login(c, seller.email)
    assert c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", 3)])).status_code == 409
    assert c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", 2)])).status_code == 201


def _resold_to(db, seller, buyer, show, n):
    """seller mua n vé gốc rồi bán hết cho buyer ở chợ → vé của buyer là đơn 'resale'"""
    o = insert_order(db, seller, LIST_EVENT, show, items=[("thuong", n)])
    db.commit()
    codes = list(db.scalars(select(Ticket.code).where(Ticket.order_id == o.id)))
    lst = resale.create_listing(db, seller, codes, 100000, True)
    db.commit()
    resale.buy(db, buyer, lst.id, None, None, "qr", BUYER)
    db.commit()


def test_resale_purchase_counts_toward_cap(c, api, api_db):
    """2026-11-22: vé mua ở chợ tính vào hạn mức → không mua hết hạn mức ở chợ rồi mua thêm đủ hạn mức từ BTC"""
    seller = make_customer(api_db, "nguoi-ban-x@x.vn")
    buyer = make_customer(api_db, "mua-lai-roi-mua-goc@x.vn")
    show = future_show(api_db, LIST_EVENT)
    cap = cap_of(api_db, LIST_EVENT, "thuong")
    _resold_to(api_db, seller, buyer, show, 2)
    assert booking.held_by_tier(api_db, buyer.id, event_id(api_db, LIST_EVENT), show) == {"thuong": 2}
    login(c, buyer.email)
    r = c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", cap)]))
    assert r.status_code == 409 and r.json()["error"].startswith("Bạn đã có 2 vé")
    assert c.post(ORDERS, json=body(LIST_EVENT, show, items=[("thuong", cap - 2)])).status_code == 201
    # người bán đã bán đi → không còn giữ gì
    assert booking.held_by_tier(api_db, seller.id, event_id(api_db, LIST_EVENT), show) == {}


def test_resale_buy_over_cap_409(api, api_db):
    seller = make_customer(api_db, "ban-vuot-han-muc@x.vn")
    buyer = make_customer(api_db, "mua-vuot-han-muc@x.vn")
    show = future_show(api_db, LIST_EVENT)
    cap = cap_of(api_db, LIST_EVENT, "thuong")
    insert_order(api_db, buyer, LIST_EVENT, show, items=[("thuong", cap - 1)])  # đã giữ cap-1 vé gốc
    o = insert_order(api_db, seller, LIST_EVENT, show, items=[("thuong", 2)])
    api_db.commit()
    codes = list(api_db.scalars(select(Ticket.code).where(Ticket.order_id == o.id)))
    lst = resale.create_listing(api_db, seller, codes, 100000, True)
    api_db.commit()
    with pytest.raises(HTTPException) as e:
        resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
    assert e.value.status_code == 409 and e.value.detail.startswith(f"Bạn đã có {cap - 1} vé")
    api_db.rollback()
    resale.buy(api_db, buyer, lst.id, 1, None, "qr", BUYER)  # mua lẻ 1 vé thì vừa đủ hạn mức
    api_db.commit()


def test_quota_per_show_and_tier(c, api, api_db):
    user = make_customer(api_db, "han-muc-rieng@x.vn")
    s0, s1 = future_show(api_db, LIST_EVENT, 0), future_show(api_db, LIST_EVENT, 1)
    cap = cap_of(api_db, LIST_EVENT, "vip")
    insert_order(api_db, user, LIST_EVENT, s0, items=[("vip", cap)])
    api_db.commit()
    login(c, user.email)
    assert c.post(ORDERS, json=body(LIST_EVENT, s0, items=[("vip", 1)])).status_code == 409
    assert c.post(ORDERS, json=body(LIST_EVENT, s1, items=[("vip", 1)])).status_code == 201  # suất khác
    assert c.post(ORDERS, json=body(LIST_EVENT, s0, items=[("thuong", 1)])).status_code == 201  # hạng khác
    held = booking.held_by_tier(api_db, user.id, event_id(api_db, LIST_EVENT), s0)
    assert held == {"vip": cap, "thuong": 1}
    assert api_db.scalar(select(Order.id).where(Order.user_id == user.id, Order.status != "paid")) is None
