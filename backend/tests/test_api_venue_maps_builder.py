"""BTC tự dựng sơ đồ VECTOR (0014): khu đứng + khu ngồi trên cùng sơ đồ, mẫu vector của sàn, bán vé gộp.
GET / POST / PUT / DELETE / duplicate /organizer/venue-maps"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app.main import app
from app.models.catalog import Event, MapSeat, MapZone, TicketTier, VenueMap
from app.models.sales import SeatHold, TierStock
from app.utils.timefmt import VN
from tests.api_helpers import drop_event
from tests.booking_helpers import login, make_customer

MAPS = "/api/organizer/venue-maps"
SQUARE = [[100, 100], [300, 100], [300, 250], [100, 250]]
MIXED = {"version": 3, "name": "Sân khấu Thử", "height": 600,
         "groups": [{"label": "VIP", "color": "#f2b705", "maxPerOrder": 4, "minAge": 16, "perks": "Quà tặng",
                     "policy": "Không hoàn vé."}, {"label": "GA"}],
         "decor": [{"kind": "stage", "label": "SÂN KHẤU", "points": [[400, 20], [600, 20], [600, 80], [400, 80]]}],
         "zones": [{"label": "GA Trái", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 50},
                   {"label": "Khối A", "group": 0, "kind": "seated",
                    "seating": {"x": 500, "y": 300, "rows": 2, "seatsPerRow": 5, "spacing": 20, "rowGap": 20,
                                "accessible": ["B5"], "removed": ["A3"]}}]}
OTHER = {"version": 3, "name": "Sân khấu ngoài trời", "height": 500, "groups": [{"label": "Thường"}],
         "zones": [{"label": "Khu A", "group": 0, "kind": "standing", "points": SQUARE, "capacity": 15}]}


@pytest.fixture(autouse=True)
def cleanup(api_db):
    yield
    api_db.rollback()
    for ev in api_db.scalars(select(Event).where(Event.slug.like("so-do-tu-tao%"))).all():
        drop_event(api_db, ev)
    for m in api_db.scalars(select(VenueMap).where(VenueMap.organizer_id.is_not(None))).all():
        api_db.delete(m)
    api_db.commit()


def create(c, spec=MIXED):
    r = c.post(MAPS, json=spec)
    assert r.status_code == 201, r.text
    return r.json()["map"]


def test_list_has_only_own_maps_no_templates(c, logged_organizer, api_db):
    body = c.get(MAPS).json()
    assert body == {"maps": []}  # 0014: không còn sơ đồ mẫu — BTC tự dựng
    assert api_db.scalar(select(func.count()).select_from(VenueMap).where(VenueMap.id.like("mau-%"))) == 0
    mine = create(c)
    listed = c.get(MAPS).json()["maps"]
    assert [m["id"] for m in listed] == [mine["id"]]
    m = listed[0]
    # 9 ghế (2 × 5, bỏ A3) + 50 chỗ đứng — khu NGỒI không bị cộng hai lần (capacity của khu + số ghế)
    assert (m["kind"], m["capacity"], m["events"], m["locked"], m["mine"]) == ("mixed", 59, 0, False, True)
    assert [(g["label"], g["capacity"], g["maxPerOrder"]) for g in m["groups"]] == [("VIP", 9, 4), ("GA", 50, 10)]


def test_vector_map_is_served(c, logged_organizer, api_db):
    m = create(c)
    pub = c.get(f"/api/maps/{m['id']}").json()
    assert (pub["kind"], pub["format"], pub["viewBox"]) == ("mixed", "vector", "0 0 1000 600")
    assert "imageUrl" not in pub and pub["decor"][0]["kind"] == "stage" and pub["rowLabels"][0]["text"] == "A"
    ga, blk = pub["zones"]
    assert (ga["id"], ga["kind"], ga["cap"], ga["shape"]["type"]) == ("ga-trai", "standing", 50, "poly")
    assert (blk["id"], blk["kind"], blk["cap"]) == ("khoi-a", "seated", 9)
    seats = {s["id"]: s for s in pub["seats"]}
    assert "khoi-a-A3" not in seats and len(seats) == 9
    assert seats["khoi-a-B5"]["type"] == "accessible" and "type" not in seats["khoi-a-A1"]
    assert seats["khoi-a-A1"] | {} == {"id": "khoi-a-A1", "x": 460, "y": 300, "row": "A", "num": 1, "section": "khoi-a",
                                      "group": "vip", "label": "Khối A · Hàng A · Ghế 1"}
    assert api_db.scalar(select(func.count()).select_from(MapZone).where(MapZone.map_id == m["id"], MapZone.kind == "seated")) == 1


def test_large_spec_is_accepted_but_other_routes_keep_20kb(c, logged_organizer):
    big = MIXED | {"zones": MIXED["zones"] + [
        {"label": f"Khối {i}", "group": 0, "kind": "seated",
         "points": [[10 + i, 10], [990, 10], [990, 590], [10, 590 - (i % 7)], *[[500 + k, 300] for k in range(40)]],
         "seating": {"x": 500, "y": 400, "rows": 1, "seatsPerRow": 1, "removed": [f"Z{n}" for n in range(1, 60)]}}
        for i in range(40)]}
    r = c.post(MAPS, json=big)
    assert len(r.request.content) > 20 * 1024 and r.status_code == 201, r.text
    too_big = c.post("/api/organizer/withdrawals", json={"note": "x" * 21 * 1024})
    assert too_big.status_code == 413


def test_put_replaces_map_while_unused(c, logged_organizer, api_db):
    m = create(c)
    r = c.put(f"{MAPS}/{m['id']}", json=OTHER)
    assert r.status_code == 200, r.text
    assert (r.json()["map"]["name"], r.json()["map"]["kind"], r.json()["map"]["capacity"]) == ("Sân khấu ngoài trời", "zones", 15)
    api_db.expire_all()
    assert api_db.scalar(select(func.count()).select_from(MapSeat).where(MapSeat.map_id == m["id"])) == 0


def _event_body(map_id: str, prices: dict, title="So Do Tu Tao Thu") -> dict:
    day = (datetime.now(VN) + timedelta(days=30)).date().isoformat()
    return {"title": title, "category": "nhac-song", "city": "Hà Nội", "venue": "Hội trường", "address": "",
            "date": day, "startTime": "19:30", "endTime": "22:00", "description": "Sự kiện dùng sơ đồ vector của BTC.",
            "layout": "mixed", "mapId": map_id, "prices": prices}


def _event_using(c, map_id, layout="mixed"):
    prices = {g: 300000 for g in c.get(f"/api/maps/{map_id}").json()["groups"]}
    r = c.post("/api/organizer/events", json=_event_body(map_id, prices) | {"layout": layout})
    assert r.status_code == 201, r.text
    return r.json()["event"]


def test_locked_map_put_delete_409_and_duplicate(c, logged_organizer):
    m = create(c)
    _event_using(c, m["id"])
    listed = c.get(MAPS).json()["maps"][0]
    assert (listed["events"], listed["locked"]) == (1, True)
    msg = {"error": "Sơ đồ đang được dùng cho sự kiện, hãy nhân bản để sửa"}
    r = c.put(f"{MAPS}/{m['id']}", json=MIXED)
    assert r.status_code == 409 and r.json() == msg
    r = c.request("DELETE", f"{MAPS}/{m['id']}", json={})
    assert r.status_code == 409 and r.json() == msg
    dup = c.post(f"{MAPS}/{m['id']}/duplicate", json={})
    assert dup.status_code == 201, dup.text
    copy = dup.json()["map"]
    assert copy["id"] != m["id"] and copy["name"] == "Sân khấu Thử (bản sao)" and copy["locked"] is False
    assert copy["spec"]["zones"] == m["spec"]["zones"]


def test_catalog_maps_cannot_be_copied(c, logged_organizer):
    assert c.post(f"{MAPS}/arena/duplicate", json={}).status_code == 404  # sơ đồ catalog cũ không phải của BTC


def test_delete_unused(c, logged_organizer, api_db):
    m = create(c)
    r = c.request("DELETE", f"{MAPS}/{m['id']}", json={})
    assert r.status_code == 200 and r.json() == {"deleted": True}
    assert api_db.get(VenueMap, m["id"]) is None


def test_other_organizer_map_404(c, logged_organizer, api_db, auth_db):
    m = create(c)
    other = make_customer(api_db, "btc-khac@x.vn")
    login(c, other.email)
    c.post("/api/organizer/register", json={"orgName": "BTC Khác", "phone": "0912345678", "description": ""})
    nf = {"error": "Không tìm thấy sơ đồ"}
    for call in (lambda: c.put(f"{MAPS}/{m['id']}", json=MIXED), lambda: c.request("DELETE", f"{MAPS}/{m['id']}", json={}),
                 lambda: c.post(f"{MAPS}/{m['id']}/duplicate", json={}), lambda: c.put(f"{MAPS}/mau-nha-thi-dau", json=MIXED),
                 lambda: c.request("DELETE", f"{MAPS}/arena", json={})):
        r = call()
        assert r.status_code == 404 and r.json() == nf
    assert c.get(MAPS).json()["maps"] == []


def test_customer_forbidden(c, api_db, auth_db):
    buyer = make_customer(api_db, "khach-so-do@x.vn")
    login(c, buyer.email)
    assert c.get(MAPS).status_code == 403
    assert c.post(MAPS, json=MIXED).status_code == 403


def test_cannot_use_other_or_template_map(c, logged_organizer, api_db):
    prices = {g: 300000 for g in c.get("/api/maps/arena").json()["groups"]}
    r = c.post("/api/organizer/events", json=_event_body("arena", prices, "So Do Tu Tao Mau") | {"layout": "zones"})
    assert r.status_code == 400 and r.json() == {"error": "Sơ đồ không hợp lệ"}
    m = create(c)
    wrong_layout = c.post("/api/organizer/events", json=_event_body(m["id"], {"vip": 300000, "ga": 200000}) | {"layout": "zones"})
    assert wrong_layout.status_code == 400  # kiểu bán phải khớp loại sơ đồ (mixed)


def test_legacy_template_event_still_editable(c, logged_organizer, api_db):
    """Sự kiện tạo trước 0012 đang dùng mẫu (arena): vẫn sửa được, vẫn thấy mẫu trong 'Sơ đồ của tôi'"""
    from app.services.org_maps import clone_map

    own = clone_map(api_db, "arena", logged_organizer.id)
    api_db.commit()
    eid = _event_using(c, own, layout="zones")["id"]
    api_db.execute(update(Event).where(Event.id == eid).values(map_id="arena"))
    api_db.commit()
    f = c.get(f"/api/organizer/events/{eid}").json()["form"]
    body = {k: f[k] for k in ("title", "category", "city", "venue", "address", "date", "startTime", "endTime",
                              "description", "saleStart", "layout", "mapId", "prices")} | {"description": "Mô tả mới cho sự kiện cũ dùng mẫu."}
    r = c.patch(f"/api/organizer/events/{eid}", json=body)
    assert r.status_code == 200, r.text
    assert "arena" in [m["id"] for m in c.get(MAPS).json()["maps"]]


# ------------------------------------------------------------------ bán vé trên sơ đồ gộp đứng + ngồi
def _approved_mixed_event(c, api_db):
    m = create(c)
    r = c.post("/api/organizer/events", json=_event_body(m["id"], {"vip": 900000, "ga": 300000}))
    assert r.status_code == 201, r.text
    eid = r.json()["event"]["id"]
    api_db.execute(update(Event).where(Event.id == eid).values(status="approved",
                                                               reviewed_at=datetime.now(timezone.utc) - timedelta(days=1)))
    api_db.commit()
    return eid, api_db.get(Event, eid).slug


def test_mixed_event_tiers_and_stock_rows(c, logged_organizer, api_db):
    eid, slug = _approved_mixed_event(c, api_db)
    tiers = {t.id: t for t in api_db.scalars(select(TicketTier).where(TicketTier.event_id == eid))}
    assert {(t.id, t.seated, t.capacity, t.price) for t in tiers.values()} == {("ga-trai", False, 50, 300000),
                                                                              ("vip", True, 9, 900000)}
    stock = api_db.scalars(select(TierStock.tier_id).where(TierStock.event_id == eid)).all()
    assert stock == ["ga-trai"]  # hạng bán theo ghế không có dòng kho
    detail = c.get(f"/api/events/{slug}").json()
    assert detail["layout"] == "mixed"
    assert {t["id"]: (t["seated"], t["remaining"]) for t in detail["tiers"]} == {"ga-trai": (False, 50), "vip": (True, 9)}
    # 0015: độ tuổi + chính sách + quyền lợi của hạng giá → hộp thoại chọn vé
    assert {t["id"]: (t["minAge"], t["policy"], t["perks"]) for t in detail["tiers"]} == {
        "ga-trai": (None, "", ""), "vip": (16, "Không hoàn vé.", "Quà tặng")}


def _order(slug, show, buyer_email, **over):
    return {"slug": slug, "showId": show, "buyer": {"name": "Khách Gộp", "email": buyer_email, "phone": "0912345678"},
            "method": "qr"} | over


def test_one_order_buys_standing_and_seats(c, logged_organizer, api_db, auth_db):
    eid, slug = _approved_mixed_event(c, api_db)
    show = c.get(f"/api/events/{slug}").json()["shows"][0]["id"]
    buyer = make_customer(api_db, "khach-gop@x.vn")
    login(c, buyer.email)
    both = c.post("/api/orders", json=_order(slug, show, buyer.email, items=[{"tierId": "ga-trai", "qty": 2}],
                                             seats=["khoi-a-B5", "khoi-a-A1"]))
    assert both.status_code == 400  # 2026-11-11: một đơn một hạng — khu đứng HOẶC ghế
    r = c.post("/api/orders", json=_order(slug, show, buyer.email, items=[{"tierId": "ga-trai", "qty": 2}]))
    assert r.status_code == 201, r.text
    r2 = c.post("/api/orders", json=_order(slug, show, buyer.email, seats=["khoi-a-B5", "khoi-a-A1"]))
    assert r2.status_code == 201, r2.text
    o = r2.json()["order"]
    assert r.json()["order"]["subtotal"] == 2 * 300000 and o["subtotal"] == 2 * 900000 and len(o["tickets"]) == 2
    assert sorted(t["seat"] for t in o["tickets"]) == ["Khối A · Hàng A · Ghế 1", "Khối A · Hàng B · Ghế 5 · Xe lăn"]
    avail = c.get(f"/api/events/{slug}/availability", params={"show": show}).json()
    assert {t["id"]: t["remaining"] for t in avail["tiers"]} == {"ga-trai": 48, "vip": 7}
    assert {"khoi-a-A1", "khoi-a-B5"} <= set(avail["unavailableSeats"])
    # mua thêm chỗ đứng / ghế ở đơn riêng; không chọn gì → 400; hạng ghế không mua theo số lượng
    assert c.post("/api/orders", json=_order(slug, show, buyer.email, items=[{"tierId": "ga-trai", "qty": 1}])).status_code == 201
    assert c.post("/api/orders", json=_order(slug, show, buyer.email, seats=["khoi-a-A2"])).status_code == 201
    none = c.post("/api/orders", json=_order(slug, show, buyer.email))
    assert none.status_code == 400 and none.json() == {"error": "Vui lòng chọn ít nhất 1 vé"}
    by_qty = c.post("/api/orders", json=_order(slug, show, buyer.email, items=[{"tierId": "vip", "qty": 1}]))
    assert by_qty.status_code == 400 and by_qty.json() == {"error": "Hạng vé không hợp lệ"}


def test_taken_seat_rolls_back_standing_stock(c, logged_organizer, api_db, auth_db):
    eid, slug = _approved_mixed_event(c, api_db)
    show = c.get(f"/api/events/{slug}").json()["shows"][0]["id"]
    buyer = make_customer(api_db, "khach-gop-2@x.vn")
    login(c, buyer.email)
    assert c.post("/api/orders", json=_order(slug, show, buyer.email, seats=["khoi-a-A1"])).status_code == 201
    r = c.post("/api/orders", json=_order(slug, show, buyer.email, items=[{"tierId": "ga-trai", "qty": 3}], seats=["khoi-a-A1"]))
    assert r.status_code == 409 and r.json()["error"].startswith("Ghế A1")
    api_db.expire_all()
    sold = api_db.scalar(select(TierStock.sold).where(TierStock.event_id == eid, TierStock.tier_id == "ga-trai"))
    assert sold == 0  # cả đơn bị huỷ: không trừ kho chỗ đứng


def test_parallel_mixed_orders_same_seat_one_wins(c, logged_organizer, api_db, auth_db):
    """2+ kết nối THẬT cùng mua 1 ghế: đúng 1 đơn thắng (2026-11-11: đơn một hạng nên không kèm chỗ đứng)"""
    eid, slug = _approved_mixed_event(c, api_db)
    show = c.get(f"/api/events/{slug}").json()["shows"][0]["id"]
    buyers = []
    for i in range(6):
        make_customer(api_db, f"gop-song-song-{i}@x.vn")
        cl = TestClient(app)
        login(cl, f"gop-song-song-{i}@x.vn")
        buyers.append((cl, f"gop-song-song-{i}@x.vn"))
    body = lambda email: _order(slug, show, email, seats=["khoi-a-B2"])  # noqa: E731
    with ThreadPoolExecutor(max_workers=6) as pool:
        codes = list(pool.map(lambda b: b[0].post("/api/orders", json=body(b[1])).status_code, buyers))
    assert codes.count(201) == 1 and codes.count(409) == 5, codes
    api_db.expire_all()
    assert api_db.scalar(select(TierStock.sold).where(TierStock.event_id == eid, TierStock.tier_id == "ga-trai")) == 0
    assert api_db.scalar(select(func.count()).select_from(SeatHold).where(SeatHold.event_id == eid)) == 1


def test_old_image_map_duplicates_as_is(c, logged_organizer, api_db):
    """Sơ đồ ẢNH kiểu cũ (0013, spec không có version) vẫn bán được; "Nhân bản" sao chép nguyên trạng"""
    from app.models.catalog import MapGroup

    old = VenueMap(id=f"btc{logged_organizer.id}-90", organizer_id=logged_organizer.id, kind="zones", name="Ảnh cũ", decor={},
                   image_url="/api/uploads/" + "c" * 32 + ".png",
                   spec={"kind": "zones", "name": "Ảnh cũ", "imageUrl": "/api/uploads/" + "c" * 32 + ".png"})
    api_db.add(old)
    api_db.flush()
    api_db.add(MapGroup(map_id=old.id, id="ga", label="GA", color="#ffffff", ink=True, max_per_order=10, perks="", sort_order=0))
    api_db.flush()
    api_db.add(MapZone(map_id=old.id, id="khu-a", label="Khu A", group_id="ga", capacity=30, shape={"type": "none"}, text=["Khu A"], sort_order=0))
    api_db.commit()
    r = c.post(f"{MAPS}/{old.id}/duplicate", json={})
    assert r.status_code == 201, r.text
    copy = r.json()["map"]
    assert (copy["kind"], copy["capacity"], copy["imageUrl"], copy["name"]) == ("zones", 30, old.image_url, "Ảnh cũ (bản sao)")
