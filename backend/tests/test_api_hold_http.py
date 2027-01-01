"""API giữ vé: POST /api/orders/hold, GET|DELETE /api/orders/{id}/hold, POST /api/orders/{id}/confirm"""
from datetime import datetime

from datetime import timedelta, timezone

from sqlalchemy import select, text

from app.models.sales import Order, Ticket
from app.schemas.booking import OrderIn
from app.services import booking
from app.services import questions as svc
from tests.booking_helpers import make_customer
from tests.resale_helpers import BUYER, LIST_EVENT, future_show
from tests.test_api_hold import clean, expire_now, sold  # noqa: F401  (clean: fixture tự chạy dọn dữ liệu)

HOLD = "/api/orders/hold"


def post_hold(c, show, qty=2):
    return c.post(HOLD, json={"slug": LIST_EVENT, "showId": show, "items": [{"tierId": "thuong", "qty": qty}]})


def delete(c, url):
    """DELETE phải là JSON như mọi request ghi (request_guard chống CSRF); frontend api() cũng gửi thân {}"""
    return c.request("DELETE", url, json={})


def remaining(c, show) -> int:
    r = c.get(f"/api/events/{LIST_EVENT}/availability", params={"show": show}).json()
    return {t["id"]: t["remaining"] for t in r["tiers"]}["thuong"]


def test_post_hold_then_get_returns_same_expiry(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    r = post_hold(c, show)
    assert r.status_code == 201, r.text
    hold = r.json()["hold"]
    assert hold["status"] == "pending" and hold["slug"] == LIST_EVENT and hold["showId"] == show
    assert [(i["tierId"], i["qty"]) for i in hold["items"]] == [("thuong", 2)]
    assert hold["total"] == hold["subtotal"] and hold["buyer"] is None and hold["answers"] == {}
    left = (datetime.fromisoformat(hold["expiresAt"]) - datetime.fromisoformat(hold["serverNow"])).total_seconds()
    assert 14 * 60 < left <= 15 * 60 + 1
    got = c.get(f"/api/orders/{hold['id']}/hold")
    assert got.status_code == 200 and got.json()["hold"]["expiresAt"] == hold["expiresAt"]


def test_get_hold_of_other_user_404(c, logged_customer, api_db):
    other = make_customer(api_db, "nguoi-khac@hold.test")
    show = future_show(api_db, LIST_EVENT)
    from app.schemas.booking import OrderIn
    from app.services import booking

    held = booking.hold_order(api_db, other, OrderIn(slug=LIST_EVENT, showId=show, items=[{"tierId": "thuong", "qty": 1}]))
    api_db.commit()
    r = c.get(f"/api/orders/{held.id}/hold")
    assert r.status_code == 404 and r.json() == {"error": "Không tìm thấy đơn giữ chỗ"}


def test_get_expired_hold_410_and_stock_released(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    before = remaining(c, show)
    hold = post_hold(c, show, 3).json()["hold"]
    assert remaining(c, show) == before - 3
    expire_now(api_db, hold["id"])
    r = c.get(f"/api/orders/{hold['id']}/hold")
    assert r.status_code == 410 and r.json() == {"error": "Đơn giữ chỗ đã hết hạn"}
    assert remaining(c, show) == before


def test_delete_hold_restores_availability(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    before = remaining(c, show)
    hold = post_hold(c, show, 2).json()["hold"]
    r = delete(c, f"/api/orders/{hold['id']}/hold")
    assert r.status_code == 204 and r.content == b""
    assert remaining(c, show) == before
    assert delete(c, f"/api/orders/{hold['id']}/hold").status_code == 404


def test_confirm_endpoint_returns_paid_order_with_tickets(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    hold = post_hold(c, show, 2).json()["hold"]
    r = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr", "buyer": BUYER})
    assert r.status_code == 400 and r.json() == {"error": "Vui lòng trả lời: " + svc.DEFAULT_QUESTION["label"]}
    saved = c.post(f"/api/orders/{hold['id']}/answers", json={"buyer": BUYER, "answers": {"terms": "true"}})
    assert saved.status_code == 200, saved.text  # sự kiện nào cũng có câu Điều khoản bắt buộc
    r = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr"})
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    assert order["status"] == "paid" and order["id"] == hold["id"] and len(order["tickets"]) == 2
    assert order["buyer"]["email"] == BUYER["email"]
    mine = c.get("/api/orders").json()["orders"]
    assert [o["id"] for o in mine] == [hold["id"]]


def test_confirm_after_delete_409(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    hold = post_hold(c, show).json()["hold"]
    delete(c, f"/api/orders/{hold['id']}/hold")
    r = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr", "buyer": BUYER})
    assert r.status_code == 409 and "hết hạn" in r.json()["error"]
    api_db.expire_all()
    assert api_db.scalar(select(Ticket.code).where(Ticket.order_id == hold["id"])) is None
    assert api_db.get(Order, hold["id"]).status == "expired"


def test_hold_endpoints_need_login(c, api_db):
    show = future_show(api_db, LIST_EVENT)
    assert post_hold(c, show).status_code == 401
    assert c.get("/api/orders/TNXXXXXXXX/hold").status_code == 401
    assert delete(c, "/api/orders/TNXXXXXXXX/hold").status_code == 401
    assert c.post("/api/orders/TNXXXXXXXX/confirm", json={}).status_code == 401


def test_pending_order_not_in_my_orders(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    hold = post_hold(c, show).json()["hold"]
    assert c.get("/api/orders").json() == {"orders": []}  # đang giữ chỗ chưa phải vé
    delete(c, f"/api/orders/{hold['id']}/hold")
    assert c.get("/api/orders").json() == {"orders": []}  # đã nhả (expired) cũng không hiện


def test_views_ignore_pending_and_expired_orders(api, api_db):
    from datetime import datetime

    from tests.booking_helpers import event_id, insert_order

    eid, show = event_id(api_db, LIST_EVENT), future_show(api_db, LIST_EVENT)
    user = make_customer(api_db, "view@hold.test")

    def view_sold() -> int:
        return int(api_db.scalar(text("SELECT coalesce(sum(sold), 0) FROM v_event_sales WHERE event_id = :e"), {"e": eid}))

    before = view_sold()
    for status in ("pending", "expired"):
        o = insert_order(api_db, user, LIST_EVENT, show, items=[("thuong", 2)])
        o.status, o.expires_at = status, datetime.now(timezone.utc) + timedelta(minutes=15)
        api_db.commit()
    assert view_sold() == before


def test_admin_overview_recent_orders_skip_holds(c, logged_admin, api_db):
    user = make_customer(api_db, "tongquan@hold.test")
    show = future_show(api_db, LIST_EVENT)
    held = booking.hold_order(api_db, user, OrderIn(slug=LIST_EVENT, showId=show, items=[{"tierId": "thuong", "qty": 1}]))
    api_db.commit()
    r = c.get("/api/admin/overview")
    assert r.status_code == 200, r.text
    assert held.id not in [o["id"] for o in r.json()["orders"]]


def test_active_hold_returns_latest_pending_or_null(c, logged_customer, api_db):
    """GET /api/orders/hold/active?slug= — đơn đang giữ của tôi ở sự kiện (tính theo sự kiện); không có → {"hold": null}"""
    url = "/api/orders/hold/active"
    r = c.get(url, params={"slug": LIST_EVENT})
    assert r.status_code == 200 and r.json() == {"hold": None}
    show = future_show(api_db, LIST_EVENT)
    held = post_hold(c, show, qty=1).json()["hold"]
    got = c.get(url, params={"slug": LIST_EVENT}).json()["hold"]
    assert got["id"] == held["id"] and [(i["tierId"], i["qty"]) for i in got["items"]] == [("thuong", 1)]
    # hủy đơn → hết đơn đang giữ
    assert delete(c, f"/api/orders/{held['id']}/hold").status_code == 204
    assert c.get(url, params={"slug": LIST_EVENT}).json() == {"hold": None}
    assert c.get(url, params={"slug": "khong-co-su-kien-nay"}).json() == {"hold": None}


def test_active_holds_lists_only_my_unexpired_pending_orders(c, logged_customer, api_db):
    """GET /api/orders/holds — khối "Chờ thanh toán": không lẫn đơn của người khác, đơn hết hạn hay đơn đã huỷ"""
    url = "/api/orders/holds"
    assert c.get(url).json() == {"holds": []}
    show = future_show(api_db, LIST_EVENT)
    other = make_customer(api_db, "nguoi-khac-nua@hold.test")
    booking.hold_order(api_db, other, OrderIn(slug=LIST_EVENT, showId=show, items=[{"tierId": "thuong", "qty": 1}]))
    api_db.commit()
    assert c.get(url).json() == {"holds": []}
    held = post_hold(c, show, qty=2).json()["hold"]
    got = c.get(url).json()["holds"]
    assert [h["id"] for h in got] == [held["id"]]
    assert got[0]["expiresAt"] == held["expiresAt"] and got[0]["total"] == held["total"] and got[0]["buyer"] is None
    expire_now(api_db, held["id"])
    assert c.get(url).json() == {"holds": []}
    again = post_hold(c, show, qty=1).json()["hold"]
    assert delete(c, f"/api/orders/{again['id']}/hold").status_code == 204
    assert c.get(url).json() == {"holds": []}


def test_active_holds_needs_login(c):
    assert c.get("/api/orders/holds").status_code == 401
