"""Chợ vé bán lại — giữ chỗ mua lại (POST /api/resale/listings/{id}/hold): đơn 'pending' kind 'resale', vé 'held'"""
from sqlalchemy import select, update

from app.models.resale import ResaleListingTicket
from app.models.sales import Order
from app.models.sales import TierStock
from app.services import resale
from tests.booking_helpers import event_id, login, make_customer
from tests.test_api_hold import expire_now
from tests.resale_helpers import BUYER, LIST_EVENT, buy, future_show
from tests.test_api_resale_buy import list_as
from tests.test_order_limits import cap_of

URL = "/api/resale/listings"


def hold(c, lid, **body):
    return c.post(f"{URL}/{lid}/hold", json=body)


def _listing(c, api_db, n=2, allow_partial=True, email="nguoi-ban@x.vn"):
    seller = make_customer(api_db, email)
    _o, codes = buy(api_db, seller, n=n)
    return list_as(c, email, codes, 150000, allow_partial), codes


def test_hold_makes_pending_resale_order_and_holds_tickets(c, logged_customer, api_db):
    lst, codes = _listing(c, api_db)
    login(c, "khach@x.vn")
    r = hold(c, lst["id"], qty=1)
    assert r.status_code == 201, r.text
    h = r.json()["hold"]
    assert h["status"] == "pending" and h["subtotal"] == 150000 and h["total"] == 150000
    api_db.expire_all()
    order = api_db.get(Order, h["id"])
    assert order.kind == "resale" and order.status == "pending" and order.expires_at is not None
    rows = api_db.scalars(select(ResaleListingTicket).where(ResaleListingTicket.listing_id == lst["id"])).all()
    assert sorted(x.status for x in rows) == ["held", "listed"]
    assert [x.held_order_id for x in rows if x.status == "held"] == [h["id"]]
    assert c.get(f"/api/orders/{h['id']}/hold").status_code == 200  # tải lại trang vẫn tiếp tục được
    login(c, "nguoi-ban@x.vn")
    mine = c.get("/api/resale/mine").json()["listings"][0]
    assert mine["qty"] == 1  # chỉ còn một vé có thể mua


def test_hold_own_listing_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    lst = list_as(c, "khach@x.vn", codes, 100000)
    assert hold(c, lst["id"]).status_code == 400


def test_hold_over_cap_409(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=2)
    me = logged_customer
    show = future_show(api_db, LIST_EVENT)
    from tests.booking_helpers import insert_order
    insert_order(api_db, me, LIST_EVENT, show, items=[("thuong", cap_of(api_db, LIST_EVENT, "thuong") - 1)])
    api_db.commit()
    login(c, "khach@x.vn")
    r = hold(c, lst["id"])
    assert r.status_code == 409 and r.json()["error"].startswith("Bạn đã có")


def test_all_tickets_held_then_second_hold_409(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=1)
    other = make_customer(api_db, "nguoi-thu-hai@x.vn")
    login(c, "khach@x.vn")
    assert hold(c, lst["id"]).status_code == 201
    login(c, other.email)
    r = hold(c, lst["id"])
    assert r.status_code == 409 and r.json() == {"error": "Vé vừa được người khác mua hoặc tin đã đóng"}


def test_held_ticket_cannot_be_relisted(c, logged_customer, api_db):
    lst, codes = _listing(c, api_db, n=1)
    login(c, "khach@x.vn")
    assert hold(c, lst["id"]).status_code == 201
    assert resale.locked_codes(api_db, codes) == {codes[0]: lst["id"]}  # soát vé dùng locked_codes → bị chặn
    login(c, "nguoi-ban@x.vn")
    r = c.post(URL, json={"ticketCodes": codes, "price": 100000, "allowPartial": True})
    assert r.status_code == 409 and r.json() == {"error": "Vé đã nằm trong tin bán khác"}


def test_new_hold_replaces_buyers_old_hold_same_show(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=2)
    login(c, "khach@x.vn")
    first = hold(c, lst["id"], qty=1).json()["hold"]["id"]
    second = hold(c, lst["id"], qty=2)
    assert second.status_code == 201, second.text  # đơn cũ được nhả trước nên chọn lại cả 2 vé được
    api_db.expire_all()
    assert api_db.get(Order, first).status == "expired"


def _statuses(api_db, lid):
    api_db.expire_all()
    return sorted(r.status for r in api_db.scalars(select(ResaleListingTicket).where(ResaleListingTicket.listing_id == lid)))


def _sold(api_db, show):
    api_db.expire_all()
    return api_db.get(TierStock, (event_id(api_db, LIST_EVENT), show, "thuong")).sold


def test_expired_hold_returns_tickets_and_leaves_stock(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=2)
    show = future_show(api_db, LIST_EVENT)
    sold = _sold(api_db, show)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"], qty=2).json()["hold"]
    assert _statuses(api_db, lst["id"]) == ["held", "held"]
    expire_now(api_db, h["id"])
    from app.services import booking
    assert booking.release_expired(api_db) == [h["id"]]
    api_db.commit()
    assert _statuses(api_db, lst["id"]) == ["listed", "listed"]
    assert _sold(api_db, show) == sold  # kho BTC không đổi
    assert api_db.get(Order, h["id"]).status == "expired"


def test_cancel_hold_returns_tickets(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=2)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"], qty=1).json()["hold"]
    assert c.request("DELETE", f"/api/orders/{h['id']}/hold", json={}).status_code == 204
    assert _statuses(api_db, lst["id"]) == ["listed", "listed"]


def test_seller_cancel_releases_the_hold_so_nothing_sells_afterwards(c, logged_customer, api_db):
    """Gỡ tin khi có người đang giữ: lời hứa "vé đã mở khoá" phải thật — đơn giữ chỗ bị nhả, vé về cancelled, thanh toán sau đó 409"""
    lst, codes = _listing(c, api_db, n=2)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"], qty=1).json()["hold"]
    login(c, "nguoi-ban@x.vn")
    assert c.request("DELETE", f"{URL}/{lst['id']}", json={}).status_code == 200
    assert _statuses(api_db, lst["id"]) == ["cancelled", "cancelled"]
    assert resale.locked_codes(api_db, codes) == {}  # người bán soát vé / đăng lại được ngay
    api_db.expire_all()
    assert api_db.get(Order, h["id"]).status == "expired"
    login(c, "khach@x.vn")
    assert _confirm(c, h["id"]).status_code == 409


def test_confirm_refuses_a_listing_closed_behind_the_hold(c, logged_customer, api_db):
    """Đua: tin bị đóng sau khi đơn giữ chỗ đã tạo (vé vẫn held) → thanh toán 409, vé không bị chuyển, đơn còn pending"""
    from datetime import datetime, timezone
    from app.models.resale import ResaleListing
    from app.models.sales import Ticket
    lst, codes = _listing(c, api_db, n=1)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"]).json()["hold"]
    api_db.execute(update(ResaleListing).where(ResaleListing.id == lst["id"])
                   .values(status="cancelled", closed_at=datetime.now(timezone.utc)))
    api_db.commit()
    assert _confirm(c, h["id"]).status_code == 409
    api_db.expire_all()
    assert api_db.get(Ticket, codes[0]).transferred_at is None
    assert api_db.get(Order, h["id"]).status == "pending"


def _confirm(c, oid, **extra):
    return c.post(f"/api/orders/{oid}/confirm", json={"method": "qr", "buyer": BUYER} | extra)


def test_hold_json_describes_resale_order(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=2)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"], qty=1).json()["hold"]
    assert h["kind"] == "resale"
    assert h["resale"]["listingId"] == lst["id"] and h["resale"]["price"] == 150000
    assert h["resale"]["originalPrice"] > 150000 and h["resale"]["discountPct"] > 0
    assert [i["qty"] for i in h["items"]] == [1]


def test_confirm_resale_hold_pays_and_transfers(c, logged_customer, api_db):
    lst, codes = _listing(c, api_db, n=1)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"]).json()["hold"]
    r = _confirm(c, h["id"])
    assert r.status_code == 200, r.text
    assert r.json()["order"]["kind"] == "resale" and r.json()["order"]["status"] == "paid"
    assert _statuses(api_db, lst["id"]) == ["sold"]
    login(c, "nguoi-ban@x.vn")
    assert c.get("/api/resale/mine").json()["listings"][0]["status"] == "sold"


def test_confirm_after_expiry_409_and_tickets_return(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=1)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"]).json()["hold"]
    expire_now(api_db, h["id"])
    r = _confirm(c, h["id"])
    assert r.status_code == 409
    from app.services import booking
    booking.release_expired(api_db)
    api_db.commit()
    assert _statuses(api_db, lst["id"]) == ["listed"]  # tin mua lại được cho người khác


def test_confirm_resale_rejects_coupon_and_ignores_answers(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=1)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"]).json()["hold"]
    r = _confirm(c, h["id"], coupon="GIAM10")
    assert r.status_code == 400 and r.json() == {"error": "Mã giảm giá không áp dụng cho vé bán lại"}
    saved = c.post(f"/api/orders/{h['id']}/answers", json={"buyer": BUYER, "answers": {"khong-co": "x"}})
    assert saved.status_code == 200  # câu hỏi của BTC không áp dụng cho đơn bán lại
    assert _confirm(c, h["id"]).status_code == 200


def test_old_one_step_buy_endpoint_is_gone(c, logged_customer, api_db):
    lst, _codes = _listing(c, api_db, n=1)
    login(c, "khach@x.vn")
    r = c.post(f"{URL}/{lst['id']}/buy", json={"method": "qr", "buyer": BUYER})
    assert r.status_code == 410 and "hold" in r.json()["error"]


def test_listing_max_buy_reflects_account_cap(c, logged_customer, api_db):
    from tests.booking_helpers import insert_order
    lst, _codes = _listing(c, api_db, n=2)
    show = future_show(api_db, LIST_EVENT)
    cap = cap_of(api_db, LIST_EVENT, "thuong")
    login(c, "khach@x.vn")
    got = c.get(f"/api/events/{LIST_EVENT}/resale").json()["listings"]
    assert [x["maxBuy"] for x in got if x["id"] == lst["id"]] == [2]
    insert_order(api_db, logged_customer, LIST_EVENT, show, items=[("thuong", cap - 1)])
    api_db.commit()
    got = c.get(f"/api/events/{LIST_EVENT}/resale").json()["listings"]
    assert [x["maxBuy"] for x in got if x["id"] == lst["id"]] == [1]
    login(c, "nguoi-ban@x.vn")
    assert c.get("/api/resale/mine").json()["listings"][0]["maxBuy"] is None  # tin của chính mình


def test_seller_changes_price(c, logged_customer, api_db):
    """Giá mới theo luật lúc đăng; người khác không đổi được; có người giữ chỗ thì chặn; tiền đã bán giữ theo giá cũ"""
    lst, _codes = _price_listing(c, api_db)
    url = f"{URL}/{lst['id']}"
    login(c, "khach@x.vn")
    assert c.patch(url, json={"price": 90000}).status_code == 404  # không phải người bán
    assert hold(c, lst["id"], qty=1, price=99999).json() == {"error": "Giá vé vừa thay đổi, bạn xem lại giá mới rồi mua nhé"}
    oid = hold(c, lst["id"], qty=1, price=100000).json()["hold"]["id"]

    login(c, "ban-gia@x.vn")
    r = c.patch(url, json={"price": 90000})
    assert r.status_code == 409 and "giữ chỗ" in r.json()["error"]
    login(c, "khach@x.vn")
    assert _confirm(c, oid).status_code == 200

    login(c, "ban-gia@x.vn")
    before = c.get("/api/resale/mine").json()["earnedTotal"]
    assert before > 0
    for bad in (9999, lst["originalPrice"] + 1, "90000", True, None):
        assert c.patch(url, json={"price": bad}).status_code == 400, bad
    r = c.patch(url, json={"price": 90000})
    assert r.status_code == 200 and r.json()["listing"]["price"] == 90000 and r.json()["listing"]["createdAt"] == lst["createdAt"]
    mine = c.get("/api/resale/mine").json()
    assert mine["earnedTotal"] == before == mine["balance"]["held"]  # vé đã bán vẫn tính theo giá cũ

    c.request("DELETE", url, json={})
    assert c.patch(url, json={"price": 80000}).json() == {"error": "Tin đã đóng, không đổi giá được nữa"}


def _price_listing(c, api_db):
    seller = make_customer(api_db, "ban-gia@x.vn")
    _o, codes = buy(api_db, seller, n=2)
    login(c, "ban-gia@x.vn")
    r = c.post(URL, json={"ticketCodes": codes, "price": 100000, "allowPartial": True})
    assert r.status_code == 201, r.text
    return r.json()["listing"], codes


def test_event_cancelled_while_ticket_held_expires_the_order(c, logged_customer, api_db):
    """(đặt CUỐI tệp: huỷ sự kiện để lại sự kiện đã huỷ cho phần còn lại của module)"""
    from app.services import org_events
    lst, _codes = _listing(c, api_db, n=2)
    login(c, "khach@x.vn")
    h = hold(c, lst["id"], qty=1).json()["hold"]
    org_events.cancel_event(api_db, None, event_id(api_db, LIST_EVENT), "Huỷ thử nghiệm", by="admin")
    api_db.commit()
    api_db.expire_all()
    assert api_db.get(Order, h["id"]).status == "expired"
    assert _statuses(api_db, lst["id"]) == ["cancelled", "cancelled"]  # vé không sống lại
