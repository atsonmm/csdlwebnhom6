"""Đăng ký phải xác nhận email bằng mã 6 số (migration 0035)"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select, update

from app.config.settings import settings
from app.main import app
from app.middlewares.ratelimit import signup_code_quota
from app.models.signup_codes import SignupCode
from app.models.users import User
from app.services import money_codes
from fastapi.testclient import TestClient
from tests.auth_helpers import REGISTER, add_phone_user, sign_up
from tests.test_mailer import smtp  # noqa: F401  (fixture SMTP giả)

BODY = {"name": "An", "identifier": "an@x.vn", "password": "ve-thu-01"}


def ask(c, **over):
    return c.post(REGISTER, json=BODY | over)


def code_of(r) -> str:
    assert r.status_code == 202, r.text
    return r.json()["codeSent"]["devCode"]


def accounts(db) -> int:
    db.rollback()
    return db.scalar(select(func.count()).select_from(User).where(User.email == "an@x.vn"))


def test_no_account_until_the_code_is_right(c, auth_db):
    r = ask(c, identifier=" An@X.vn ")
    code = code_of(r)
    assert r.json() == {"codeSent": {"email": "an@x.vn", "expiresIn": 600, "resendIn": 30, "devCode": code}}
    assert accounts(auth_db) == 0 and c.get("/api/auth/me").json() == {"user": None} and "set-cookie" not in r.headers
    assert code not in auth_db.scalar(select(SignupCode.code_hash))
    assert ask(c, code=f" {code[:3]} {code[3:]} ").status_code == 201
    assert accounts(auth_db) == 1 and c.get("/api/auth/me").json()["user"]["email"] == "an@x.vn"
    assert auth_db.scalar(select(func.count()).select_from(SignupCode)) == 0


@pytest.mark.parametrize("bad", [
    "abc", "abc@", "@x.vn", "a@b", "a@b..com", "a..b@x.vn", ".a@x.vn", "a.@x.vn", "!!!@###.$$", "a b@x.vn", "a@x.vn\nBcc: b@x.vn", "ă@x.vn",
    "a@-x.vn", "a@x-.vn", "a@x.v", "a@x.123", "a@b@x.vn", "<script>@x.vn", "😀@x.vn", "x" * 65 + "@x.vn", "a@" + "x." * 130 + "vn", 123, None, ["a@x.vn"]])
def test_junk_email_is_refused(c, auth_db, bad):
    r = ask(c, identifier=bad)
    assert r.status_code == 400 and r.json() == {"error": "Email không hợp lệ"}
    assert auth_db.scalar(select(func.count()).select_from(SignupCode)) == 0


@pytest.mark.parametrize("good", ["a@x.vn", "nguyen.van-a_1+ve@x.vn", "21000001@hus.edu.vn", "a@mail-1.x.com.vn"])
def test_real_looking_email_is_accepted(c, auth_db, good):
    assert ask(c, identifier=good).status_code == 202


def test_phone_cannot_sign_up_but_old_account_still_logs_in(c, auth_db):
    r = ask(c, identifier="0912345678")
    assert r.status_code == 400 and "đăng ký bằng email" in r.json()["error"]
    add_phone_user(auth_db)
    assert c.post("/api/auth/login", json={"identifier": "0912345678", "password": "ve-thu-02"}).status_code == 200


def test_wrong_codes_run_out(c, auth_db):
    code = code_of(ask(c))
    wrong = "000000" if code != "000000" else "111111"
    for left in (4, 3, 2, 1):
        assert ask(c, code=wrong).json() == {"error": f"Mã xác nhận không đúng, còn {left} lần thử"}
    assert ask(c, code=wrong).json() == {"error": money_codes.DEAD}
    assert ask(c, code=code).status_code == 400
    assert accounts(auth_db) == 0


def test_expired_code(c, auth_db):
    code = code_of(ask(c))
    auth_db.execute(update(SignupCode).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
    auth_db.commit()
    assert ask(c, code=code).json() == {"error": money_codes.DEAD}
    assert accounts(auth_db) == 0


def test_code_belongs_to_one_email(c, auth_db):
    code = code_of(ask(c))
    assert ask(c, identifier="khac@x.vn", code=code).json() == {"error": money_codes.DEAD}


def test_resend_waits_then_old_code_dies(c, auth_db):
    old = code_of(ask(c))
    assert ask(c).status_code == 429
    auth_db.execute(update(SignupCode).values(created_at=datetime.now(timezone.utc) - timedelta(seconds=31)))
    auth_db.commit()
    new = code_of(ask(c))
    if new != old:
        assert ask(c, code=old).status_code == 400
    assert ask(c, code=new).status_code == 201


def test_one_mailbox_is_not_flooded(c, auth_db):
    for _ in range(signup_code_quota.max_calls):
        signup_code_quota.hit("an@x.vn")
    assert ask(c).status_code == 429
    assert ask(c, identifier="khac@x.vn").status_code == 202


def test_same_code_twice_at_once_makes_one_account(c, auth_db):
    code = code_of(ask(c))
    with ThreadPoolExecutor(2) as pool:
        got = sorted(pool.map(lambda _: TestClient(app).post(REGISTER, json=BODY | {"code": code}).status_code, range(2)))
    assert got[0] == 201 and got[1] in (400, 409)
    assert accounts(auth_db) == 1


def test_code_goes_by_email_and_is_not_shown(c, auth_db, smtp, monkeypatch):  # noqa: F811
    r = sign_up(c, name="Trúng Thưởng Lớn")
    assert r.status_code == 201
    code_mail, welcome = smtp.sent
    assert code_mail["To"] == "an@x.vn" and "246810" in code_mail.get_body(("plain",)).get_content()
    assert not any("Trúng Thưởng" in m.get_body(("plain",)).get_content() for m in smtp.sent)  # email chưa xác minh: không kèm tên tự nhập
    assert "devCode" not in ask(c, identifier="khac@x.vn").json()["codeSent"]


def test_mail_failure_leaves_nothing_behind(c, auth_db, smtp):  # noqa: F811
    smtp.fail = True
    r = ask(c)
    assert r.status_code == 503 and r.json() == {"error": money_codes.SEND_FAILED}
    assert auth_db.scalar(select(func.count()).select_from(SignupCode)) == 0
    smtp.fail = False
    assert ask(c).status_code == 202  # thử lại được ngay


def test_prod_without_smtp_says_so(c, auth_db, monkeypatch):
    monkeypatch.setattr(settings, "env", "prod")
    assert ask(c).status_code == 503
