"""PUT /api/resale/payout — người bán lại lưu tài khoản nhận tiền một lần, yêu cầu rút luôn về tài khoản đó (như Ban tổ chức)"""
import pytest
from sqlalchemy import delete, select

from app.main import app
from app.middlewares.ratelimit import LoginLimiter, get_login_limiter
from app.models.payouts import ResaleWithdrawal, SellerPayoutAccount
from app.services import payout_accounts, withdrawals
from tests.api_helpers import with_code
from tests.booking_helpers import PASSWORD, login, make_customer
from tests.test_resale_escrow import after_event, sold_listing

URL = "/api/resale/payout"
BODY = {"bankName": "MB Bank", "accountNumber": "0123 456-789", "accountHolder": " Nguyễn  Văn Bán ", "password": PASSWORD}


@pytest.fixture(autouse=True)
def limiter(monkeypatch):
    fresh = LoginLimiter()
    monkeypatch.setitem(app.dependency_overrides, get_login_limiter, lambda: fresh)


@pytest.fixture
def seller(c, api, api_db, auth_db):
    u = make_customer(api_db, "tk-ban@x.vn")
    api_db.execute(delete(SellerPayoutAccount).where(SellerPayoutAccount.user_id == u.id))
    api_db.execute(delete(ResaleWithdrawal).where(ResaleWithdrawal.user_id == u.id))
    api_db.commit()
    login(c, u.email)
    return u


def put(c, **over):
    return with_code(lambda body: c.put(URL, json=body), BODY | over)


def number(api_db, user):
    return api_db.scalar(select(SellerPayoutAccount.bank_account_number).where(SellerPayoutAccount.user_id == user.id))


def test_first_call_only_sends_a_code(c, seller, api_db):
    r = c.put(URL, json=BODY)
    assert r.status_code == 202 and "codeSent" in r.json()
    assert number(api_db, seller) is None


def test_save_then_replace(c, seller, api_db):
    assert c.get("/api/resale/earnings").json()["account"] is None
    r = put(c)
    assert r.status_code == 200, r.text
    assert r.json() == {"hasPassword": True, "account": {"bankName": "MB Bank", "last4": "6789", "accountHolder": "NGUYEN VAN BAN"}}
    assert c.get("/api/resale/earnings").json()["account"] == r.json()["account"]
    assert put(c, accountNumber="99998888").json()["account"]["last4"] == "8888"
    assert number(api_db, seller) == "99998888"


@pytest.mark.parametrize("over, message", [
    ({"bankName": "Ngân hàng lạ"}, "Vui lòng chọn ngân hàng trong danh sách"),
    ({"accountNumber": "12345"}, "Số tài khoản chỉ gồm 6–20 chữ số"),
    ({"accountHolder": None}, "Vui lòng nhập tên chủ tài khoản"),
    ({"password": "saimatkhau"}, "Mật khẩu không đúng"),
])
def test_bad_input_saves_nothing(c, seller, api_db, over, message):
    r = put(c, **over)
    assert r.status_code == 400 and r.json() == {"error": message}
    assert number(api_db, seller) is None


def test_cannot_change_while_a_withdrawal_is_pending(c, seller, api_db):
    api_db.add(ResaleWithdrawal(user_id=seller.id, amount=60000, bank_name="ACB", account_no="111111", account_name="A"))
    api_db.commit()
    r = put(c)
    assert r.status_code == 409 and r.json() == {"error": payout_accounts.PENDING_MSG}


def test_login_required(c, api):
    c.cookies.clear()
    assert c.put(URL, json=BODY).status_code == 401


def test_withdraw_uses_only_the_saved_account(c, api, api_db, auth_db, monkeypatch):
    seller, *_ = sold_listing(api_db, "tk-ban-2@x.vn", "tk-mua-2@x.vn")
    after_event(monkeypatch)
    login(c, seller.email)
    send = lambda body: c.post("/api/resale/withdrawals", json=body)  # noqa: E731
    r = with_code(send, {"amount": 50000, "bankName": "ACB", "accountNo": "99999999", "accountName": "KE GIAN"})
    assert r.status_code == 409 and r.json() == {"error": withdrawals.NO_ACCOUNT_MSG}
    assert put(c).status_code == 200
    r = with_code(send, {"amount": 50000, "bankName": "ACB", "accountNo": "99999999", "accountName": "KE GIAN"})
    assert r.status_code == 201, r.text
    w = r.json()["withdrawal"]
    assert (w["bankName"], w["accountNo"], w["accountName"]) == ("MB Bank", "0123456789", "NGUYEN VAN BAN")
