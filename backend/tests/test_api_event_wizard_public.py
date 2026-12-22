"""Wizard (migration 0009) phía khách: trang sự kiện có ảnh / Online / điều khoản / giờ đóng bán; đặt vé sau giờ đóng bán bị chặn"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.models.catalog import Event
from app.utils.timefmt import iso_vn
from tests.api_helpers import drop_org_event, make_org_event
from tests.booking_helpers import login, make_customer

POSTER = "/api/uploads/" + "c" * 32 + ".webp"


@pytest.fixture
def ev(api_db, auth_db):
    e = make_org_event(api_db, slug="wizard-cong-khai", reviewed_at=datetime.now(timezone.utc) - timedelta(days=1))
    yield e
    api_db.rollback()
    drop_org_event(api_db, e)


def test_public_detail_has_wizard_fields(c, ev, api_db):
    end = datetime.now(timezone.utc) + timedelta(days=2)
    api_db.execute(update(Event).where(Event.id == ev.id).values(
        poster_url=POSTER, intro_images=[POSTER], is_online=True, terms_and_conditions="Không hoàn vé.", ticket_sale_end_at=end))
    api_db.commit()
    body = c.get(f"/api/events/{ev.slug}").json()
    assert body["posterUrl"] == POSTER and body["bannerUrl"] is None and body["isOnline"] is True
    assert body["introImages"] == [POSTER]
    assert body["terms"] == "Không hoàn vé." and body["saleEndsAt"] == iso_vn(end)


def test_public_detail_defaults_for_old_events(c, ev):
    body = c.get(f"/api/events/{ev.slug}").json()
    assert (body["posterUrl"], body["bannerUrl"], body["isOnline"], body["terms"], body["saleEndsAt"]) == \
        (None, None, False, None, None)


def test_booking_after_sale_end_409(c, ev, api_db):
    api_db.execute(update(Event).where(Event.id == ev.id).values(
        ticket_sale_end_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
    api_db.commit()
    buyer = make_customer(api_db, "khach-dong-ban@x.vn")
    login(c, buyer.email)
    r = c.post("/api/orders", json={"slug": ev.slug, "showId": ev._test_show_id, "items": [{"tierId": "ve-1", "qty": 1}],
                                    "buyer": {"name": "Khách Thử", "email": buyer.email, "phone": "0912345678"},
                                    "method": "momo"})
    assert r.status_code == 409 and r.json() == {"error": "Đã hết thời gian bán vé"}


def test_cards_carry_poster_url(c, ev, api_db):
    """Thẻ sự kiện (danh sách / trang chủ) có posterUrl để thẻ hiện poster thay ảnh giữ chỗ"""
    api_db.execute(update(Event).where(Event.id == ev.id).values(poster_url=POSTER))
    api_db.commit()
    cards = c.get("/api/events", params={"organizer": 1, "limit": 200}).json()["events"]
    card = next(x for x in cards if x["slug"] == ev.slug)
    assert card["posterUrl"] == POSTER
