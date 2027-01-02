"""Đăng ký Ban tổ chức có Admin duyệt (migration 0031)"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.main import app
from app.models.applications import OrganizerApplication as App
from app.models.audit import AdminAudit
from app.models.users import Organizer, User
from tests.application_helpers import COMPANY, PERSON
from tests.conftest import _login_as

REG, MINE, ADMIN = "/api/organizer/register", "/api/organizer/application", "/api/admin/organizer-applications"


@pytest.fixture
def admin(api, api_db, c, logged_customer):
    cl = TestClient(app)
    _login_as(api_db, cl, "quantri@x.vn", "admin")
    return cl


def send(c, body=COMPANY) -> dict:
    r = c.post(REG, json=body)
    assert r.status_code == 201, r.text
    return r.json()["application"]


def decide(admin, a, decision="approve", reason=""):
    return admin.post(f"{ADMIN}/{a['id']}/decide", json={"decision": decision, "reason": reason})


# ------------------------------------------------------------------ gửi hồ sơ
def test_submit_waits_for_review_and_keeps_customer_role(c, logged_customer, api_db):
    assert c.get(MINE).json() == {"application": None}
    a = send(c)
    assert a["status"] == "pending" and a["orgName"] == "Công ty ABC" and a["phone"] == "0912345678"
    assert a["email"] == "lienhe@abc.vn" and a["provinceName"] == "Thành phố Hà Nội" and a["code"] == f"HS-{a['id']:05d}"
    assert c.get(MINE).json()["application"] == a
    assert c.get("/api/auth/me").json()["user"]["role"] == "customer"
    assert c.get("/api/organizer/me").status_code == 403
    assert api_db.get(Organizer, logged_customer.id) is None


def test_individual_does_not_keep_tax_code(c, logged_customer):
    assert send(c, PERSON | {"taxCode": "0101234567"})["taxCode"] is None


@pytest.mark.parametrize("patch,msg", [
    ({"kind": "khac"}, "Vui lòng chọn cá nhân hoặc doanh nghiệp"),
    ({"orgName": "A"}, "Vui lòng nhập tên đơn vị tổ chức (2–80 ký tự)"),
    ({"orgName": "x" * 81}, "Vui lòng nhập tên đơn vị tổ chức (2–80 ký tự)"),
    ({"orgName": None}, "Vui lòng nhập tên đơn vị tổ chức (2–80 ký tự)"),
    ({"taxCode": "123"}, "Mã số thuế gồm 10 chữ số, hoặc 10 chữ số kèm -XXX của chi nhánh"),
    ({"category": "khong-co"}, "Vui lòng chọn lĩnh vực tổ chức chính"),
    ({"description": "Ngắn"}, "Giới thiệu đơn vị cần 30–500 ký tự"),
    ({"website": "javascript:alert(1)"}, "Website cần bắt đầu bằng http:// hoặc https://"),
    ({"contactName": ""}, "Vui lòng nhập họ tên người đại diện (2–60 ký tự)"),
    ({"phone": "123"}, "Số điện thoại liên hệ không hợp lệ"),
    ({"email": "sai"}, "Email liên hệ không hợp lệ"),
    ({"provinceCode": 999}, "Vui lòng chọn tỉnh / thành phố"),
    ({"provinceCode": True}, "Vui lòng chọn tỉnh / thành phố"),
    ({"address": "a"}, "Vui lòng nhập địa chỉ (5–200 ký tự)"),
    ({"payout": None}, "Vui lòng nhập tên ngân hàng"),
    ({"payout": COMPANY["payout"] | {"accountNumber": "12ab"}}, "Số tài khoản chỉ gồm 6–20 chữ số"),
    ({"acceptTerms": "true"}, "Bạn cần đồng ý với Điều khoản dành cho Ban tổ chức"),
])
def test_validation(c, logged_customer, api_db, patch, msg):
    r = c.post(REG, json=COMPANY | patch)
    assert r.status_code == 400 and r.json() == {"error": msg}
    assert api_db.scalar(select(func.count()).select_from(App).where(App.user_id == logged_customer.id)) == 0


@pytest.mark.parametrize("url", ["http://ke-xau.example/a.jpg", "/api/uploads/../../.env"])
def test_logo_must_be_an_uploaded_file(c, logged_customer, url):
    assert c.post(REG, json=COMPANY | {"logoUrl": url}).status_code == 400


def test_branch_tax_code_accepted(c, logged_customer):
    assert send(c, COMPANY | {"taxCode": "0101234567-001"})["taxCode"] == "0101234567-001"


def test_second_submit_while_pending_is_rejected(c, logged_customer):
    send(c)
    r = c.post(REG, json=COMPANY)
    assert r.status_code == 409 and r.json() == {"error": "Hồ sơ của bạn đang chờ duyệt"}


def test_database_allows_one_pending_per_account(db, make_user):
    from tests.application_helpers import COMPANY as B

    def row():
        return App(user_id=make_user.id, kind="individual", org_name="A", category_id="nhac-song", description="d", contact_name="n",
                   phone="0912345678", email="a@x.vn", province_code=1, address="d", bank_name=B["payout"]["bankName"],
                   bank_account_number="123456", bank_account_holder="N")

    from app.models.catalog import Category
    db.merge(Category(id="nhac-song", label="Nhạc sống"))
    db.add(row())
    db.flush()
    with pytest.raises(IntegrityError), db.begin_nested():
        db.add(row())
        db.flush()


def test_login_and_role_rules(api, c):
    assert c.post(REG, json=COMPANY).status_code == 401 and c.get(MINE).status_code == 401


def test_admin_and_organizer_cannot_submit(c, logged_admin):
    r = c.post(REG, json=COMPANY)
    assert r.status_code == 400 and r.json() == {"error": "Tài khoản quản trị không thể đăng ký làm Ban tổ chức"}


def test_existing_organizer_is_told_so(c, logged_organizer):
    r = c.post(REG, json=COMPANY)
    assert r.status_code == 409 and r.json() == {"error": "Tài khoản của bạn đã là Ban tổ chức"}


# ------------------------------------------------------------------ duyệt
def test_approve_creates_organizer_with_payout(c, admin, logged_customer, api_db):
    a = send(c)
    r = decide(admin, a)
    assert r.status_code == 200 and r.json() == {"ok": True, "status": "approved"}
    assert c.get("/api/auth/me").json()["user"]["role"] == "organizer"
    org = c.get("/api/organizer/me").json()["organizer"]
    assert org["orgName"] == "Công ty ABC" and org["payout"]["last4"] == "7890"
    log = api_db.scalar(select(AdminAudit).order_by(AdminAudit.id.desc()).limit(1))
    assert log.action == "organizer_approve" and "Công ty ABC" in log.summary


def test_reject_needs_reason_then_can_resubmit(c, admin, logged_customer):
    a = send(c)
    assert decide(admin, a, "reject", "ngắn").status_code == 400
    assert decide(admin, a, "reject", "Mã số thuế không khớp tên công ty").status_code == 200
    mine = c.get(MINE).json()["application"]
    assert mine["status"] == "rejected" and mine["rejectReason"] == "Mã số thuế không khớp tên công ty"
    assert c.get("/api/auth/me").json()["user"]["role"] == "customer"
    again = send(c)
    assert again["id"] != a["id"]
    row = admin.get(ADMIN).json()["applications"][-1]
    assert row["id"] == again["id"] and row["attempts"] == 2
    new, old = row["history"]
    assert new["status"] == "pending" and new["decidedBy"] is None
    assert old["id"] == a["id"] and old["rejectReason"] == "Mã số thuế không khớp tên công ty" and old["decidedBy"]


def test_decided_application_cannot_change(c, admin, logged_customer):
    a = send(c)
    decide(admin, a)
    r = decide(admin, a, "reject", "Đổi ý sau khi duyệt")
    assert r.status_code == 409 and r.json() == {"error": "Hồ sơ này đã được xử lý"}


def test_locked_account_cannot_be_approved(c, admin, logged_customer, api_db):
    a = send(c)
    admin.post(f"/api/admin/users/{logged_customer.id}/lock", json={"locked": True, "reason": "Nghi ngờ gian lận"})
    assert decide(admin, a).status_code == 409


@pytest.mark.parametrize("bad", ["0", "999999999", "abc", "99999999999999999999"])
def test_unknown_application_404(admin, bad):
    assert admin.post(f"{ADMIN}/{bad}/decide", json={"decision": "approve"}).status_code == 404


def test_customer_cannot_review(c, logged_customer):
    a = send(c)
    assert c.get(ADMIN).status_code == 403
    assert c.post(f"{ADMIN}/{a['id']}/decide", json={"decision": "approve"}).status_code == 403


def test_warnings_flag_shared_tax_code_and_bank_account(c, admin, logged_customer, api_db):
    send(c)
    other = TestClient(app)
    _login_as(api_db, other, "khac@x.vn", "customer")
    send(other)
    rows = [r for r in admin.get(ADMIN, params={"q": "ABC"}).json()["applications"]]
    assert len(rows) == 2 and rows[0]["account"]["email"] == "khach@x.vn"
    for r in rows:
        assert r["warnings"] == ["Mã số thuế trùng với hồ sơ của tài khoản khác", "Số tài khoản nhận tiền trùng với đơn vị khác"]


def test_warning_when_individual_holder_differs(c, admin, logged_customer):
    send(c, PERSON | {"payout": PERSON["payout"] | {"accountHolder": "TRAN THI B"}})
    assert admin.get(ADMIN).json()["applications"][0]["warnings"] == ["Tên chủ tài khoản khác tên người đại diện"]


@pytest.mark.parametrize("contact", ["Nguyễn Văn An", "Văn An"])
def test_individual_with_matching_holder_has_no_warning(c, admin, logged_customer, contact):
    send(c, PERSON | {"contactName": contact})
    row = admin.get(ADMIN).json()["applications"][0]
    assert row["warnings"] == [] and [x["ok"] for x in row["checks"]] == [True] * 3  # điểm đạt cũng được liệt kê
    assert row["account"]["google"] is False


# ------------------------------------------------------------------ logo
def test_customer_may_upload_logo_only(c, logged_customer):
    f = {"file": ("a.jpg", b"khong-phai-anh")}
    assert c.post("/api/organizer/upload?kind=poster", files=f).status_code == 403
    assert c.post("/api/organizer/upload?kind=logo", files=f).status_code == 400


# ------------------------------------------------------------------ sửa khi còn chờ duyệt
def test_edit_while_pending_keeps_the_same_application(c, admin, logged_customer):
    a = send(c)
    assert a["editedAt"] is None
    r = c.put(MINE, json=COMPANY | {"orgName": "Công ty XYZ", "payout": COMPANY["payout"] | {"accountNumber": "99998888"}})
    assert r.status_code == 200, r.text
    b = r.json()["application"]
    assert (b["id"], b["status"], b["createdAt"]) == (a["id"], "pending", a["createdAt"])
    assert b["orgName"] == "Công ty XYZ" and b["payout"]["accountNumber"] == "99998888" and b["editedAt"]
    assert c.get(MINE).json()["application"] == b
    row, = [x for x in admin.get(ADMIN).json()["applications"] if x["id"] == a["id"]]
    assert row["orgName"] == "Công ty XYZ" and row["attempts"] == 1


def test_bad_edit_changes_nothing(c, logged_customer):
    a = send(c)
    r = c.put(MINE, json=COMPANY | {"phone": "123"})
    assert r.status_code == 400 and r.json() == {"error": "Số điện thoại liên hệ không hợp lệ"}
    assert c.get(MINE).json()["application"] == a


def test_cannot_edit_without_a_pending_application(c, admin, logged_customer):
    assert c.put(MINE, json=COMPANY).status_code == 409  # chưa gửi
    a = send(c)
    assert decide(admin, a).status_code == 200
    assert c.put(MINE, json=COMPANY | {"orgName": "Tên khác"}).status_code == 409  # đã duyệt
    assert c.get(MINE).json()["application"]["orgName"] == "Công ty ABC"


def test_admin_must_see_the_latest_edit_before_deciding(c, admin, logged_customer, api_db):
    """Admin đang mở bản cũ thì khách đổi tài khoản nhận tiền: không được duyệt nhầm bản chưa xem"""
    a = send(c)
    b = c.put(MINE, json=COMPANY | {"payout": COMPANY["payout"] | {"accountNumber": "99998888"}}).json()["application"]
    url = f"{ADMIN}/{a['id']}/decide"
    for stale in (None, a["version"]):
        r = admin.post(url, json={"decision": "approve", "version": stale})
        assert r.status_code == 409 and "vừa sửa" in r.json()["error"]
    assert api_db.get(Organizer, logged_customer.id) is None
    assert admin.post(url, json={"decision": "approve", "version": b["version"]}).status_code == 200


def test_edit_needs_login(api, c):
    assert c.put(MINE, json=COMPANY).status_code == 401
