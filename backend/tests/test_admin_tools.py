"""Công cụ vận hành của Admin (migration 0025): khoá tài khoản, nhật ký thao tác, tin bán lại đáng ngờ + gỡ tin"""
import pytest
from sqlalchemy import delete, select

from app.models.audit import AdminAudit
from app.models.resale import ResaleListing
from app.models.users import User
from tests.booking_helpers import PASSWORD, login, make_customer
from tests.resale_helpers import buy, face_price


@pytest.fixture
def admin(c, api_db, auth_db):
    a = make_customer(api_db, "quantri-tools@x.vn")
    a.role = "admin"
    api_db.execute(delete(AdminAudit))  # nhật ký không bị TRUNCATE giữa các test của cùng module
    api_db.commit()
    return a


def _log(db, action=None):
    q = select(AdminAudit).order_by(AdminAudit.id)
    rows = list(db.scalars(q))
    return [r for r in rows if action is None or r.action == action]


def test_requires_admin(c, api_db, auth_db):
    u = make_customer(api_db, "khach-tools@x.vn")
    login(c, u.email)
    for path in ("/api/admin/audit", "/api/admin/users", "/api/admin/resale-listings"):
        assert c.get(path).status_code == 403


def test_lock_blocks_login_and_revokes_sessions_and_logs(c, admin, api_db):
    victim = make_customer(api_db, "bi-khoa@x.vn")
    api_db.commit()
    login(c, victim.email)  # đăng nhập nạn nhân để có phiên
    assert c.get("/api/auth/me").json()["user"]["email"] == victim.email
    login(c, admin.email)
    r = c.post(f"/api/admin/users/{victim.id}/lock", json={"locked": True, "reason": "Nghi ngờ gian lận vé"})
    assert r.status_code == 200, r.text
    api_db.expire_all()
    assert api_db.get(User, victim.id).locked_at is not None
    assert [a.action for a in _log(api_db)] == ["user_lock"]
    # phiên của nạn nhân bị thu hồi; đăng nhập lại bị 403
    c.post("/api/auth/logout")
    r = c.post("/api/auth/login", json={"identifier": victim.email, "password": PASSWORD})
    assert r.status_code == 403 and "khoá" in r.json()["error"]
    # mở khoá → đăng nhập lại được
    login(c, admin.email)
    assert c.post(f"/api/admin/users/{victim.id}/lock", json={"locked": False}).status_code == 200
    api_db.expire_all()
    assert api_db.get(User, victim.id).locked_at is None
    assert [a.action for a in _log(api_db)] == ["user_lock", "user_unlock"]


def test_lock_validation(c, admin, api_db):
    victim = make_customer(api_db, "kiem-tra-khoa@x.vn")
    api_db.commit()
    login(c, admin.email)
    assert c.post(f"/api/admin/users/{victim.id}/lock", json={"locked": True, "reason": "ngắn"}).status_code == 400
    assert c.post(f"/api/admin/users/{admin.id}/lock", json={"locked": True, "reason": "khoá chính mình"}).status_code == 403
    assert c.post("/api/admin/users/999999/lock", json={"locked": True, "reason": "không tồn tại ai"}).status_code == 404
    assert c.post(f"/api/admin/users/{victim.id}/lock", json={"locked": False}).status_code == 409  # chưa khoá
    assert _log(api_db) == []


def test_users_list_filters(c, admin, api_db):
    make_customer(api_db, "tim-thay-abc@x.vn")
    api_db.commit()
    login(c, admin.email)
    body = c.get("/api/admin/users", params={"q": "tim-thay-abc"}).json()
    assert [u["email"] for u in body["users"]] == ["tim-thay-abc@x.vn"] and body["users"][0]["locked"] is False
    assert c.get("/api/admin/users", params={"role": "boss"}).status_code == 400
    assert all(u["role"] == "admin" for u in c.get("/api/admin/users", params={"role": "admin"}).json()["users"])


def test_low_price_listing_flagged_and_removed(c, admin, api_db):
    seller = make_customer(api_db, "nguoi-ban-tools@x.vn")
    _, codes = buy(api_db, seller, n=2)
    api_db.commit()
    face = face_price(api_db, codes[0])
    login(c, seller.email)
    r = c.post("/api/resale/listings", json={"ticketCodes": codes, "price": face // 3, "allowPartial": True})
    assert r.status_code == 201, r.text
    lid = r.json()["listing"]["id"]
    login(c, admin.email)
    low = {x["id"]: x for x in c.get("/api/admin/resale-listings", params={"flag": "low"}).json()["listings"]}
    assert "low_price" in low[lid]["flags"] and low[lid]["facePrice"] == face
    assert c.post(f"/api/admin/resale-listings/{lid}/remove", json={"reason": "x"}).status_code == 400
    r = c.post(f"/api/admin/resale-listings/{lid}/remove", json={"reason": "Giá bất thường, nghi lừa đảo"})
    assert r.status_code == 200 and r.json()["listing"]["status"] == "cancelled"
    api_db.expire_all()
    assert api_db.get(ResaleListing, lid).status == "cancelled"
    assert [a.action for a in _log(api_db, "listing_remove")] == ["listing_remove"]
    # gỡ lại → 409 (đã đóng)
    assert c.post(f"/api/admin/resale-listings/{lid}/remove", json={"reason": "gỡ lần hai"}).status_code == 409
    # vé được mở khoá: người bán đăng bán lại được
    login(c, seller.email)
    assert c.post("/api/resale/listings", json={"ticketCodes": codes, "price": face, "allowPartial": True}).status_code == 201


def test_audit_list_paging_and_filter(c, admin, api_db):
    victim = make_customer(api_db, "nhat-ky@x.vn")
    api_db.commit()
    login(c, admin.email)
    c.post(f"/api/admin/users/{victim.id}/lock", json={"locked": True, "reason": "Kiểm tra nhật ký"})
    body = c.get("/api/admin/audit").json()
    assert body["total"] == 1 and body["items"][0]["action"] == "user_lock" and body["items"][0]["adminName"]
    assert c.get("/api/admin/audit", params={"action": "user_unlock"}).json()["items"] == []
    assert c.get("/api/admin/audit", params={"action": "bogus"}).status_code == 400
