"""API phòng chờ: /api/events/{slug}/queue và /api/organizer/events/{id}/queue"""
import re
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text, update

from app.main import app
from app.models.catalog import Event
from app.models.queue import EventQueue
from tests.booking_helpers import login, make_customer
from tests.queue_helpers import abcd, ev, set_limit  # noqa: F401
from tests.resale_helpers import LIST_EVENT, future_show

URL = f"/api/events/{LIST_EVENT}/queue"
KEYS = {"state", "code", "ahead", "aheadAtJoin", "pickUntil", "serverNow", "soldOut", "pollAfter"}


def client(user):
    c = TestClient(app)
    login(c, user.email)
    return c


def test_join_wait_enter_leave(api_db, ev, abcd):
    set_limit(api_db, ev, 1)
    ca, cb = client(abcd[0]), client(abcd[1])
    assert cb.get(URL).json()["state"] == "none"  # hỏi không làm vào hàng
    a = ca.post(URL, json={})
    assert a.status_code == 200 and set(a.json()) == KEYS and a.json()["state"] == "active" and a.json()["pickUntil"]
    b = cb.post(URL, json={}).json()
    assert (b["state"], b["ahead"], b["aheadAtJoin"], b["pickUntil"], b["pollAfter"], b["soldOut"]) == ("waiting", 0, 0, None, 3, False)
    assert re.fullmatch(r"HC-\d{6,}", b["code"])
    assert ca.request("DELETE", URL, json={}).status_code == 204
    assert ca.get(URL).json()["state"] == "none"
    after = cb.get(URL).json()
    assert after["state"] == "active" and after["code"] == b["code"]


@pytest.mark.parametrize("method", ["GET", "POST", "DELETE"])
def test_login_required(api, method):
    kw = {} if method == "GET" else {"json": {}}
    assert TestClient(app).request(method, URL, **kw).status_code == 401


@pytest.mark.parametrize("col,hours,status,msg", [
    ("sale_start", 1, 400, "Sự kiện chưa mở bán"), ("ticket_sale_end_at", -1, 409, "Đã hết thời gian bán vé")])
def test_not_on_sale(api_db, ev, abcd, col, hours, status, msg):
    api_db.execute(update(Event).where(Event.id == ev).values({col: datetime.now(timezone.utc) + timedelta(hours=hours)}))
    api_db.commit()
    try:
        c = client(abcd[0])
        want = {"slug": LIST_EVENT, "showId": future_show(api_db, LIST_EVENT), "items": [{"tierId": "thuong", "qty": 1}]}
        for r in (c.post(URL, json={}), c.get(URL), c.post("/api/orders/hold", json=want)):
            assert (r.status_code, r.json()["error"]) == (status, msg)
    finally:
        api_db.execute(update(Event).where(Event.id == ev).values({col: None}))
        api_db.commit()


def test_unknown_event_404(api_db, ev, abcd):
    c = client(abcd[0])
    for m in ("GET", "POST", "DELETE"):
        r = c.request(m, "/api/events/khong-co/queue", **({} if m == "GET" else {"json": {}}))
        assert (r.status_code, r.json()["error"]) == (404, "Sự kiện không tồn tại")


@pytest.mark.parametrize("before,poll", [(49, 3), (50, 10)])
def test_poll_after(api_db, ev, abcd, before, poll):
    set_limit(api_db, ev, 1)
    client(abcd[0]).post(URL, json={})
    crowd = [make_customer(api_db, f"dong{i}@cho.test") for i in range(before)]
    api_db.add_all([EventQueue(event_id=ev, user_id=u.id, state="waiting") for u in crowd])
    api_db.commit()
    r = client(abcd[1]).post(URL, json={}).json()
    assert (r["ahead"], r["aheadAtJoin"], r["pollAfter"]) == (before, before, poll)


def test_sold_out_is_told_while_waiting(api_db, ev, abcd):
    set_limit(api_db, ev, 1)
    client(abcd[0]).post(URL, json={})
    api_db.execute(text("UPDATE tier_stock SET sold = capacity - presold WHERE event_id = :e"), {"e": ev})
    api_db.commit()
    assert client(abcd[1]).post(URL, json={}).json()["soldOut"] is True


# ------------------------------------------------ ô của ban tổ chức
@pytest.fixture
def mine(api_db, ev, logged_organizer):
    api_db.execute(update(Event).where(Event.id == ev).values(organizer_id=logged_organizer.id))
    api_db.commit()
    yield f"/api/organizer/events/{ev}/queue"
    api_db.rollback()
    api_db.execute(update(Event).where(Event.id == ev).values(organizer_id=None))
    api_db.commit()


def test_owner_reads_and_changes_limit(api_db, ev, abcd, c, mine):
    set_limit(api_db, ev, 1)
    for u in abcd[:3]:
        client(u).post(URL, json={})
    assert c.get(mine).json() == {"limit": 1, "active": 1, "waiting": 2}
    assert c.put(mine, json={"limit": 2}).json() == {"limit": 2, "active": 1, "waiting": 2}
    api_db.expire_all()
    e = api_db.get(Event, ev)
    assert e.queue_limit == 2 and e.status == "approved"
    assert client(abcd[1]).get(URL).json()["state"] == "active"  # người đầu hàng vào ở lần hỏi kế tiếp


@pytest.mark.parametrize("bad", [{"limit": 0}, {"limit": 1001}, {"limit": "abc"}, {"limit": True}, {"limit": 2.5}, {}])
def test_limit_validation(c, mine, bad):
    r = c.put(mine, json=bad)
    assert (r.status_code, r.json()["error"]) == (400, "Số người mua cùng lúc phải từ 1 đến 1000")


def test_only_owner_can_read_or_change(api_db, ev, logged_organizer, c):
    url = f"/api/organizer/events/{ev}/queue"  # sự kiện của sàn, không phải của ban tổ chức này
    assert c.get(url).status_code == 404 and c.put(url, json={"limit": 9}).status_code == 404
    assert c.get("/api/organizer/events/abc/queue").status_code == 404
    api_db.expire_all()
    assert api_db.get(Event, ev).queue_limit == 2


def test_join_frees_the_event_lock_before_answering(api_db, engine, ev, abcd, monkeypatch):
    """400 người cùng vào hàng: phần đọc số liệu để trả lời không được bắt người sau chờ khoá"""
    from app.controllers import queue_controller

    free = []

    def spy(db, event):
        with engine.connect() as other:
            free.append(other.scalar(text("SELECT pg_try_advisory_xact_lock(28, :e)"), {"e": ev}))
        return False

    monkeypatch.setattr(queue_controller.catalog, "is_sold_out", spy)
    set_limit(api_db, ev, 1)
    client(abcd[0]).post(URL, json={})
    assert client(abcd[1]).post(URL, json={}).json()["state"] == "waiting"
    assert free == [True]


def test_cancelled_event_says_so(api_db, ev, abcd):
    """Người đang chờ phải biết sự kiện bị huỷ, không phải "không tồn tại" """
    set_limit(api_db, ev, 1)
    ca, cb = client(abcd[0]), client(abcd[1])
    ca.post(URL, json={})
    cb.post(URL, json={})
    api_db.execute(update(Event).where(Event.id == ev).values(
        status="cancelled", cancel_reason="Hủy để thử", cancelled_by="admin", cancelled_at=datetime.now(timezone.utc)))
    api_db.commit()
    try:
        for r in (cb.get(URL), cb.post(URL, json={})):
            assert (r.status_code, r.json()["error"]) == (410, "Sự kiện đã bị huỷ")
    finally:
        api_db.execute(update(Event).where(Event.id == ev).values(
            status="approved", cancel_reason=None, cancelled_by=None, cancelled_at=None))
        api_db.commit()
