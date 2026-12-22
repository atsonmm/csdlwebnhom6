"""Màn duyệt hồ sơ: khối `review` của GET /api/admin/events/{id} (checklist pass/warn/fail, thống kê BTC, trùng, lần trả lại trước)"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import delete, update
from sqlalchemy.orm.exc import ObjectDeletedError

from app.models.audit import AdminAudit
from app.models.catalog import Event, Show, TicketTier
from app.models.users import Organizer, User
from app.services import review_desk
from tests.api_helpers import drop_org_event, make_org_event
from tests.booking_helpers import login, make_customer

LONG = "Mô tả đầy đủ. " * 30  # > 300 ký tự


@pytest.fixture
def desk(c, api, api_db, auth_db):
    made = []

    def event(slug, **kw):
        ev = make_org_event(api_db, slug=slug, **kw)
        made.append(ev)
        return ev

    admin = make_customer(api_db, "quantri-duyet@x.vn")
    admin.role = "admin"
    api_db.execute(delete(AdminAudit))
    api_db.commit()
    login(c, admin.email)
    yield {"event": event, "admin": admin}
    api_db.rollback()
    for ev in made:
        api_db.expire_all()
        try:
            if api_db.get(Event, ev.id) is not None:
                drop_org_event(api_db, ev)
        except ObjectDeletedError:  # đã bị xoá theo Ban tổ chức (cascade) của sự kiện cùng BTC
            api_db.rollback()


def review(c, ev):
    r = c.get(f"/api/admin/events/{ev.id}")
    assert r.status_code == 200, r.text
    return r.json()["review"]


def item(rv, key):
    return next(i for i in rv["checklist"] if i["key"] == key)


def full_event(desk, api_db, slug, **kw):
    """Sự kiện đủ mọi điều kiện (mọi mục pass) rồi tuỳ biến"""
    ev = desk["event"](slug, status="pending", **kw)
    ev.poster_url, ev.banner_url = "/api/uploads/aa", "/api/uploads/bb"
    ev.description = [LONG]
    ev.terms_and_conditions = "Không hoàn vé."
    org = api_db.get(Organizer, ev.organizer_id)
    org.bank_name, org.bank_account_number, org.bank_account_holder = "Vietcombank", "0123456789", "NGUYEN VAN A"
    api_db.commit()
    return ev


def test_all_pass(c, desk, api_db):
    ev = full_event(desk, api_db, "duyet-dat-het")
    rv = review(c, ev)
    assert [i["status"] for i in rv["checklist"]] == ["pass"] * 8, rv["checklist"]
    assert rv["duplicateEvents"] == [] and rv["previousRejection"] is None
    assert rv["organizerStats"]["locked"] is False and rv["detail"]["tiers"][0]["price"] == 200000


def test_media_description_terms_bank(c, desk, api_db):
    ev = desk["event"]("duyet-thieu", status="pending")  # make_org_event: không ảnh, mô tả "Giới thiệu", không điều khoản / ngân hàng
    rv = review(c, ev)
    assert item(rv, "media")["status"] == "fail" and "poster" in item(rv, "media")["note"]
    assert item(rv, "description")["status"] == "fail"
    assert item(rv, "terms")["status"] == "fail" and item(rv, "bank")["status"] == "fail"
    ev.poster_url = "/p"
    api_db.commit()
    assert item(review(c, ev), "media")["status"] == "fail"  # còn thiếu banner
    ev.banner_url = "/b"
    ev.description = ["x" * 150]
    api_db.commit()
    rv = review(c, ev)
    assert item(rv, "media")["status"] == "pass" and item(rv, "description")["status"] == "warn"


def test_description_strips_html():
    assert review_desk.description_length(["<p>abc</p>", "<b>de</b>"]) == 6
    assert review_desk.description_length(None) == 0


def test_schedule_rules(c, desk, api_db):
    now = datetime.now(timezone.utc)
    ev = full_event(desk, api_db, "duyet-lich")
    assert item(review(c, ev), "schedule")["status"] == "pass"
    for delta, want in ((timedelta(hours=1), "fail"), (timedelta(hours=10), "warn"), (timedelta(days=3), "pass")):
        api_db.execute(update(Show).where(Show.event_id == ev.id).values(starts_at=now + timedelta(days=5)))
        api_db.execute(update(Event).where(Event.id == ev.id).values(ticket_sale_end_at=now + delta))
        api_db.commit()
        assert item(review(c, ev), "schedule")["status"] == want, delta
    api_db.execute(update(Event).where(Event.id == ev.id).values(ticket_sale_end_at=None))
    api_db.execute(update(Show).where(Show.event_id == ev.id).values(starts_at=now - timedelta(days=1)))
    api_db.commit()
    assert item(review(c, ev), "schedule")["status"] == "fail"


def test_pricing_rules(c, desk, api_db):
    ev = full_event(desk, api_db, "duyet-gia")
    api_db.add(TicketTier(event_id=ev.id, id="ve-0", name="Vé tặng", price=0, capacity=5, max_per_order=2, sort_order=1))
    api_db.commit()
    assert item(review(c, ev), "pricing")["status"] == "fail"  # lẫn 0đ
    api_db.execute(update(TicketTier).where(TicketTier.event_id == ev.id).values(price=0))
    api_db.commit()
    assert item(review(c, ev), "pricing")["status"] == "warn"  # toàn 0đ


def test_capacity_no_map_and_map_mismatch(c, desk, api_db):
    ev = full_event(desk, api_db, "duyet-suc-chua")
    assert item(review(c, ev), "capacity")["status"] == "pass" and "không áp dụng" in item(review(c, ev), "capacity")["note"]
    api_db.execute(update(TicketTier).where(TicketTier.event_id == ev.id).values(capacity=0))
    api_db.commit()
    assert item(review(c, ev), "capacity")["status"] == "fail"


def test_duplicate_detected_same_title_venue_start(c, desk, api_db):
    now = datetime.now(timezone.utc) + timedelta(days=9)
    a = full_event(desk, api_db, "duyet-trung-a", title="Show Trùng")
    b = desk["event"]("duyet-trung-b", status="approved", title="show TRÙNG")
    for e in (a, b):
        api_db.execute(update(Show).where(Show.event_id == e.id).values(starts_at=now))
    api_db.commit()
    rv = review(c, a)
    assert item(rv, "duplicate")["status"] == "fail"
    assert rv["duplicateEvents"] == [{"id": b.id, "title": "show TRÙNG", "status": "approved"}]
    # sự kiện kia đã huỷ → không còn tính là trùng
    api_db.execute(update(Event).where(Event.id == b.id).values(status="rejected"))
    api_db.commit()
    assert item(review(c, a), "duplicate")["status"] == "pass"


def test_organizer_stats_locked_and_rejections(c, desk, api_db):
    ev = full_event(desk, api_db, "duyet-btc")
    other = desk["event"]("duyet-btc-2", status="rejected", organizer_id=ev.organizer_id)
    rv = review(c, ev)
    assert rv["organizerStats"]["events"] == 1 and rv["organizerStats"]["rejections"] == 1  # hồ sơ cũ bị trả lại trước khi có nhật ký
    api_db.execute(update(User).where(User.id == ev.organizer_id).values(locked_at=datetime.now(timezone.utc), locked_reason="Gian lận"))
    api_db.commit()
    rv = review(c, ev)
    assert rv["organizerStats"]["locked"] is True and rv["organizerStats"]["lockedReason"] == "Gian lận"
    assert other.id != ev.id


def test_reject_reason_goes_to_audit_and_previous_rejection(c, desk, api_db):
    ev = full_event(desk, api_db, "duyet-tra-lai")
    r = c.post(f"/api/admin/events/{ev.id}/review", json={"decision": "reject", "reason": "Thiếu ảnh bìa"})
    assert r.status_code == 200, r.text
    api_db.expire_all()
    log = api_db.query(AdminAudit).filter_by(action="event_reject").one()
    assert log.summary.endswith("— Thiếu ảnh bìa")
    # BTC gửi lại (reject_reason bị xoá) → lý do cũ vẫn lấy được từ nhật ký
    api_db.execute(update(Event).where(Event.id == ev.id).values(status="pending", reject_reason=None))
    api_db.commit()
    prev = review(c, ev)["previousRejection"]
    assert prev["reason"] == "Thiếu ảnh bìa" and prev["at"].endswith("+07:00")
    assert review(c, ev)["organizerStats"]["rejections"] == 1


SQUARE = [[100, 100], [300, 100], [300, 250], [100, 250]]
MAP_SPEC = {"version": 3, "name": "Sơ đồ duyệt", "height": 600, "groups": [{"label": "VIP"}, {"label": "GA"}],
            "zones": [{"label": "Khối A", "group": 0, "kind": "seated",
                       "seating": {"x": 500, "y": 300, "rows": 2, "seatsPerRow": 5, "spacing": 20, "rowGap": 20}},
                      {"label": "Đứng", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 50}]}


def test_capacity_with_map_counts_seated_zone_once(c, desk, api_db):
    """Sơ đồ 10 ghế + 50 chỗ đứng = 60: vé phát hành 60 → pass (khu ngồi không bị cộng hai lần), lệch → fail"""
    from app.models.catalog import Event
    from app.services import org_maps

    ev = full_event(desk, api_db, "duyet-so-do")
    out = org_maps.save(api_db, ev.organizer_id, MAP_SPEC)
    api_db.commit()
    map_id = out["map"]["id"] if "map" in out else out["id"]
    api_db.execute(update(Event).where(Event.id == ev.id).values(layout="mixed", map_id=map_id))
    api_db.execute(update(TicketTier).where(TicketTier.event_id == ev.id).values(capacity=60))
    api_db.commit()
    cap = item(review(c, ev), "capacity")
    assert cap["status"] == "pass" and "60" in cap["note"], cap
    d = review(c, ev)["detail"]["map"]
    assert (d["standing"], d["seats"]) == (50, 10)
    api_db.execute(update(TicketTier).where(TicketTier.event_id == ev.id).values(capacity=40))
    api_db.commit()
    assert item(review(c, ev), "capacity")["status"] == "fail"
