"""Trang cá nhân: GET / PATCH /api/auth/profile, POST /api/auth/avatar (migration 0027)"""
from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app.config.settings import settings
from app.models.users import User
from app.services import notify

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
BASE = {"name": "An Nguyễn", "email": "an@x.vn", "phone": "0912345678"}


@pytest.fixture
def me(c, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    assert c.post("/api/auth/register", json={"name": "An", "identifier": "an@x.vn", "password": "matkhau1"}).status_code == 201
    return c


def save(c, **over):
    if "email" in over:
        over = {"currentPassword": "matkhau1"} | over
    return c.patch("/api/auth/profile", json=BASE | over)


def send(c, data=PNG):
    return c.post("/api/auth/avatar", files={"file": ("a.png", data, "image/png")})


def test_birth_date_and_gender_saved_kept_and_cleared(me):
    user = save(me, birthDate="2005-05-06", gender="male").json()["user"]
    assert (user["birthDate"], user["gender"]) == ("2005-05-06", "male")
    user = save(me).json()["user"]  # không gửi hai trường này → giữ nguyên
    assert (user["birthDate"], user["gender"]) == ("2005-05-06", "male")
    user = save(me, birthDate="", gender="").json()["user"]
    assert (user["birthDate"], user["gender"]) == (None, None)


@pytest.mark.parametrize("bad", [
    {"birthDate": "06/05/2005"}, {"birthDate": "2005-02-30"}, {"birthDate": "1899-12-31"}, {"birthDate": 5},
    {"birthDate": (date.today() + timedelta(days=2)).isoformat()}, {"gender": "nam"}, {"gender": 1}])
def test_bad_birth_date_or_gender_400(me, bad):
    assert save(me, **bad).status_code == 400
    assert me.get("/api/auth/profile").json()["user"]["name"] == "An"  # không lưu nửa chừng


def test_private_fields_not_in_public_user(me):
    save(me, birthDate="2005-05-06", gender="male")
    assert not {"birthDate", "gender"} & set(me.get("/api/auth/me").json()["user"])


def test_google_account_cannot_change_email(me, auth_db):
    assert save(me, email="moi@x.vn").json()["user"]["emailLocked"] is False
    auth_db.scalar(select(User).where(User.email == "moi@x.vn")).google_sub = "g-1"
    auth_db.commit()
    assert save(me, email="khac@x.vn").status_code == 400
    r = save(me, email="moi@x.vn", name="Tên Mới")
    assert r.status_code == 200 and r.json()["user"]["emailLocked"] is True


def test_changing_email_needs_the_password(me, monkeypatch):
    told = []
    monkeypatch.setattr(notify, "email_changed", lambda _tasks, _db, old, new: told.append((old, new)))
    for bad in ("", "sai", None):
        r = save(me, email="ke-gian@x.vn", currentPassword=bad)
        assert r.status_code == 400 and r.json() == {"error": "Mật khẩu hiện tại không đúng"}
    assert me.get("/api/auth/profile").json()["user"]["email"] == "an@x.vn" and told == []
    assert save(me, name="Tên Khác").status_code == 200  # không đổi email thì không hỏi mật khẩu
    assert save(me, email="moi@x.vn").status_code == 200
    assert told == [("an@x.vn", "moi@x.vn")]


def test_avatar_upload_replaces_old_file(me, tmp_path):
    first = send(me)
    assert first.status_code == 201, first.text
    url = first.json()["avatarUrl"]
    assert me.get("/api/auth/me").json()["user"]["avatarUrl"] == url
    assert me.get(url).content == PNG
    second = send(me).json()["avatarUrl"]
    assert second != url
    assert [p.name for p in tmp_path.iterdir()] == [second.rsplit("/", 1)[1]]  # ảnh cũ đã xoá


def test_avatar_rejects_anonymous_wrong_type_and_missing_file(me, tmp_path):
    assert send(me, b"<svg onload=alert(1)>").status_code == 400
    assert me.post("/api/auth/avatar", files={"khac": ("a.png", PNG, "image/png")}).status_code == 400
    assert me.post("/api/auth/avatar", json={}).status_code == 415
    assert send(me, PNG + b"0" * (2 * 1024 * 1024 + 1)).status_code == 413
    me.cookies.clear()
    assert send(me).status_code == 401
    assert list(tmp_path.iterdir()) == []
