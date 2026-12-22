"""Hạn mức theo tài khoản phía đọc (spec 2026-11-11-one-tier-per-order): availability trả `held` khi đăng nhập;
"Tối đa mỗi đơn" của BTC trong khoảng 1–10; hạng cũ > 10 được kẹp về 10 khi đọc"""
import copy

import pytest
from fastapi import HTTPException
from sqlalchemy import update

from app.models.catalog import TicketTier
from app.services import manage
from tests.booking_helpers import event_id, insert_order, login, make_customer
from tests.resale_helpers import LIST_EVENT, future_show
from tests.test_api_venue_maps_builder import MAPS, MIXED


def avail(c, show):
    return {t["id"]: t for t in c.get(f"/api/events/{LIST_EVENT}/availability", params={"show": show}).json()["tiers"]}


def test_availability_held_when_logged_in(c, api, api_db):
    user = make_customer(api_db, "dang-giu-ve@x.vn")
    show = future_show(api_db, LIST_EVENT)
    insert_order(api_db, user, LIST_EVENT, show, items=[("thuong", 2)])
    api_db.commit()
    login(c, user.email)
    tiers = avail(c, show)
    assert tiers["thuong"]["held"] == 2 and tiers["vip"]["held"] == 0
    other = future_show(api_db, LIST_EVENT, 1)
    assert avail(c, other)["thuong"]["held"] == 0  # hạn mức theo từng suất


def test_availability_no_held_anonymous(api):
    show = None
    body = api.get(f"/api/events/{LIST_EVENT}/availability").json()
    assert body["tiers"] and all("held" not in t for t in body["tiers"]), (show, body)


def test_builder_max_per_order_range(c, logged_organizer):
    spec = copy.deepcopy(MIXED)
    spec["groups"][0]["maxPerOrder"] = 11
    r = c.post(MAPS, json=spec)
    assert r.status_code == 400 and "từ 1 đến 10" in r.json()["error"]
    spec["groups"][0]["maxPerOrder"] = 10
    assert c.post(MAPS, json=spec).status_code == 201


def test_list_tier_max_per_order_range():
    base = {"name": "Vé thường", "price": 100000, "quantity": 50}
    with pytest.raises(HTTPException) as e:
        manage._validated_tiers([base | {"maxPerOrder": 11}])
    assert e.value.status_code == 400 and "từ 1 đến 10" in e.value.detail
    assert manage._validated_tiers([base | {"maxPerOrder": 10}])[0]["max_per_order"] == 10


def test_tier_max_clamped_to_10(api, api_db):
    eid = event_id(api_db, LIST_EVENT)
    api_db.execute(update(TicketTier).where(TicketTier.event_id == eid, TicketTier.id == "vip").values(max_per_order=20))
    api_db.commit()
    try:
        tiers = {t["id"]: t for t in api.get(f"/api/events/{LIST_EVENT}").json()["tiers"]}
        assert tiers["vip"]["max"] == 10
    finally:
        api_db.execute(update(TicketTier).where(TicketTier.event_id == eid, TicketTier.id == "vip").values(max_per_order=6))
        api_db.commit()


def test_org_map_groups_clamp_legacy_max(c, logged_organizer, api_db):
    """Hạng giá sơ đồ cũ có max 15 → danh sách sơ đồ của BTC trả 10"""
    from app.models.catalog import MapGroup

    m = c.post(MAPS, json=copy.deepcopy(MIXED)).json()["map"]
    api_db.execute(update(MapGroup).where(MapGroup.map_id == m["id"]).values(max_per_order=15))
    api_db.commit()
    maps = {x["id"]: x for x in c.get(MAPS).json()["maps"]}
    assert {g["maxPerOrder"] for g in maps[m["id"]]["groups"]} == {10}
