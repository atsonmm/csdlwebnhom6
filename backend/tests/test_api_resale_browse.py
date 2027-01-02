"""Chợ vé bán lại — trang công khai GET /api/events/{slug}/resale, resaleCount thật, Vé của tôi, soát vé ở cổng"""
from sqlalchemy import select, update

from app.models.catalog import Event, Show
from app.models.users import Organizer
from tests.booking_helpers import event_id, login, make_customer
from tests.resale_helpers import LIST_EVENT, buy, future_show
from tests.test_api_resale_buy import buy_listing

URL = "/api/resale/listings"


def list_as(c, email, codes, price, allow_partial=True):
    login(c, email)
    r = c.post(URL, json={"ticketCodes": codes, "price": price, "allowPartial": allow_partial})
    assert r.status_code == 201, r.text
    return r.json()["listing"]


def browse(c, **params):
    r = c.get(f"/api/events/{LIST_EVENT}/resale", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def test_browse_filters_and_sorts(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-xem@x.vn")
    _o, cheap = buy(api_db, seller, tier="thuong", n=2)
    _o, vip = buy(api_db, seller, tier="vip", n=1)
    _o, later = buy(api_db, seller, tier="thuong", n=1, show=future_show(api_db, LIST_EVENT, 1))
    a = list_as(c, "ban-xem@x.vn", cheap, 60000)
    b = list_as(c, "ban-xem@x.vn", vip, 120000, allow_partial=False)
    d = list_as(c, "ban-xem@x.vn", later, 50000)
    login(c, "khach@x.vn")

    body = browse(c)
    assert body["event"]["slug"] == LIST_EVENT and {s["id"] for s in body["shows"]} >= {a["showId"], d["showId"]}
    first_show = [x["id"] for x in browse(c, show=a["showId"])["listings"]]
    assert first_show == [a["id"], b["id"]]  # giá tăng dần, chỉ suất đã chọn
    assert [x["id"] for x in browse(c, show=a["showId"], sort="price_desc")["listings"]] == [b["id"], a["id"]]
    assert [x["id"] for x in browse(c, show=a["showId"], tier="vip")["listings"]] == [b["id"]]
    assert [x["id"] for x in browse(c, show=a["showId"], partial=1)["listings"]] == [a["id"]]
    assert {t["id"] for t in browse(c, show=a["showId"])["tiers"]} == {"thuong", "vip"}
    card = browse(c, show=a["showId"])["listings"][0]
    assert card["mine"] is False and card["price"] == 60000 and card["originalPrice"] > 60000
    assert all(code not in str(body) for code in cheap + vip + later)  # không lộ mã vé


def test_discount_pct(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-pct@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    from tests.resale_helpers import face_price

    face = face_price(api_db, codes[0])
    lst = list_as(c, "ban-pct@x.vn", codes, face * 88 // 100)
    assert lst["discountPct"] == round((face - face * 88 // 100) * 100 / face)
    assert browse(c, show=lst["showId"])["listings"][0]["mine"] is True


def test_resale_count_on_event_detail(c, logged_customer, api_db):
    before = c.get(f"/api/events/{LIST_EVENT}").json()["resaleCount"]
    _o, codes = buy(api_db, logged_customer, n=3)
    list_as(c, "khach@x.vn", codes, 50000)
    assert c.get(f"/api/events/{LIST_EVENT}").json()["resaleCount"] == before + 3
    cards = c.get("/api/events", params={"q": "hen anh"}).json()["events"]
    assert next(e for e in cards if e["slug"] == LIST_EVENT)["resaleCount"] == before + 3


def test_expired_listing_hidden(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT, 1)
    _o, codes = buy(api_db, logged_customer, n=1, show=show)
    lst = list_as(c, "khach@x.vn", codes, 50000)
    eid = event_id(api_db, LIST_EVENT)
    row = api_db.get(Show, (eid, show))
    old, row.starts_at = row.starts_at, row.starts_at.replace(year=2020)
    api_db.commit()
    try:
        assert lst["id"] not in [x["id"] for x in browse(c)["listings"]]
        mine = c.get("/api/resale/mine").json()["listings"]
        assert next(x for x in mine if x["id"] == lst["id"])["status"] == "closed"
    finally:
        row.starts_at = old
        api_db.commit()


def test_my_orders_marks_listed_and_transferred(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=2)
    lst = list_as(c, "khach@x.vn", codes[:1], 50000)
    orders = c.get("/api/orders").json()["orders"]
    tickets = {t["code"]: t for o in orders for t in o["tickets"]}
    assert tickets[codes[0]]["resale"] == {"status": "listed", "listingId": lst["id"], "price": 50000}
    assert tickets[codes[1]]["resale"] is None and tickets[codes[1]]["transferredAt"] is None
    make_customer(api_db, "mua-ve-toi@x.vn")
    login(c, "mua-ve-toi@x.vn")
    assert buy_listing(c, lst["id"]).status_code == 200
    login(c, "khach@x.vn")
    tickets = {t["code"]: t for o in c.get("/api/orders").json()["orders"] for t in o["tickets"]}
    assert tickets[codes[0]]["transferredAt"] is not None
    assert tickets[codes[0]]["resale"] == {"status": "sold", "listingId": lst["id"], "price": 50000}


# ---------------------------------------------------------------- soát vé ở cổng
def _organizer_of(api_db, c, slug):
    """Biến tài khoản thử thành Ban tổ chức của sự kiện catalog (tạm thời) để gọi API soát vé"""
    u = make_customer(api_db, "btc-soat@x.vn")
    u.role = "organizer"
    api_db.add(Organizer(user_id=u.id, org_name="BTC soát vé thử", phone="0987654321"))
    ev = api_db.get(Event, event_id(api_db, slug))
    old = ev.organizer_id
    ev.organizer_id = u.id
    api_db.commit()
    login(c, "btc-soat@x.vn")
    return ev, old


def _checkin(c, code):
    return c.post("/api/organizer/checkin", json={"code": code})


def test_checkin_rules_for_resale(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-cong@x.vn")
    _o, codes = buy(api_db, seller, n=2)
    lst = list_as(c, "ban-cong@x.vn", codes[:1], 50000)
    make_customer(api_db, "mua-cong@x.vn")
    login(c, "mua-cong@x.vn")
    new_code = buy_listing(c, lst["id"]).json()["order"]["tickets"][0]["code"]
    lst2 = list_as(c, "mua-cong@x.vn", [new_code], 60000)  # người mua đăng bán tiếp
    ev, old = _organizer_of(api_db, c, LIST_EVENT)
    try:
        r = _checkin(c, codes[0])
        assert r.status_code == 409 and r.json() == {"error": "Vé đã chuyển nhượng cho người khác"}
        r = _checkin(c, new_code)
        assert r.status_code == 409 and r.json() == {"error": "Vé đang được đăng bán lại"}
        login(c, "mua-cong@x.vn")
        assert c.request("DELETE", f"{URL}/{lst2['id']}", json={}).status_code == 200
        login(c, "btc-soat@x.vn")
        r = _checkin(c, new_code)
        assert r.status_code == 200 and r.json()["result"] == "checked-in"
        assert _checkin(c, codes[1]).json()["result"] == "checked-in"
    finally:
        api_db.execute(update(Event).where(Event.id == ev.id).values(organizer_id=old))
        api_db.commit()


def test_all_resale_events(c, logged_customer, api_db):
    """GET /api/resale/events: gộp theo sự kiện, không cần đăng nhập, bỏ suất đã diễn và vé đang được giữ"""
    def card():
        body = c.get("/api/resale/events")
        assert body.status_code == 200, body.text
        return next((e for e in body.json()["events"] if e["slug"] == LIST_EVENT), None), body.text

    seller = make_customer(api_db, "ban-chung@x.vn")
    near, far = future_show(api_db, LIST_EVENT, 0), future_show(api_db, LIST_EVENT, 1)
    before = card()[0]
    had = before["resaleCount"] if before else 0
    _o, two = buy(api_db, seller, n=2, show=near)
    _o, one = buy(api_db, seller, n=1, show=far)
    lst = list_as(c, "ban-chung@x.vn", two, 20000)
    list_as(c, "ban-chung@x.vn", one, 11000)
    c.post("/api/auth/logout", json={})
    found, text = card()
    assert found["resaleCount"] == had + 3 and found["minPrice"] == 11000
    eid = event_id(api_db, LIST_EVENT)
    assert found["startTime"] == browse(c, show=near)["listings"][0]["startTime"]
    assert all(code not in text for code in two + one)  # không lộ mã vé

    login(c, "khach@x.vn")
    assert c.post(f"{URL}/{lst['id']}/hold", json={"qty": 1}).status_code == 201
    assert card()[0]["resaleCount"] == had + 2

    ev = api_db.get(Event, eid)
    ev.active = False
    api_db.commit()
    try:
        assert card()[0] is None  # sự kiện bị ẩn
    finally:
        ev.active = True
        api_db.commit()
