"""Chợ vé bán lại — đăng bán, gỡ tin, trang người bán (POST/DELETE /api/resale/listings, GET /api/resale/mine)"""
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import update

from app.config.rules import RESALE_CUTOFF_HOURS, RESALE_FEE_PCT
from app.models.catalog import Show
from app.models.resale import ResaleListing
from app.models.sales import Ticket
from tests.booking_helpers import event_id, login, make_customer
from tests.resale_helpers import LIST_EVENT, buy, face_price, future_show

URL = "/api/resale/listings"


def post(c, codes, price, allow_partial=True):
    return c.post(URL, json={"ticketCodes": codes, "price": price, "allowPartial": allow_partial})


def vnd(n: int) -> str:
    return f"{n:,} ₫".replace(",", ".")


def test_list_own_tickets_ok(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    r = post(c, codes, face_price(api_db, codes[0]) - 50000)
    assert r.status_code == 201, r.text
    lst = r.json()["listing"]
    assert re.fullmatch(r"RSL\d{9}", lst["id"])
    assert lst["qty"] == 2 and lst["mine"] is True and lst["allowPartial"] is True and lst["status"] == "listed"
    assert lst["originalPrice"] == face_price(api_db, codes[0]) and lst["discountPct"] > 0
    assert all(code not in r.text for code in codes)  # không lộ mã vé (= mã check-in)


def test_price_above_face_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    face = face_price(api_db, codes[0])
    r = post(c, codes, face + 1)
    assert r.status_code == 400
    assert r.json() == {"error": f"Giá bán lại không được cao hơn giá gốc {vnd(face)}"}


def test_price_below_min_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    assert post(c, codes, 9999).json() == {"error": "Giá bán lại tối thiểu 10.000 ₫"}


def test_not_my_ticket_400(c, logged_customer, api_db):
    other = make_customer(api_db, "nguoi-khac@x.vn")
    _o, codes = buy(api_db, other)
    r = post(c, codes, 100000)
    assert r.status_code == 400 and r.json() == {"error": "Vé không thuộc tài khoản của bạn"}


def test_checked_in_ticket_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    api_db.execute(update(Ticket).where(Ticket.code == codes[0]).values(checked_in_at="2026-01-01T00:00:00+00:00"))
    api_db.commit()
    r = post(c, codes[:1], 100000)
    assert r.status_code == 400 and r.json() == {"error": "Vé đã soát vào cổng, không bán lại được"}


def test_mixed_tiers_400(c, logged_customer, api_db):
    _o, a = buy(api_db, logged_customer, tier="thuong", n=1)
    _o, b = buy(api_db, logged_customer, tier="vip", n=1)
    r = post(c, a + b, 100000)
    assert r.status_code == 400 and r.json() == {"error": "Các vé trong một tin phải cùng suất và cùng hạng vé"}


def test_mixed_shows_400(c, logged_customer, api_db):
    _o, a = buy(api_db, logged_customer, n=1, show=future_show(api_db, LIST_EVENT, 0))
    _o, b = buy(api_db, logged_customer, n=1, show=future_show(api_db, LIST_EVENT, 1))
    r = post(c, a + b, 100000)
    assert r.status_code == 400 and r.json() == {"error": "Các vé trong một tin phải cùng suất và cùng hạng vé"}


def test_more_than_10_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=11)
    assert post(c, codes, 100000).json() == {"error": "Chọn từ 1 đến 10 vé để đăng bán"}
    assert post(c, [], 100000).status_code == 400


def test_ticket_already_listed_409(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    assert post(c, codes, 100000).status_code == 201
    r = post(c, codes[:1], 90000)
    assert r.status_code == 409 and r.json() == {"error": "Vé đã nằm trong tin bán khác"}


def test_show_started_400(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=1)
    sid = future_show(api_db, LIST_EVENT)
    eid = event_id(api_db, LIST_EVENT)
    old = api_db.get(Show, (eid, sid)).starts_at
    api_db.execute(update(Show).where(Show.event_id == eid, Show.id == sid).values(starts_at="2020-01-01T00:00:00+00:00"))
    api_db.commit()
    try:
        r = post(c, codes, 100000)
        assert r.status_code == 400 and r.json() == {"error": "Suất diễn đã bắt đầu, không bán lại được"}
    finally:
        api_db.execute(update(Show).where(Show.event_id == eid, Show.id == sid).values(starts_at=old))
        api_db.commit()


def test_cancel_listing_frees_tickets(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer)
    lid = post(c, codes, 100000).json()["listing"]["id"]
    r = c.request("DELETE", f"{URL}/{lid}", json={})
    assert r.status_code == 200 and r.json()["listing"]["status"] == "cancelled"
    assert post(c, codes, 95000).status_code == 201  # đăng lại được
    assert c.request("DELETE", f"{URL}/{lid}", json={}).json() == {"error": "Tin đã đóng, không gỡ được nữa"}


def test_cancel_other_users_listing_404(c, logged_customer, api_db):
    other = make_customer(api_db, "ban-khac@x.vn")
    _o, codes = buy(api_db, other)
    login(c, "ban-khac@x.vn")
    lid = post(c, codes, 100000).json()["listing"]["id"]
    login(c, "khach@x.vn")
    r = c.request("DELETE", f"{URL}/{lid}", json={})
    assert r.status_code == 404 and r.json() == {"error": "Không tìm thấy tin bán lại"}


def test_mine_lists_eligible_and_listings(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=3)
    assert post(c, codes[:2], 100000).status_code == 201
    body = c.get("/api/resale/mine").json()
    eligible = [t["code"] for g in body["eligible"] for t in g["tickets"]]
    assert codes[2] in eligible and codes[0] not in eligible and codes[1] not in eligible  # vé đang bán bị khoá
    assert [lst["qty"] for lst in body["listings"]] == [2] and body["earnedTotal"] == 0


def test_requires_login(api):
    assert api.get("/api/resale/mine").status_code == 401
    assert api.post(URL, json={}).status_code == 401


def test_fee_snapshot_and_net_price(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=1)
    lst = post(c, codes, 100000).json()["listing"]
    assert lst["feePct"] == RESALE_FEE_PCT and lst["netPrice"] == 100000 - 100000 * RESALE_FEE_PCT // 100
    assert api_db.get(ResaleListing, lst["id"]).fee_pct == RESALE_FEE_PCT
    mine = c.get("/api/resale/mine").json()
    assert mine["feePct"] == RESALE_FEE_PCT and mine["cutoffHours"] == RESALE_CUTOFF_HOURS


def test_cutoff_blocks_listing_close_to_show(c, logged_customer, api_db):
    _o, codes = buy(api_db, logged_customer, n=1)
    sid = future_show(api_db, LIST_EVENT)
    eid = event_id(api_db, LIST_EVENT)
    old = api_db.get(Show, (eid, sid)).starts_at
    soon = datetime.now(timezone.utc) + timedelta(hours=RESALE_CUTOFF_HOURS) - timedelta(minutes=5)
    api_db.execute(update(Show).where(Show.event_id == eid, Show.id == sid).values(starts_at=soon))
    api_db.commit()
    try:
        r = post(c, codes, 100000)
        assert r.status_code == 400
        assert r.json() == {"error": f"Chỉ đăng bán lại được trước giờ diễn ít nhất {RESALE_CUTOFF_HOURS} giờ"}
        mine = c.get("/api/resale/mine").json()
        assert not {t["code"] for g in mine["eligible"] for t in g["tickets"]} & set(codes)
        api_db.execute(update(Show).where(Show.event_id == eid, Show.id == sid)
                       .values(starts_at=soon + timedelta(minutes=10)))
        api_db.commit()
        assert post(c, codes, 100000).status_code == 201
    finally:
        api_db.execute(update(Show).where(Show.event_id == eid, Show.id == sid).values(starts_at=old))
        api_db.commit()
