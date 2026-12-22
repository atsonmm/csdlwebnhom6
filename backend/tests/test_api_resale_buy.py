"""Chợ vé bán lại — mua lại (POST /api/resale/listings/{id}/buy): đơn kind 'resale', vé mã mới, vé cũ hết hiệu lực"""
from sqlalchemy import select

from app.config.rules import RESALE_FEE_PCT
from app.models.catalog import Show
from app.models.resale import ResaleListing
from app.models.sales import Order, SeatHold, Ticket, TierStock
from tests.booking_helpers import event_id, login, make_customer
from tests.resale_helpers import BUYER, LIST_EVENT, SEAT_EVENT, buy, buy_seats, face_price, future_show

URL = "/api/resale/listings"


def list_as(c, email, codes, price, allow_partial=True):
    login(c, email)
    r = c.post(URL, json={"ticketCodes": codes, "price": price, "allowPartial": allow_partial})
    assert r.status_code == 201, r.text
    return r.json()["listing"]


def buy_listing(c, lid, **body):
    """Mua lại = giữ chỗ (POST /hold) rồi thanh toán (POST /orders/{id}/confirm), như luồng đặt vé thường.
    Lỗi ở bước giữ chỗ → trả luôn response đó; thành công → response của /confirm (200 {order})."""
    pick = {k: v for k, v in body.items() if k in ("qty", "seatIds")}
    pay = {k: v for k, v in body.items() if k not in ("qty", "seatIds")}
    r = c.post(f"{URL}/{lid}/hold", json=pick)
    if r.status_code != 201:
        return r
    return c.post(f"/api/orders/{r.json()['hold']['id']}/confirm", json={"method": "qr", "buyer": BUYER} | pay)


def stock(db, slug, show, tier):
    db.expire_all()
    return db.get(TierStock, (event_id(db, slug), show, tier)).sold


def test_buy_whole_listing(c, logged_customer, api_db):
    seller = make_customer(api_db, "nguoi-ban@x.vn")
    _o, codes = buy(api_db, seller, n=2)
    show = future_show(api_db, LIST_EVENT)
    sold_before = stock(api_db, LIST_EVENT, show, "thuong")
    lst = list_as(c, "nguoi-ban@x.vn", codes, 150000, allow_partial=False)
    login(c, "khach@x.vn")
    r = buy_listing(c, lst["id"])
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    assert order["kind"] == "resale" and order["total"] == 300000 and order["discount"] == 0
    new_codes = [t["code"] for t in order["tickets"]]
    assert len(new_codes) == 2 and not set(new_codes) & set(codes)
    assert all(t["price"] == face_price(api_db, codes[0]) for t in order["tickets"])  # vé in giá gốc
    api_db.expire_all()
    assert all(api_db.get(Ticket, code).transferred_at is not None for code in codes)
    assert api_db.get(ResaleListing, lst["id"]).status == "sold"
    assert stock(api_db, LIST_EVENT, show, "thuong") == sold_before  # kho không đổi
    login(c, "nguoi-ban@x.vn")
    mine = c.get("/api/resale/mine").json()
    net = 150000 - 150000 * RESALE_FEE_PCT // 100  # người bán trả phí, người mua vẫn trả đủ giá tin
    assert mine["earnedTotal"] == 2 * net and mine["listings"][0]["soldQty"] == 2
    assert mine["listings"][0]["feePct"] == RESALE_FEE_PCT and mine["listings"][0]["netPrice"] == net


def test_buy_partial_qty(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-le@x.vn")
    _o, codes = buy(api_db, seller, n=3)
    lst = list_as(c, "ban-le@x.vn", codes, 120000)
    login(c, "khach@x.vn")
    r = buy_listing(c, lst["id"], qty=1)
    assert r.status_code == 200, r.text
    assert len(r.json()["order"]["tickets"]) == 1 and r.json()["order"]["total"] == 120000
    api_db.expire_all()
    assert api_db.get(ResaleListing, lst["id"]).status == "listed"
    assert sum(api_db.get(Ticket, code).transferred_at is not None for code in codes) == 1
    assert buy_listing(c, lst["id"], qty=3).json() == {"error": "Tin chỉ còn 2 vé"}


def test_buy_partial_specific_seats(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-ghe@x.vn")
    _o, codes, seats = buy_seats(api_db, seller, n=2)
    lst = list_as(c, "ban-ghe@x.vn", codes, 100000)
    assert {s["id"] for s in lst["seats"]} == set(seats)
    login(c, "khach@x.vn")
    r = buy_listing(c, lst["id"], seatIds=[seats[1]])
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    assert len(order["tickets"]) == 1
    api_db.expire_all()
    new = api_db.get(Ticket, order["tickets"][0]["code"])
    assert new.seat_id == seats[1]
    hold = api_db.get(SeatHold, (event_id(api_db, SEAT_EVENT), future_show(api_db, SEAT_EVENT), seats[1]))
    assert hold.order_id == order["id"]  # ghế chuyển sang đơn của người mua
    assert buy_listing(c, lst["id"], seatIds=[seats[1]]).status_code == 409  # ghế đó đã bán


def test_partial_not_allowed_400(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-ca-tin@x.vn")
    _o, codes = buy(api_db, seller, n=2)
    lst = list_as(c, "ban-ca-tin@x.vn", codes, 100000, allow_partial=False)
    login(c, "khach@x.vn")
    r = buy_listing(c, lst["id"], qty=1)
    assert r.status_code == 400 and r.json() == {"error": "Tin này chỉ bán cả 2 vé"}


def test_buy_own_listing_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=1)
    lst = list_as(c, "khach@x.vn", codes, 100000)
    r = buy_listing(c, lst["id"])
    assert r.status_code == 400 and r.json() == {"error": "Không thể mua tin của chính bạn"}


def test_buy_cancelled_listing_409(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-go@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    lst = list_as(c, "ban-go@x.vn", codes, 100000)
    assert c.request("DELETE", f"{URL}/{lst['id']}", json={}).status_code == 200
    login(c, "khach@x.vn")
    r = buy_listing(c, lst["id"])
    assert r.status_code == 409 and r.json() == {"error": "Vé vừa được người khác mua hoặc tin đã đóng"}
    assert buy_listing(c, "RSL999999999").status_code == 404


def test_buy_validates_buyer_and_method(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-sai@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    lst = list_as(c, "ban-sai@x.vn", codes, 100000)
    login(c, "khach@x.vn")
    assert buy_listing(c, lst["id"], method="bitcoin").json() == {"error": "Phương thức thanh toán không hợp lệ"}
    assert buy_listing(c, lst["id"], buyer=BUYER | {"email": "sai"}).json() == {"error": "Email nhận vé không hợp lệ"}


def test_show_started_listing_closed(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-tre@x.vn")
    show = future_show(api_db, LIST_EVENT, 1)
    _o, codes = buy(api_db, seller, n=1, show=show)
    lst = list_as(c, "ban-tre@x.vn", codes, 100000)
    eid = event_id(api_db, LIST_EVENT)
    row = api_db.get(Show, (eid, show))
    old, row.starts_at = row.starts_at, row.starts_at.replace(year=2020)
    api_db.commit()
    try:
        login(c, "khach@x.vn")
        r = buy_listing(c, lst["id"])
        assert r.status_code == 409 and r.json() == {"error": "Suất diễn đã bắt đầu, tin bán lại đã đóng"}
    finally:
        row.starts_at = old
        api_db.commit()


def test_relist_bought_ticket_cap_is_face_price(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-chuoi@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    face = face_price(api_db, codes[0])
    lst = list_as(c, "ban-chuoi@x.vn", codes, 50000)
    login(c, "khach@x.vn")
    new_code = buy_listing(c, lst["id"]).json()["order"]["tickets"][0]["code"]
    r = c.post(URL, json={"ticketCodes": [new_code], "price": face + 1000, "allowPartial": True})
    assert r.status_code == 400  # trần vẫn là giá gốc, không phải 50.000 người này đã trả
    assert c.post(URL, json={"ticketCodes": [new_code], "price": face, "allowPartial": True}).status_code == 201
    login(c, "ban-chuoi@x.vn")
    r = c.post(URL, json={"ticketCodes": codes, "price": 40000, "allowPartial": True})
    assert r.json() == {"error": "Vé đã được bán lại cho người khác"}  # vé cũ hết hiệu lực


def test_my_orders_shows_resale_kind(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-don@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    lst = list_as(c, "ban-don@x.vn", codes, 100000)
    login(c, "khach@x.vn")
    oid = buy_listing(c, lst["id"]).json()["order"]["id"]
    orders = {o["id"]: o for o in c.get("/api/orders").json()["orders"]}
    assert orders[oid]["kind"] == "resale"
    assert api_db.scalar(select(Order.kind).where(Order.id == oid)) == "resale"
