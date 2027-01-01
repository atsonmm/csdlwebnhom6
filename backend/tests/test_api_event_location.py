"""Bước 1 wizard (migration 0010): tỉnh / phường / số nhà của sự kiện + khối Ban tổ chức (tên, thông tin, logo)"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select, update

from app.config.settings import settings
from app.models.catalog import Event
from app.models.users import Organizer
from app.utils.timefmt import VN
from tests.api_helpers import drop_event

EVENTS = "/api/organizer/events"
DAY = (datetime.now(VN) + timedelta(days=30)).date()
HA_NOI, HOAN_KIEM, CUA_NAM, HCM, THU_DAU_MOT = 1, 70, 82, 79, 25747
LOGO = "/api/uploads/" + "d" * 32 + ".png"
BASE = {
    "title": "Dia Chi Su Kien Thu", "category": "nhac-song", "venue": "Nhà hát Lớn",
    "date": DAY.isoformat(), "startTime": "19:30", "endTime": "22:00",
    "description": "Đêm nhạc thử nghiệm địa chỉ chi tiết của wizard.",
    "tiers": [{"name": "GA", "price": 200000, "quantity": 100, "perks": ""}],
}
LOC = {"provinceCode": HA_NOI, "wardCode": HOAN_KIEM, "street": "1 Tràng Tiền"}


@pytest.fixture(autouse=True)
def drop_created(api_db):
    yield
    api_db.rollback()
    for ev in api_db.scalars(select(Event).where(Event.slug.like("dia-chi-su-kien-thu%"))):
        drop_event(api_db, ev)


def create(c, **over):
    return c.post(EVENTS, json=BASE | over)


def form_of(c, eid) -> dict:
    r = c.get(f"{EVENTS}/{eid}")
    assert r.status_code == 200, r.text
    return r.json()["form"]


def test_create_with_province_ward_street(c, logged_organizer, api_db):
    r = create(c, **LOC)
    assert r.status_code == 201, r.text
    eid = r.json()["event"]["id"]
    ev = api_db.get(Event, eid)
    assert (ev.city, ev.address, ev.province_code, ev.ward_code, ev.street) == \
        ("Hà Nội", "1 Tràng Tiền, Phường Hoàn Kiếm", HA_NOI, HOAN_KIEM, "1 Tràng Tiền")
    f = form_of(c, eid)
    assert (f["provinceCode"], f["wardCode"], f["street"], f["city"]) == (HA_NOI, HOAN_KIEM, "1 Tràng Tiền", "Hà Nội")


def test_province_without_ward_ok(c, logged_organizer, api_db):
    r = create(c, provinceCode=HCM, street="7 Công Trường Lam Sơn")
    assert r.status_code == 201, r.text
    ev = api_db.get(Event, r.json()["event"]["id"])
    assert (ev.city, ev.address, ev.ward_code) == ("TP.HCM", "7 Công Trường Lam Sơn", None)


@pytest.mark.parametrize("code", [99, "abc", 0, True, -1])
def test_bad_province_400(c, logged_organizer, code):
    r = create(c, provinceCode=code, street="1 Tràng Tiền")
    assert r.status_code == 400 and r.json() == {"error": "Tỉnh / thành phố không hợp lệ"}


@pytest.mark.parametrize("ward", [THU_DAU_MOT, 99999999, "x"])
def test_ward_not_in_province_400(c, logged_organizer, ward):
    r = create(c, provinceCode=HA_NOI, wardCode=ward, street="1 Tràng Tiền")
    assert r.status_code == 400 and r.json() == {"error": "Phường / xã không thuộc tỉnh / thành đã chọn"}


@pytest.mark.parametrize("street", ["", "x", "y" * 81])
def test_street_required_with_province(c, logged_organizer, street):
    r = create(c, provinceCode=HA_NOI, wardCode=HOAN_KIEM, street=street)
    assert r.status_code == 400 and r.json() == {"error": "Vui lòng nhập số nhà, tên đường (2–80 ký tự)"}


def test_online_clears_location(c, logged_organizer, api_db):
    r = create(c, isOnline=True, venue="Zoom", **LOC)
    assert r.status_code == 201, r.text
    ev = api_db.get(Event, r.json()["event"]["id"])
    assert (ev.city, ev.province_code, ev.ward_code, ev.street) == ("Online", None, None, None)


def test_old_city_text_payload_still_works(c, logged_organizer, api_db):
    r = create(c, city="Đà Lạt", address="Đồi Robin")
    assert r.status_code == 201, r.text
    ev = api_db.get(Event, r.json()["event"]["id"])
    assert (ev.city, ev.address, ev.province_code) == ("Đà Lạt", "Đồi Robin", None)


def _approve(api_db, eid):
    api_db.execute(update(Event).where(Event.id == eid).values(status="approved",
                                                               reviewed_at=datetime.now(timezone.utc) - timedelta(days=1)))
    api_db.commit()


def _body(c, eid, **over) -> dict:
    f = form_of(c, eid)
    keys = ("title", "category", "city", "venue", "address", "date", "startTime", "endTime", "description", "saleStart",
            "saleEnd", "layout", "isOnline", "provinceCode", "wardCode", "street")
    body = {k: f[k] for k in keys}
    body["tiers"] = [{k: t[k] for k in ("id", "name", "price", "quantity", "perks")} for t in f["tiers"]]
    return body | over


def test_limited_can_change_ward_street_not_province(c, logged_organizer, api_db):
    eid = create(c, **LOC).json()["event"]["id"]
    _approve(api_db, eid)
    r = c.patch(f"{EVENTS}/{eid}", json=_body(c, eid, wardCode=CUA_NAM, street="2 Hàng Bài"))
    assert r.status_code == 200, r.text
    api_db.expire_all()
    ev = api_db.get(Event, eid)
    assert (ev.ward_code, ev.street, ev.address) == (CUA_NAM, "2 Hàng Bài", "2 Hàng Bài, Phường Cửa Nam")
    moved = c.patch(f"{EVENTS}/{eid}", json=_body(c, eid, provinceCode=HCM, wardCode=None))
    assert moved.status_code == 409 and moved.json() == {"error": "Sự kiện đã duyệt không thể đổi thành phố"}


def test_legacy_event_without_province_still_editable(c, logged_organizer, api_db):
    eid = create(c, city="Đà Lạt", address="Đồi Robin").json()["event"]["id"]
    _approve(api_db, eid)
    r = c.patch(f"{EVENTS}/{eid}", json=_body(c, eid, address="Đồi Robin, cổng 2"))
    assert r.status_code == 200, r.text


# ------------------------------------------------------------------ khối Ban tổ chức + logo
ORG = {"orgName": "Công ty Âm Nhạc Thử", "description": "Đơn vị tổ chức hoà nhạc.", "logoUrl": LOGO}


def test_organizer_block_saved_and_public_logo(c, logged_organizer, api_db):
    r = create(c, organizer=ORG, **LOC)
    assert r.status_code == 201, r.text
    me = c.get("/api/organizer/me").json()["organizer"]
    assert (me["orgName"], me["description"], me["logoUrl"]) == (ORG["orgName"], ORG["description"], LOGO)
    eid = r.json()["event"]["id"]
    _approve(api_db, eid)
    slug = api_db.get(Event, eid).slug
    pub = c.get(f"/api/events/{slug}").json()["organizer"]
    assert pub.pop("id") == logged_organizer.id
    assert pub == {"name": ORG["orgName"], "bio": ORG["description"], "logoUrl": LOGO}


@pytest.mark.parametrize("org,msg", [
    (ORG | {"orgName": "A"}, "Vui lòng nhập tên ban tổ chức (2–80 ký tự)"),
    (ORG | {"orgName": "x" * 81}, "Vui lòng nhập tên ban tổ chức (2–80 ký tự)"),
    (ORG | {"description": "x" * 501}, "Thông tin ban tổ chức tối đa 500 ký tự"),
    (ORG | {"logoUrl": "https://evil.vn/logo.png"}, "Ảnh không hợp lệ"),
    ("abc", "Thông tin ban tổ chức không hợp lệ"),
])
def test_organizer_block_validation(c, logged_organizer, org, msg):
    r = create(c, organizer=org, **LOC)
    assert r.status_code == 400 and r.json() == {"error": msg}


def test_profile_patch(c, logged_organizer, api_db):
    r = c.patch("/api/organizer/profile", json=ORG | {"logoUrl": None})
    assert r.status_code == 200, r.text
    assert r.json()["organizer"] == {"orgName": ORG["orgName"], "description": ORG["description"], "logoUrl": None}
    api_db.expire_all()
    assert api_db.get(Organizer, logged_organizer.id).org_name == ORG["orgName"]
    bad = c.patch("/api/organizer/profile", json=ORG | {"orgName": ""})
    assert bad.status_code == 400 and bad.json() == {"error": "Vui lòng nhập tên ban tổ chức (2–80 ký tự)"}


def test_profile_requires_organizer(c, api_db, auth_db):
    from tests.booking_helpers import login, make_customer

    buyer = make_customer(api_db, "khach-profile@x.vn")
    login(c, buyer.email)
    assert c.patch("/api/organizer/profile", json=ORG).status_code == 403


def test_upload_logo_kind(c, logged_organizer, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    r = c.post("/api/organizer/upload?kind=logo", files={"file": ("logo.png", png, "image/png")})
    assert r.status_code == 201 and r.json()["url"].endswith(".png")
