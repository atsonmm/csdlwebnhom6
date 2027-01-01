"""Các lỗi tìm thấy khi rà soát trang Quản trị: duyệt khi BTC bị khoá, tìm kiếm có ký tự _, mở khoá nhầm, lý do gỡ, vé đã sang tay"""
from datetime import datetime, timezone

import pytest
from sqlalchemy import delete, select, update

from app.models.audit import AdminAudit
from app.models.catalog import Event
from app.models.sales import Ticket
from app.models.users import User
from tests.api_helpers import drop_org_event, make_org_event
from tests.application_helpers import COMPANY
from tests.booking_helpers import insert_order, login, make_customer


@pytest.fixture
def admin(c, api_db, auth_db):
    a = make_customer(api_db, "quantri-ra-soat@x.vn")
    a.role = "admin"
    api_db.execute(delete(AdminAudit))
    api_db.commit()
    login(c, a.email)
    return a


@pytest.fixture
def make_event(api_db, admin):
    made = []

    def make(slug, **kw):
        made.append(make_org_event(api_db, slug=slug, **kw))
        return made[-1]

    yield make
    api_db.rollback()
    for ev in made:
        drop_org_event(api_db, ev)


def test_cannot_approve_event_of_locked_organizer(c, api_db, make_event):
    ev = make_event("btc-bi-khoa", status="pending")
    api_db.execute(update(User).where(User.id == ev.organizer_id).values(locked_at=datetime.now(timezone.utc), locked_reason="Gian lận"))
    api_db.commit()
    url = f"/api/admin/events/{ev.id}/review"
    r = c.post(url, json={"decision": "approve"})
    assert r.status_code == 409 and r.json() == {"error": "Tài khoản Ban tổ chức đang bị khoá, không thể duyệt"}
    api_db.expire_all()
    assert api_db.get(Event, ev.id).status == "pending"
    assert c.post(url, json={"decision": "reject", "reason": "Tài khoản bị khoá"}).status_code == 200  # trả lại vẫn được


def test_user_search_treats_underscore_and_percent_as_text(c, admin, api_db):
    make_customer(api_db, "ten_co_gach@x.vn")
    make_customer(api_db, "tenxcoxgach@x.vn")
    found = lambda q: [u["email"] for u in c.get("/api/admin/users", params={"q": q}).json()["users"]]
    assert found("ten_co_gach") == ["ten_co_gach@x.vn"]
    assert found("%") == []


def test_application_search_treats_underscore_as_text(c, admin, api_db):
    u = make_customer(api_db, "nop-ho-so@x.vn")
    login(c, u.email)
    r = c.post("/api/organizer/register", json=COMPANY | {"email": "lien_he@abc.vn"})
    assert r.status_code == 201, r.text
    login(c, admin.email)
    found = lambda q: len(c.get("/api/admin/organizer-applications", params={"q": q}).json()["applications"])
    assert found("lien_he") == 1 and found("lien_xe") == 0


@pytest.mark.parametrize("body", [{}, {"locked": None}, {"locked": "true"}, {"locked": 1}])
def test_lock_needs_a_real_boolean(c, admin, api_db, body):
    u = make_customer(api_db, "dang-khoa@x.vn")
    u.locked_at, u.locked_reason = datetime.now(timezone.utc), "Gian lận"
    api_db.commit()
    assert c.post(f"/api/admin/users/{u.id}/lock", json=body).status_code == 400
    api_db.expire_all()
    assert api_db.get(User, u.id).locked_at is not None  # không bị mở khoá nhầm


def test_cancel_reason_is_in_the_audit_log(c, api_db, make_event):
    ev = make_event("go-co-ly-do")
    assert c.post(f"/api/admin/events/{ev.id}/cancel", json={"reason": "Bán vé giả"}).status_code == 200
    summary = api_db.scalar(select(AdminAudit.summary).where(AdminAudit.action == "event_cancel"))
    assert summary == f"Huỷ sự kiện “{ev.title}” — Bán vé giả"


def test_ticket_lookup_tells_transferred(c, api_db, make_event):
    ev = make_event("ve-sang-tay")
    o = insert_order(api_db, make_customer(api_db, "chu-cu@x.vn"), ev.slug, ev._test_show_id, [("ve-1", 1)])
    code = api_db.scalar(select(Ticket.code).where(Ticket.order_id == o.id))
    t = c.get(f"/api/admin/tickets/{code}").json()["ticket"]
    assert t["transferredAt"] is None and t["listed"] is False
    api_db.execute(update(Ticket).where(Ticket.code == code).values(transferred_at=datetime.now(timezone.utc)))
    api_db.commit()
    assert c.get(f"/api/admin/tickets/{code}").json()["ticket"]["transferredAt"]
