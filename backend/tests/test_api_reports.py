"""Báo cáo sự kiện: khách gửi, Quản trị xem và đánh dấu đã xử lý"""
import pytest
from sqlalchemy import delete, update

from app.models.catalog import Event
from app.models.reports import EventReport
from tests.api_helpers import drop_org_event, make_org_event
from tests.conftest import _login_as

URL = "/api/events/bi-bao-cao/report"
ADMIN_URL = "/api/admin/event-reports"


@pytest.fixture
def event(api_db):
    ev = make_org_event(api_db, slug="bi-bao-cao")
    api_db.commit()
    yield ev
    api_db.rollback()
    api_db.execute(delete(EventReport))
    api_db.commit()
    drop_org_event(api_db, ev)


def send(c, reason="scam", detail=""):
    return c.post(URL, json={"reason": reason, "detail": detail})


def test_report_reaches_admin_and_is_resolved(c, api_db, event):
    _login_as(api_db, c, "a@x.vn", "customer")
    assert send(c, detail="  Bán vé giả  ").status_code == 201
    assert send(c).status_code == 409  # mỗi tài khoản một lần
    assert c.get(ADMIN_URL).status_code == 403
    _login_as(api_db, c, "b@x.vn", "customer")
    assert send(c, "other", "Địa điểm này đã đóng cửa").status_code == 201
    _login_as(api_db, c, "sep@x.vn", "admin")
    body = c.get(ADMIN_URL).json()
    assert body["openCount"] == 1
    [item] = body["events"]
    assert item["title"] == event.title and [r["reason"] for r in item["reports"]] == ["other", "scam"]
    assert item["reports"][1]["detail"] == "Bán vé giả" and item["reports"][1]["reporterEmail"] == "a@x.vn"

    # báo cáo đến sau lúc Quản trị mở danh sách thì không bị đóng theo
    _login_as(api_db, c, "tre@x.vn", "customer")
    assert send(c, "wrong_info").status_code == 201
    _login_as(api_db, c, "sep2@x.vn", "admin")
    done = f"{ADMIN_URL}/{event.id}/resolve"
    assert c.post(done, json={"upTo": item["upTo"]}).json() == {"resolved": 2}
    assert c.get("/api/admin/audit?action=report_resolve").json()["items"][0]["summary"].startswith("Xử lý 2 báo cáo của sự kiện")
    assert c.post(done, json={"upTo": item["upTo"]}).status_code == 409
    [left] = c.get(ADMIN_URL).json()["events"]
    assert [r["reason"] for r in left["reports"]] == ["wrong_info"]


@pytest.mark.parametrize("reason, detail", [("", ""), ("la-la", ""), (None, ""), (["scam"], ""), ("other", "ngắn"), ("scam", "a" * 1001)])
def test_bad_report(c, event, logged_customer, reason, detail):
    assert send(c, reason, detail).status_code == 400


def test_login_and_public_event_are_required(c, api_db, event):
    assert send(c).status_code == 401
    _login_as(api_db, c, "a@x.vn", "customer")
    assert c.post("/api/events/khong-co/report", json={"reason": "scam"}).status_code == 404
    api_db.execute(update(Event).where(Event.id == event.id).values(status="pending"))
    api_db.commit()
    assert send(c).status_code == 404


def test_hourly_limit(c, event, logged_customer):
    assert [send(c).status_code for _ in range(11)] == [201] + [409] * 9 + [429]


def test_resolve_rejects_bad_input(c, event, logged_admin):
    assert c.post(f"{ADMIN_URL}/x/resolve", json={"upTo": 1}).status_code == 404
    for bad in (None, True, 0, "1", 2**40):
        assert c.post(f"{ADMIN_URL}/{event.id}/resolve", json={"upTo": bad}).status_code == 400
