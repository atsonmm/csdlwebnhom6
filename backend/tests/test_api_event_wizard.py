"""Wizard tạo sự kiện 4 bước (migration 0009): POST / PATCH /api/organizer/events nhận ảnh, Online/Offline, điều khoản,
giờ đóng bán, tối đa mỗi đơn từng hạng vé và thông tin nhận tiền; GET trả lại đủ để điền form sửa"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select, update

from app.config.rules import TIER_MAX_PER_ORDER
from app.models.catalog import Event, TicketTier
from app.utils.timefmt import VN
from tests.api_helpers import drop_event, save_account

EVENTS = "/api/organizer/events"
DAY = (datetime.now(VN) + timedelta(days=30)).date()
POSTER = "/api/uploads/" + "a" * 32 + ".jpg"
BANNER = "/api/uploads/" + "b" * 32 + ".png"
PAYOUT = {"bankName": "Vietcombank", "accountNumber": "0123456789", "accountHolder": "CONG TY THU", "branch": "Hà Nội"}
BASE = {
    "title": "Wizard Sự Kiện Thử", "category": "nhac-song", "city": "Hà Nội", "venue": "Nhà hát Lớn", "address": "1 Tràng Tiền",
    "date": DAY.isoformat(), "startTime": "19:30", "endTime": "22:00",
    "description": "Đêm nhạc thử nghiệm luồng wizard tạo sự kiện bốn bước.",
    "tiers": [{"name": "VIP", "price": 500000, "quantity": 20, "perks": "", "maxPerOrder": 4},
              {"name": "GA", "price": 200000, "quantity": 100, "perks": ""}],
}
FULL = BASE | {"posterUrl": POSTER, "bannerUrl": BANNER, "introImages": [BANNER, POSTER], "isOnline": False, "terms": "Không hoàn vé.\n\nMang CCCD.",
               "saleStart": f"{(DAY - timedelta(days=10)).isoformat()}T09:00",
               "saleEnd": f"{(DAY - timedelta(days=1)).isoformat()}T23:00"}


@pytest.fixture(autouse=True)
def drop_created(api_db):
    yield
    api_db.rollback()
    for ev in api_db.scalars(select(Event).where(Event.slug.like("wizard-su-kien-thu%"))):
        drop_event(api_db, ev)


def create(c, **over):
    return c.post(EVENTS, json=BASE | over)


def form_of(c, eid) -> dict:
    r = c.get(f"{EVENTS}/{eid}")
    assert r.status_code == 200, r.text
    return r.json()["form"]


def test_create_with_all_wizard_fields_roundtrip(c, logged_organizer):
    r = c.post(EVENTS, json=FULL)
    assert r.status_code == 201, r.text
    f = form_of(c, r.json()["event"]["id"])
    assert f["posterUrl"] == POSTER and f["bannerUrl"] == BANNER and f["isOnline"] is False
    assert f["introImages"] == [BANNER, POSTER]
    assert f["terms"] == "Không hoàn vé.\n\nMang CCCD." and f["saleEnd"] == FULL["saleEnd"]
    assert [t["maxPerOrder"] for t in f["tiers"]] == [4, TIER_MAX_PER_ORDER]  # không gửi → mặc định của sàn


def test_intro_images_validated(c, logged_organizer):
    assert create(c, introImages=[BANNER] * 2).status_code == 201  # trùng → gộp
    assert create(c, introImages="x").status_code == 400
    assert create(c, introImages=["https://evil.example/a.jpg"]).status_code == 400
    many = [f"/api/uploads/{i:032x}.jpg" for i in range(11)]
    assert create(c, introImages=many).status_code == 400


def test_at_most_10_images_in_description_and_intro_together(c, logged_organizer):
    imgs = [f"/api/uploads/{i:032x}.jpg" for i in range(11)]
    text = lambda n: "\n\n".join(["Giới thiệu đêm nhạc thử nghiệm."] + [f"![]({u})" for u in imgs[:n]])  # noqa: E731
    assert create(c, description=text(10), introImages=[]).status_code == 201
    r = create(c, description=text(11), introImages=[])
    assert r.status_code == 400 and r.json() == {"error": "Mỗi sự kiện tối đa 10 ảnh giới thiệu"}
    assert create(c, description=text(9), introImages=[BANNER, POSTER]).status_code == 400


def test_old_payload_still_works(c, logged_organizer):
    r = create(c)
    assert r.status_code == 201, r.text
    f = form_of(c, r.json()["event"]["id"])
    assert f["posterUrl"] is None and f["bannerUrl"] is None and f["introImages"] == [] and f["isOnline"] is False
    assert f["terms"] == "" and f["saleEnd"] == ""


@pytest.mark.parametrize("url", ["https://evil.vn/a.jpg", "javascript:alert(1)", "/api/uploads/../x.jpg",
                                 "/api/uploads/" + "a" * 32 + ".svg", 12])
def test_rejects_foreign_image_url(c, logged_organizer, url):
    r = create(c, posterUrl=url)
    assert r.status_code == 400 and r.json() == {"error": "Ảnh không hợp lệ"}
    assert create(c, bannerUrl=url).status_code == 400


def test_sale_end_validation(c, logged_organizer):
    before = create(c, saleStart=f"{(DAY - timedelta(days=3)).isoformat()}T09:00",
                    saleEnd=f"{(DAY - timedelta(days=4)).isoformat()}T09:00")
    assert before.status_code == 400 and before.json() == {"error": "Giờ đóng bán phải sau giờ mở bán"}
    after = create(c, saleEnd=f"{DAY.isoformat()}T20:00")
    assert after.status_code == 400 and after.json() == {"error": "Giờ đóng bán không được muộn hơn giờ diễn"}
    past = create(c, saleEnd="2020-01-01T10:00")
    assert past.status_code == 400 and past.json() == {"error": "Giờ đóng bán phải sau thời điểm hiện tại"}
    bad = create(c, saleEnd="ngày mai")
    assert bad.status_code == 400 and bad.json() == {"error": "Giờ đóng bán không hợp lệ"}


@pytest.mark.parametrize("value", [0, 11, "x"])
def test_max_per_order_range(c, logged_organizer, value):
    tiers = [{"name": "VIP", "price": 500000, "quantity": 20, "perks": "", "maxPerOrder": value}]
    r = create(c, tiers=tiers)
    assert r.status_code == 400 and r.json() == {"error": "Loại vé “VIP”: tối đa mỗi đơn từ 1 đến 10"}


def test_event_form_cannot_change_the_payout_account(c, logged_organizer, api_db):
    """Tài khoản nhận tiền chỉ đổi được ở PUT /organizer/payout (cần mật khẩu)"""
    save_account(api_db, logged_organizer.id)
    saved = c.get("/api/organizer/me").json()["organizer"]["payout"]
    assert saved == {"bankName": "Vietcombank", "last4": "6789", "accountHolder": "CONG TY SU KIEN THU"}
    r = create(c, payout=PAYOUT | {"accountNumber": "99999999"})
    assert r.status_code == 201, r.text
    eid = r.json()["event"]["id"]
    assert c.patch(f"{EVENTS}/{eid}", json=_patch_body(c, eid, payout=PAYOUT | {"accountNumber": "99999999"})).status_code == 200
    assert c.get("/api/organizer/me").json()["organizer"]["payout"] == saved


def test_terms_too_long(c, logged_organizer):
    r = create(c, terms="x" * 4001)
    assert r.status_code == 400 and r.json() == {"error": "Điều khoản tối đa 4000 ký tự"}


def test_online_event_defaults_city(c, logged_organizer, api_db):
    r = create(c, isOnline=True, city="", venue="Zoom", address="")
    assert r.status_code == 201, r.text
    ev = api_db.get(Event, r.json()["event"]["id"])
    assert ev.is_online is True and ev.city == "Online" and ev.venue == "Zoom"


def _approve(api_db, eid):
    api_db.execute(update(Event).where(Event.id == eid).values(status="approved",
                                                               reviewed_at=datetime.now(timezone.utc) - timedelta(days=1)))
    api_db.commit()


def _patch_body(c, eid, **over) -> dict:
    f = form_of(c, eid)
    keys = ("title", "category", "city", "venue", "address", "date", "startTime", "endTime", "description", "saleStart",
            "saleEnd", "layout", "posterUrl", "bannerUrl", "introImages", "isOnline", "terms", "contactEmail")
    body = {k: f[k] for k in keys}
    body["tiers"] = [{k: t[k] for k in ("id", "name", "price", "quantity", "perks", "maxPerOrder")} for t in f["tiers"]]
    return body | over


def test_contact_email_is_optional_and_editable_after_approval(c, logged_organizer, api_db):
    for bad in ("khong-phai-email", "a@x.vn,b@x.vn", "a,b@x.vn", "a@x.vn\nBcc: c@x.vn", "Tên <a@x.vn>", "a" * 250 + "@x.vn"):
        assert create(c, contactEmail=bad).status_code == 400, bad
    eid = create(c).json()["event"]["id"]
    assert form_of(c, eid)["contactEmail"] == ""
    _approve(api_db, eid)
    for value in ("hotro@btc.vn", ""):  # thêm rồi bỏ
        assert c.patch(f"{EVENTS}/{eid}", json=_patch_body(c, eid, contactEmail=value)).status_code == 200
        assert form_of(c, eid)["contactEmail"] == value


def test_limited_can_change_media_terms_maxperorder(c, logged_organizer, api_db):
    eid = create(c).json()["event"]["id"]
    _approve(api_db, eid)
    body = _patch_body(c, eid, posterUrl=POSTER, terms="Điều khoản mới")
    body["tiers"][0]["maxPerOrder"] = 2
    r = c.patch(f"{EVENTS}/{eid}", json=body)
    assert r.status_code == 200, r.text
    f = form_of(c, eid)
    assert f["posterUrl"] == POSTER and f["terms"] == "Điều khoản mới" and f["tiers"][0]["maxPerOrder"] == 2
    api_db.expire_all()
    assert api_db.scalar(select(TicketTier.max_per_order).where(TicketTier.event_id == eid, TicketTier.id == "ve-1")) == 2


def test_limited_cannot_toggle_online(c, logged_organizer, api_db):
    eid = create(c).json()["event"]["id"]
    _approve(api_db, eid)
    r = c.patch(f"{EVENTS}/{eid}", json=_patch_body(c, eid, isOnline=True))
    assert r.status_code == 409 and r.json() == {"error": "Sự kiện đã duyệt không thể đổi hình thức Online / Offline"}


def test_full_edit_saves_wizard_fields(c, logged_organizer):
    eid = create(c).json()["event"]["id"]
    body = _patch_body(c, eid, bannerUrl=BANNER, isOnline=True, city="", venue="Google Meet",
                       saleEnd=f"{(DAY - timedelta(days=1)).isoformat()}T12:00")
    r = c.patch(f"{EVENTS}/{eid}", json=body)
    assert r.status_code == 200, r.text
    f = form_of(c, eid)
    assert f["bannerUrl"] == BANNER and f["isOnline"] is True and f["city"] == "Online"
    assert f["saleEnd"] == f"{(DAY - timedelta(days=1)).isoformat()}T12:00"


def test_me_payout_null_when_never_set(c, logged_organizer):
    assert c.get("/api/organizer/me").json()["organizer"]["payout"] is None
