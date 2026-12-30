"""PUT /api/organizer/payout — tài khoản nhận tiền: cần mật khẩu, không đổi khi có yêu cầu rút đang chờ, có email báo"""
import re
from pathlib import Path

import pytest
from sqlalchemy import delete

from app.main import app
from app.middlewares.ratelimit import LoginLimiter, get_login_limiter
from app.models.money_codes import MoneyCode
from app.models.payouts import Withdrawal
from app.models.users import Organizer, User
from app.services import payout_accounts, payments
from app.utils.security import NO_PASSWORD
from tests.api_helpers import save_account, with_code
from tests.booking_helpers import PASSWORD

URL = "/api/organizer/payout"
BODY = {"bankName": "MB Bank", "accountNumber": "0123 456-789", "accountHolder": " Công ty  Đại Phát ", "password": PASSWORD}


@pytest.fixture(autouse=True)
def limiter():
    fresh = LoginLimiter()
    app.dependency_overrides[get_login_limiter] = lambda: fresh
    yield
    app.dependency_overrides.pop(get_login_limiter, None)


@pytest.fixture
def org(c, logged_organizer, api_db):
    from tests.booking_helpers import _PW_HASH

    api_db.get(User, logged_organizer.id).password_hash = _PW_HASH
    api_db.commit()
    yield logged_organizer
    api_db.rollback()
    api_db.execute(delete(Withdrawal).where(Withdrawal.organizer_id == logged_organizer.id))
    api_db.commit()


def put(c, **over):
    return with_code(lambda body: c.put(URL, json=body), BODY | over)


def saved_number(api_db, org):
    api_db.expire_all()
    return api_db.get(Organizer, org.id).bank_account_number


def test_save_cleans_input_and_hides_the_number(c, org, api_db):
    r = put(c)
    assert r.status_code == 200, r.text
    assert r.json() == {"hasPassword": True, "account": {"bankName": "MB Bank", "last4": "6789", "accountHolder": "CONG TY DAI PHAT"}}
    assert saved_number(api_db, org) == "0123456789"
    assert c.get("/api/organizer/withdrawals").json()["account"] == r.json()["account"]


@pytest.mark.parametrize("over, message", [
    ({"bankName": "Ngân hàng lạ"}, "Vui lòng chọn ngân hàng trong danh sách"),
    ({"accountNumber": "12ab5678"}, "Số tài khoản chỉ gồm 6–20 chữ số"),
    ({"accountNumber": "12345"}, "Số tài khoản chỉ gồm 6–20 chữ số"),
    ({"accountHolder": "A"}, "Vui lòng nhập tên chủ tài khoản"),
    ({"accountHolder": None}, "Vui lòng nhập tên chủ tài khoản"),
    ({"password": "saimatkhau"}, "Mật khẩu không đúng"),
    ({"password": None}, "Mật khẩu không đúng"),
])
def test_bad_input_changes_nothing(c, org, api_db, over, message):
    save_account(api_db, org.id, "111111")
    r = put(c, **over)
    assert r.status_code == 400 and r.json() == {"error": message}
    assert saved_number(api_db, org) == "111111"


def test_password_guessing_is_locked(c, org, api_db):
    for _ in range(5):
        assert put(c, password="sai").status_code == 400
    assert put(c).status_code == 429
    assert saved_number(api_db, org) is None


def test_google_only_account_needs_just_the_code(c, org, api_db):
    api_db.get(User, org.id).password_hash = NO_PASSWORD
    api_db.commit()
    assert c.get("/api/organizer/withdrawals").json()["hasPassword"] is False
    assert c.put(URL, json=BODY | {"password": ""}).status_code == 202
    assert saved_number(api_db, org) is None  # chưa nhập mã thì chưa đổi
    api_db.execute(delete(MoneyCode))
    api_db.commit()
    assert put(c, password="").status_code == 200
    assert saved_number(api_db, org) == "0123456789"


def test_locked_while_a_withdrawal_is_pending(c, org, api_db):
    save_account(api_db, org.id, "111111")
    api_db.add(Withdrawal(organizer_id=org.id, amount=50000, bank_name="ACB", account_no="111111", account_name="A B"))
    api_db.commit()
    r = put(c)
    assert r.status_code == 409 and r.json() == {"error": payout_accounts.PENDING_MSG}
    assert saved_number(api_db, org) == "111111"


def test_customers_cannot_set_it(c, logged_customer):
    assert put(c).status_code == 403


def test_bank_list_matches_the_web_and_payments():
    js = (Path(__file__).resolve().parents[2] / "frontend/src/constants/banks.js").read_text(encoding="utf-8")
    assert re.findall(r"'([^']+)'", js) == list(payout_accounts.BANKS)
    for bank_bin, name in payments.BANKS.values():
        assert payout_accounts.bin_of(name) == bank_bin
    assert payout_accounts.bin_of("vietcombank ") == payout_accounts.bin_of("VCB") == "970436"
    assert payout_accounts.bin_of("abc") is None
