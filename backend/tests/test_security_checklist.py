"""Bản vá 01/01/2027 cho các mục còn thiếu của checklist pentest: 2 lớp, phiên Quản trị, mật khẩu phổ biến, hạn mức chung, dung lượng ảnh, cảnh báo"""
import os
import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app import clean_uploads
from app.config.settings import settings
from app.main import app
from app.middlewares import ratelimit
from app.middlewares.auth import sha256_hex
from app.middlewares.ratelimit import LoginLimiter, RequestQuota, get_login_limiter
from app.models.audit import AdminAudit
from app.models.security import RateCounter, UploadedFile
from app.models.users import PasswordReset, User, UserSession
from app.services import alerts, google_auth, mailer, totp, uploads
from tests.booking_helpers import PASSWORD, login, make_customer
from tests.images import make

SETUP, ENABLE, DISABLE = (f"/api/admin/totp/{x}" for x in ("setup", "enable", "disable"))


@pytest.fixture
def limiter():
    fresh = LoginLimiter()
    app.dependency_overrides[get_login_limiter] = lambda: fresh
    yield fresh
    app.dependency_overrides.pop(get_login_limiter, None)


@pytest.fixture
def admin(c, api_db, auth_db, limiter):
    a = make_customer(api_db, "quantri-2lop@x.vn")
    a.role = "admin"
    api_db.commit()
    login(c, a.email)
    return a


def now_step() -> int:
    return int(time.time()) // totp.STEP


def turn_on(c) -> str:
    secret = c.post(SETUP, json={"password": PASSWORD}).json()["secret"]
    assert c.post(ENABLE, json={"code": totp.code_at(secret, now_step() - 1)}).status_code == 200
    return secret


def sign_in(c, **extra):
    return c.post("/api/auth/login", json={"identifier": "quantri-2lop@x.vn", "password": PASSWORD, **extra})


# ------------------------------------------------ xác thực 2 lớp
def test_totp_matches_rfc_6238():
    secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"  # "12345678901234567890", phụ lục B của RFC
    assert [totp.code_at(secret, t // 30) for t in (59, 1111111109, 20000000000)] == ["287082", "081804", "353130"]


def test_second_factor_is_required_once_enabled(c, api, admin, api_db):
    secret = turn_on(c)
    other = TestClient(app)
    r = sign_in(other)
    assert r.status_code == 202 and r.json() == {"otpRequired": True} and "set-cookie" not in r.headers
    assert other.get("/api/admin/overview").status_code == 401
    assert sign_in(other, otp="000000" if totp.code_at(secret, now_step()) != "000000" else "111111").status_code == 401
    code = totp.code_at(secret, now_step())
    assert sign_in(other, otp=f"{code[:3]} {code[3:]}").status_code == 200
    assert other.get("/api/admin/overview").status_code == 200
    assert sign_in(TestClient(app), otp=code).status_code == 401  # một mã không dùng được hai lần


def test_wrong_codes_lock_the_login(c, admin):
    turn_on(c)
    other = TestClient(app)
    for _ in range(5):
        assert sign_in(other, otp="abcdef").status_code == 401
        sign_in(other)  # đúng mật khẩu nhưng chưa có mã: không được xoá bộ đếm
    assert sign_in(other, otp="abcdef").status_code == 429


def test_setup_needs_password_and_is_inactive_until_enabled(c, admin, api_db):
    assert c.post(SETUP, json={"password": "sai-mat-khau"}).status_code == 400
    assert c.post(SETUP, json={"password": PASSWORD}).json()["uri"].startswith("otpauth://totp/TicketNow%3Aquantri-2lop%40x.vn?secret=")
    assert c.post(ENABLE, json={"code": "abc"}).status_code == 400
    assert c.get("/api/admin/totp").json() == {"enabled": False}
    assert sign_in(TestClient(app)).status_code == 200


def test_enable_signs_out_other_devices_and_disable_needs_both(c, admin, api_db):
    other = TestClient(app)
    login(other, admin.email)
    secret = turn_on(c)
    assert other.get("/api/auth/me").json()["user"] is None and c.get("/api/auth/me").json()["user"]
    assert c.post(SETUP, json={"password": PASSWORD}).status_code == 409  # phiên bị chiếm không thay được khoá
    code = totp.code_at(secret, now_step())
    assert c.post(DISABLE, json={"password": "sai-mat-khau", "code": code}).status_code == 400
    assert c.post(DISABLE, json={"password": PASSWORD, "code": "abc"}).status_code == 400
    assert c.post(DISABLE, json={"password": PASSWORD, "code": code}).json() == {"enabled": False}
    actions = api_db.scalars(select(AdminAudit.action).where(AdminAudit.admin_id == admin.id).order_by(AdminAudit.id)).all()
    assert actions == ["totp_enable", "totp_disable"]


def test_password_reset_does_not_bypass_second_factor(c, admin, api_db):
    turn_on(c)
    api_db.add(PasswordReset(token_hash=sha256_hex("tok"), user_id=admin.id,
                             expires_at=datetime.now(timezone.utc) + timedelta(minutes=5)))
    api_db.commit()
    thief = TestClient(app)
    r = thief.post("/api/auth/reset", json={"token": "tok", "password": "mat-khau-moi-9"})
    assert r.status_code == 200 and r.json() == {"user": None, "otpRequired": True}
    assert thief.get("/api/auth/me").json()["user"] is None


def test_google_login_does_not_bypass_second_factor(c, admin, api_db, monkeypatch):
    secret = turn_on(c)
    monkeypatch.setattr(google_auth, "verify", lambda _t: {"sub": "g-1", "email": admin.email, "name": "Quản trị"})
    other = TestClient(app)
    body = {"credential": "x", "password": PASSWORD}
    assert other.post("/api/auth/google", json=body).status_code == 202
    api_db.expire_all()
    assert api_db.get(User, admin.id).google_sub is None  # chưa qua lớp hai thì chưa liên kết
    assert other.post("/api/auth/google", json=body | {"otp": totp.code_at(secret, now_step())}).status_code == 200


# ------------------------------------------------ phiên, mật khẩu
def test_admin_session_is_12_hours_and_customer_30_days(c, admin, api_db):
    def left(uid):
        return api_db.scalar(select(UserSession.expires_at).where(UserSession.user_id == uid)) - datetime.now(timezone.utc)

    assert timedelta(hours=11, minutes=59) < left(admin.id) <= timedelta(hours=12)
    u = make_customer(api_db, "khach-phien@x.vn")
    login(TestClient(app), u.email)
    assert left(u.id) > timedelta(days=29)


def test_change_password_signs_out_other_devices(c, api_db, auth_db, limiter):
    u = make_customer(api_db, "doi-mk@x.vn")
    other = TestClient(app)
    login(c, u.email), login(other, u.email)
    assert c.post("/api/auth/password", json={"current": PASSWORD, "password": "Mat-khau-moi-9"}).status_code == 200
    assert c.get("/api/auth/me").json()["user"] and other.get("/api/auth/me").json()["user"] is None


def test_change_password_cannot_be_brute_forced(c, api_db, auth_db, limiter):
    login(c, make_customer(api_db, "do-mk@x.vn").email)
    codes = [c.post("/api/auth/password", json={"current": f"sai-{i}", "password": "mat-khau-moi-9"}).status_code for i in range(6)]
    assert codes == [400] * 5 + [429]


@pytest.mark.parametrize("pw", ["12345678", "01012005", "aaaaaaaa", "password", "Password1!", "matkhau123", "1q2w3e4r", "TicketNow2026", "anhyeuem"])
def test_common_passwords_are_refused(c, auth_db, pw):
    r = c.post("/api/auth/register", json={"name": "An", "identifier": "pho-bien@x.vn", "password": pw})
    assert r.status_code == 400 and "phổ biến" in r.json()["error"]


# ------------------------------------------------ hạn mức dùng chung giữa các tiến trình
@pytest.fixture
def shared(engine, api_db):
    ratelimit.use_database(engine)
    yield
    ratelimit.use_database(None)
    api_db.rollback()
    api_db.query(RateCounter).delete()
    api_db.commit()


def test_quota_is_shared_between_processes(shared, api_db):
    a, b = (RequestQuota(3, timedelta(minutes=1), name="thu") for _ in range(2))  # hai đối tượng = hai tiến trình
    a.hit("1.1.1.1"), b.hit("1.1.1.1"), a.hit("1.1.1.1")
    with pytest.raises(HTTPException) as e:
        b.hit("1.1.1.1")
    assert e.value.status_code == 429 and 0 < int(e.value.headers["Retry-After"]) <= 60
    b.hit("2.2.2.2")
    assert "1.1.1.1" not in "".join(api_db.scalars(select(RateCounter.key)))  # không lưu IP dạng đọc được
    api_db.execute(update(RateCounter).values(until=func.now() - timedelta(seconds=1)))
    api_db.commit()
    a.hit("1.1.1.1")  # hết cửa sổ → đếm lại


def test_login_lock_is_shared_and_clears(shared, api_db):
    a, b = LoginLimiter(name="thu"), LoginLimiter(name="thu")
    for who in (a, b, a, b):
        who.fail("ip|an")
    a.clear("ip|an")
    for who in (a, b, a, b):
        who.fail("ip|an")
    b.check("ip|an")
    a.fail("ip|an")
    with pytest.raises(HTTPException) as e:
        b.check("ip|an")
    assert "15 phút" in e.value.detail
    b.fail("ip|an")  # lần sai tới muộn không được mở khoá sớm
    with pytest.raises(HTTPException):
        a.check("ip|an")


def test_quota_falls_back_to_memory_when_database_is_down():
    from app.config.database import make_engine

    ratelimit.use_database(make_engine("postgresql+psycopg://x:x@127.0.0.1:5999/x"))
    try:
        q = RequestQuota(1, timedelta(minutes=1), name="thu")
        q.hit("a")
        with pytest.raises(HTTPException):
            q.hit("a")
    finally:
        ratelimit.use_database(None)


# ------------------------------------------------ dung lượng ảnh
def _upload(c):
    return c.post("/api/organizer/upload?kind=logo", files={"file": ("a.png", PNG, "image/png")})


PNG = make("PNG")


def test_total_upload_size_is_limited(c, logged_organizer, tmp_path, monkeypatch, api_db):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    monkeypatch.setattr(uploads, "USER_MAX_BYTES", len(PNG) * 2)
    assert [_upload(c).status_code for _ in range(3)] == [201, 201, 413]
    assert len(list(tmp_path.iterdir())) == 2


def test_replacing_avatar_gives_space_back(c, logged_organizer, tmp_path, monkeypatch, api_db):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    for _ in range(3):
        assert c.post("/api/auth/avatar", files={"file": ("a.png", PNG, "image/png")}).status_code == 201
    assert api_db.scalar(select(func.count()).select_from(UploadedFile).where(UploadedFile.user_id == logged_organizer.id)) == 1


def test_clean_uploads_removes_only_old_unused_images(c, logged_organizer, tmp_path, monkeypatch, api_db):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    used = c.post("/api/auth/avatar", files={"file": ("a.png", PNG, "image/png")}).json()["avatarUrl"].rsplit("/", 1)[-1]
    unused, fresh = (_upload(c).json()["url"].rsplit("/", 1)[-1] for _ in range(2))
    old = time.time() - 9 * 86400
    for name in (used, unused):
        os.utime(tmp_path / name, (old, old))
    (tmp_path / "ghi-chu.txt").write_text("không phải ảnh của sàn")
    assert clean_uploads.clean(api_db, apply=False) == (1, len(PNG)) and (tmp_path / unused).exists()
    assert clean_uploads.clean(api_db, apply=True)[0] == 1
    assert {p.name for p in tmp_path.iterdir()} == {used, fresh, "ghi-chu.txt"}
    assert api_db.get(UploadedFile, unused) is None


# ------------------------------------------------ cảnh báo, nhật ký, header
def test_watcher_alerts_once_per_ip_and_caps_total():
    now = [0.0]
    w = alerts.Watcher(clock=lambda: now[0])
    assert [w.record("a") for _ in range(alerts.THRESHOLD + 5)].count(True) == 1
    now[0] = alerts.COOLDOWN + 1
    assert [w.record("a") for _ in range(alerts.THRESHOLD)].count(True) == 1
    sent = sum(w.record(f"ip-{i}") for i in range(20) for _ in range(alerts.THRESHOLD))
    assert sent == alerts.MAX_PER_HOUR - 1


def test_slow_trickle_does_not_alert():
    now = [0.0]
    w = alerts.Watcher(clock=lambda: now[0])
    for _ in range(100):
        now[0] += alerts.WINDOW / 10
        assert not w.record("a")


def test_attack_sends_an_email_without_secrets(c, auth_db, monkeypatch, limiter):
    out = []
    monkeypatch.setattr(settings, "alert_email", "quantri@x.vn")
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "send", lambda *a: out.append(a))
    for i in range(alerts.THRESHOLD + 3):
        c.post("/api/auth/login?token=bi-mat", json={"identifier": f"nan{i}@x.vn", "password": "mat-khau-thu-sai"})
    for _ in range(50):
        if out:
            break
        time.sleep(0.05)
        c.get("/api/auth/me")
    assert len(out) == 1 and out[0][0] == "quantri@x.vn" and "testclient" in out[0][2]
    assert "bi-mat" not in out[0][2] and "mat-khau-thu-sai" not in out[0][2]


def test_api_csp_blocks_everything(c):
    assert c.get("/api/auth/me").headers["Content-Security-Policy"] == "default-src 'none'; frame-ancestors 'none'"
