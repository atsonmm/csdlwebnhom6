"""Mã xác nhận qua email cho thao tác tiền (migration 0032)"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.money_codes import MoneyCode
from app.models.payouts import Withdrawal
from app.models.users import Organizer, User
from app.services import mailer, money_codes
from tests.api_helpers import drop_event, make_org_event, save_account
from tests.booking_helpers import insert_order, make_customer

URL = "/api/organizer/withdrawals"


@pytest.fixture
def org(c, logged_organizer, api_db):
    """Ban tổ chức đang đăng nhập, có 190.000 ₫ rút được"""
    save_account(api_db, logged_organizer.id)
    ev = make_org_event(api_db, slug="ma-xac-nhan", organizer_id=logged_organizer.id, reviewed_at=datetime.now(timezone.utc) - timedelta(days=20),
                        starts_at=datetime.now(timezone.utc) - timedelta(days=3))
    insert_order(api_db, make_customer(api_db, "khach-ma@x.vn"), ev.slug, ev._test_show_id, [("ve-1", 1)])
    api_db.commit()
    yield logged_organizer
    api_db.rollback()
    api_db.execute(delete(MoneyCode))
    api_db.execute(delete(Withdrawal).where(Withdrawal.organizer_id == logged_organizer.id))
    api_db.commit()
    drop_event(api_db, ev)


def ask(c, amount=60000, **over):
    return c.post(URL, json={"amount": amount, **over})


def code_of(r) -> str:
    assert r.status_code == 202, r.text
    return r.json()["codeSent"]["devCode"]


def count(api_db, org) -> int:
    api_db.rollback()
    return api_db.scalar(select(func.count()).select_from(Withdrawal).where(Withdrawal.organizer_id == org.id))


def test_first_call_only_sends_a_code(c, org, api_db):
    r = ask(c)
    code = code_of(r)
    assert r.json()["codeSent"] == {"email": "bt***@x.vn", "expiresIn": 600, "resendIn": 30, "devCode": code}
    assert count(api_db, org) == 0
    saved = api_db.scalar(select(MoneyCode))
    assert code not in (saved.code_hash, saved.payload_hash) and len(saved.code_hash) == 64
    assert ask(c, code=f" {code[:3]} {code[3:]} ").status_code == 201  # chép từ thư kèm dấu cách vẫn nhận
    assert count(api_db, org) == 1
    r = ask(c, code=code)  # dùng lại
    assert r.status_code == 400 and r.json() == {"error": money_codes.DEAD}
    assert count(api_db, org) == 1


def test_wrong_codes_run_out(c, org, api_db):
    code = code_of(ask(c))
    wrong = "000000" if code != "000000" else "111111"
    for left in (4, 3, 2, 1):
        r = ask(c, code=wrong)
        assert r.status_code == 400 and r.json() == {"error": f"Mã xác nhận không đúng, còn {left} lần thử"}
    assert ask(c, code=wrong).json() == {"error": money_codes.DEAD}
    assert ask(c, code=code).status_code == 400  # hết lượt thì mã đúng cũng hỏng
    assert count(api_db, org) == 0


@pytest.mark.parametrize("amount, account", [(190000, None), (60000, "99999999")])
def test_code_is_tied_to_amount_and_account(c, org, api_db, amount, account):
    code = code_of(ask(c))
    if account:
        save_account(api_db, org.id, account)
    r = ask(c, amount, code=code)
    assert r.status_code == 400 and r.json() == {"error": money_codes.CHANGED}
    assert count(api_db, org) == 0


def test_expired_code(c, org, api_db):
    code = code_of(ask(c))
    api_db.execute(update(MoneyCode).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
    api_db.commit()
    assert ask(c, code=code).json() == {"error": money_codes.DEAD}


def test_code_for_one_action_does_not_open_another(c, org, api_db):
    code = code_of(ask(c))
    body = {"bankName": "ACB", "accountNumber": "99999999", "accountHolder": "KE GIAN", "password": "x"}
    assert c.put("/api/organizer/payout", json=body | {"code": code}).status_code == 400
    api_db.expire_all()
    assert api_db.get(Organizer, org.id).bank_account_number == "0123456789"


def test_resend_waits_then_replaces_the_old_code(c, org, api_db):
    first = code_of(ask(c))
    r = ask(c)
    assert r.status_code == 429 and "Vui lòng chờ" in r.json()["error"]
    api_db.execute(update(MoneyCode).values(created_at=datetime.now(timezone.utc) - timedelta(seconds=31)))
    api_db.commit()
    second = code_of(ask(c))
    if first != second:
        assert ask(c, code=first).status_code == 400
    assert ask(c, code=second).status_code == 201


def test_failed_action_does_not_burn_the_code(c, org, api_db):
    code = code_of(ask(c))
    api_db.add(Withdrawal(organizer_id=org.id, amount=180000, bank_name="ACB", account_no="111111", account_name="A B"))
    api_db.commit()
    assert ask(c, code=code).status_code == 409  # số dư vừa hết
    api_db.execute(delete(Withdrawal).where(Withdrawal.organizer_id == org.id))
    api_db.commit()
    assert ask(c, code=code).status_code == 201


def test_no_email_or_no_mail_server(c, org, api_db, monkeypatch):
    with monkeypatch.context() as m:
        m.setattr(settings, "env", "prod")  # chạy thật mà chưa cấu hình SMTP: không bao giờ trả mã ra web
        r = ask(c)
        assert r.status_code == 503 and "devCode" not in r.text
    with monkeypatch.context() as m:
        m.setattr(mailer, "configured", lambda: True)
        m.setattr(mailer, "send_all", lambda _msgs: 0)
        r = ask(c)
        assert r.status_code == 503 and r.json() == {"error": money_codes.SEND_FAILED}
    code_of(ask(c))  # gửi hỏng thì không phải chờ 30 giây
    u = api_db.get(User, org.id)
    u.email, u.phone = None, "0912000111"
    api_db.commit()
    r = ask(c)
    assert r.status_code == 409 and r.json() == {"error": money_codes.NO_EMAIL}


def test_same_code_used_twice_at_once(c, org, api_db, engine):
    """Hai yêu cầu cùng một mã chạy song song → chỉ một yêu cầu rút"""
    code = code_of(ask(c))
    uid = org.id

    def go(_):
        with Session(engine) as db:
            def action():
                w = Withdrawal(organizer_id=uid, amount=60000, bank_name="Vietcombank", account_no="0123456789", account_name="CONG TY SU KIEN THU")
                db.add(w)
                db.flush()
                return money_codes.Done({}, w.bank_name, w.account_no, w.account_name, w.amount)
            try:
                return money_codes.guard(db, db.get(User, uid), "withdraw", code, action)[1]
            except HTTPException as e:
                return e.status_code

    with ThreadPoolExecutor(4) as pool:
        out = list(pool.map(go, range(4)))
    assert out.count(True) == 1 and out.count(400) == 3
    assert count(api_db, org) == 1
