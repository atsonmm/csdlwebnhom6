"""Nhập phá: rác vào MỌI ô của MỌI API ghi dữ liệu → không bao giờ được lỗi 500"""
import json
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.main import app
from app.middlewares.ratelimit import QUOTAS
from app.models.catalog import Event, VenueMap
from app.models.users import Organizer
from tests.api_helpers import drop_event
from tests.booking_helpers import login, make_customer

JUNK = ["", " ", "\u200b\u200b\u200b", "\ud800", "\x00", "\x07\x1b[31m", "\u202egnp.exe", "Z" + "\u0301" * 200, "😀" * 50, "A" * 5000, "'; DROP TABLE users;--",
        "<img src=x onerror=alert(1)>", "%s%n{{7*7}}", "data:image/png;base64,iVBORw0KGgo=", "2026-99-99", "99999-01-01T00:00", "１２３", "²", "٣",
        -1, 0, 1.5, 1e308, 10**30, True, None, [], {}, [None], ["\ud800"], [[[]]], {"a": {"b": []}}, [{}], [{"id": None}], {"\ud800": "\ud800"}]


def writes():
    spec = app.openapi()
    for path, ops in sorted(spec["paths"].items()):
        for method, op in ops.items():
            if method in ("get", "head") or "logout" in path or "upload" in path or "avatar" in path:
                continue
            ref = op.get("requestBody", {}).get("content", {}).get("application/json", {}).get("schema", {}).get("$ref")
            fields = list(spec["components"]["schemas"][ref.rsplit("/", 1)[1]].get("properties", {})) if ref else []
            yield method.upper(), path, fields


def fill(path: str) -> str:
    out = path
    while "{" in out:
        a, b = out.index("{"), out.index("}")
        out = out[:a] + "1" + out[b + 1:]
    return out


def send(cl, method, path, body):
    for q in QUOTAS:
        q.reset()
    return cl.request(method, path, content=json.dumps(body).encode(), headers={"content-type": "application/json"})


def report(crashed):
    assert not crashed, "\n" + "\n".join(map(str, crashed[:60])) + f"\n… {len(crashed)}"


@pytest.mark.parametrize("role", ["customer", "organizer", "admin"])
def test_no_junk_body_crashes_the_server(c, api_db, auth_db, role):
    """Mọi API ghi dữ liệu: cả thân toàn rác"""
    u = make_customer(api_db, "pha@x.vn")
    u.role = role
    if role == "organizer":
        api_db.add(Organizer(user_id=u.id, org_name="BTC phá", phone="0987654321"))
    api_db.commit()
    login(c, "pha@x.vn")
    cl = TestClient(app, raise_server_exceptions=False, cookies=dict(c.cookies))
    crashed = []
    for method, path, fields in writes():
        if role != "customer" and "/organizer" not in path and "/admin" not in path:
            continue  # phần chung đã thử bằng tài khoản khách
        for v in JUNK if fields else JUNK[:1]:
            body = {f: v for f in fields}
            r = send(cl, method, fill(path), body)
            if r.status_code >= 500:
                crashed.append((method, path, repr(v)[:60], r.status_code))
    report(crashed)


FORMS = {
    "register": ("POST", "/api/auth/register", {"name": "An Nguyễn", "identifier": "pha2@x.vn", "password": "ve-thu-01", "code": "123456"}),
    "profile": ("PATCH", "/api/auth/profile", {"name": "An Nguyễn", "email": "btc@x.vn", "phone": "0912345699", "birthDate": "2000-01-01", "gender": "male"}),
    "event": ("POST", "/api/organizer/events", {
        "title": "Rac Thu Nghiem", "category": "nhac-song", "city": "Hà Nội", "venue": "Nhà hát Lớn", "address": "1 Tràng Tiền", "date": "2030-01-05",
        "startTime": "19:30", "endTime": "22:00", "description": "Đêm nhạc thử nghiệm nhập dữ liệu rác.", "saleStart": "2029-12-01T08:00", "saleEnd": "2030-01-05T12:00",
        "terms": "Không hoàn vé", "isOnline": False, "layout": "list", "tiers": [{"name": "GA", "price": 200000, "quantity": 100, "perks": ""}]}),
    "org": ("PATCH", "/api/organizer/profile", {"orgName": "Công ty Thử", "description": "Giới thiệu", "logoUrl": None}),
    "map": ("POST", "/api/organizer/venue-maps", {
        "version": 3, "name": "Sơ đồ rác", "height": 600, "groups": [{"label": "A", "color": "#2a86a8", "maxPerOrder": 4, "perks": ""}], "decor": [],
        "zones": [{"label": "Khu A", "group": 0, "kind": "standing", "points": [[100, 100], [300, 100], [300, 300]], "capacity": 100}]}),
    "payout": ("PUT", "/api/organizer/payout", {"bankName": "Vietcombank", "accountNumber": "0123456789", "accountHolder": "NGUYEN VAN A", "password": "ve-thu-01"}),
}


@pytest.mark.parametrize("name", FORMS)
def test_one_junk_field_in_a_good_form(c, logged_organizer, api_db, name):
    """Form chính: mọi ô đúng, chỉ MỘT ô là rác (đi qua được các bước kiểm tra phía trước)"""
    method, path, good = FORMS[name]
    cl = TestClient(app, raise_server_exceptions=False, cookies=dict(c.cookies))
    crashed = []
    try:
        for field in good:
            variants = [good | {field: v} for v in JUNK]
            if isinstance(good[field], list) and good[field] and isinstance(good[field][0], dict):
                variants += [good | {field: [good[field][0] | {k: v}]} for k in good[field][0] for v in JUNK]
            for body in variants:
                r = send(cl, method, path, body)
                if r.status_code >= 500:
                    crashed.append((name, field, str(body[field])[:70], r.status_code))
    finally:
        api_db.rollback()
        for ev in api_db.scalars(select(Event).where(Event.organizer_id == logged_organizer.id)):
            drop_event(api_db, ev)
        api_db.execute(delete(VenueMap).where(VenueMap.organizer_id == logged_organizer.id))
        api_db.commit()
    report(crashed)


GETS = [p for p, ops in app.openapi()["paths"].items() if "get" in ops]


def test_junk_in_addresses_and_filters(c, logged_admin):
    """Gõ bậy trên thanh địa chỉ và ô lọc"""
    cl = TestClient(app, raise_server_exceptions=False, cookies=dict(c.cookies))
    crashed = []
    for path in GETS:
        params = [p["name"] for p in app.openapi()["paths"][path]["get"].get("parameters", []) if p["in"] == "query"]
        for v in ["", "\x00", "😀", "' OR 1=1", "-1", "99999999999999999999", "٣", "A" * 3000, "%", "2026-99-99"]:
            url = path
            while "{" in url:
                url = url[:url.index("{")] + quote(v or "x", safe="") + url[url.index("}") + 1:]
            for q in QUOTAS:
                q.reset()
            r = cl.get(url, params={k: v for k in params})
            if r.status_code >= 500:
                crashed.append((path, repr(v)[:40], r.status_code))
    report(crashed)
