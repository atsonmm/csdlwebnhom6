"""GET /api/organizer/me (đăng ký Ban tổ chức: test_api_applications.py)"""


def test_me_requires_organizer_role(c, logged_customer):
    r = c.get("/api/organizer/me")
    assert r.status_code == 403 and r.json() == {"error": "Tài khoản của bạn không có quyền truy cập khu vực này"}


def test_me_requires_login(api, c):
    assert c.get("/api/organizer/me").status_code == 401


def test_me_empty_shape(c, logged_organizer):
    body = c.get("/api/organizer/me").json()
    org = body["organizer"]
    assert org["code"] == f"ORG-{logged_organizer.id:05d}"
    assert org["orgName"] == "Công ty Sự kiện Thử" and org["phone"] == "0987654321" and org["description"] is None
    assert org["createdAt"].endswith("+07:00")
    assert body["events"] == [] and body["recentOrders"] == []
