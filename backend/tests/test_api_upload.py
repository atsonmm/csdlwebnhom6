"""POST /api/organizer/upload (ảnh poster / banner của wizard tạo sự kiện) + GET /api/uploads/<tên>"""
import pytest

from app.config.settings import settings
from tests.booking_helpers import login, make_customer
from tests.images import JPG, PNG, WEBP, make



@pytest.fixture(autouse=True)
def upload_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", tmp_path)
    return tmp_path


def up(c, data: bytes, kind="poster", name="anh.png", ctype="image/png"):
    return c.post(f"/api/organizer/upload?kind={kind}", files={"file": (name, data, ctype)})


@pytest.mark.parametrize("data,ext", [(PNG, "png"), (JPG, "jpg"), (WEBP, "webp")])
def test_upload_returns_url_and_file_served(c, logged_organizer, upload_dir, data, ext):
    r = up(c, data)
    assert r.status_code == 201, r.text
    url = r.json()["url"]
    assert url.startswith("/api/uploads/") and url.endswith(f".{ext}")
    assert len(list(upload_dir.iterdir())) == 1
    got = c.get(url)
    assert got.status_code == 200 and got.content == data


def test_upload_rejects_disguised_html(c, logged_organizer, upload_dir):
    r = up(c, b"<html><script>alert(1)</script></html>", name="x.jpg", ctype="image/jpeg")
    assert r.status_code == 400 and r.json() == {"error": "Chỉ nhận ảnh JPG, PNG hoặc WebP"}
    assert list(upload_dir.iterdir()) == []


def test_upload_too_big_413(c, logged_organizer):
    r = up(c, PNG + b"\x00" * (2 * 1024 * 1024))
    assert r.status_code == 413 and r.json() == {"error": "Ảnh tối đa 2 MB"}


def test_upload_missing_file_400(c, logged_organizer):
    r = c.post("/api/organizer/upload?kind=poster", files={"other": ("a.png", PNG, "image/png")})
    assert r.status_code == 400 and r.json() == {"error": "Thiếu tệp ảnh"}


def test_upload_bad_kind_400(c, logged_organizer):
    r = up(c, PNG, kind="avatar")
    assert r.status_code == 400 and r.json() == {"error": "Loại ảnh không hợp lệ"}


def test_upload_requires_organizer(c, api_db, auth_db):
    buyer = make_customer(api_db, "khach-upload@x.vn")
    login(c, buyer.email)
    assert up(c, PNG).status_code == 403


@pytest.mark.parametrize("name", ["../x.png", "abc.png", "a" * 32 + ".svg", "%2e%2e%2fsettings.py"])
def test_uploads_route_only_serves_generated_names(c, name):
    assert c.get(f"/api/uploads/{name}").status_code == 404


def test_other_posts_still_json_only(c, logged_organizer):
    r = c.post("/api/organizer/withdrawals", files={"file": ("a.png", PNG, "image/png")})
    assert r.status_code == 415


def test_upload_flood_is_limited_per_account(c, logged_organizer, upload_dir):
    from app.middlewares.ratelimit import upload_quota

    for _ in range(upload_quota.max_calls - 1):
        upload_quota.hit(str(logged_organizer.id))
    assert up(c, PNG).status_code == 201
    assert up(c, PNG).status_code == 429 and len(list(upload_dir.iterdir())) == 1


@pytest.mark.parametrize("data", [
    b"\x89PNG\r\n\x1a\n" + b"\x00" * 64, b"\xff\xd8\xff\xe0" + b"\x00" * 64, b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 64,
    b"\x89PNG\r\n\x1a\n<script>alert(1)</script>", make("PNG", (600, 600))[:-40], make("JPEG", (600, 600))[:900]])
def test_broken_or_fake_image_is_refused(c, logged_organizer, upload_dir, data):
    r = up(c, data)
    assert r.status_code == 400 and "Không đọc được ảnh" in r.json()["error"]
    assert list(upload_dir.iterdir()) == []


@pytest.mark.parametrize("size, message", [((1, 1), "quá nhỏ"), ((5001, 5001), "quá lớn")])
def test_image_size_limits(c, logged_organizer, upload_dir, size, message):
    r = up(c, make("PNG", size))  # 25 triệu điểm ảnh một màu chỉ nặng vài chục KB
    assert r.status_code == 400 and message in r.json()["error"]
    assert list(upload_dir.iterdir()) == []


@pytest.mark.parametrize("fmt", ["GIF", "BMP", "TIFF"])
def test_other_image_formats_are_refused(c, logged_organizer, fmt):
    assert up(c, make(fmt)).json() == {"error": "Chỉ nhận ảnh JPG, PNG hoặc WebP"}
