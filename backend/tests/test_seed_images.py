"""Công cụ gắn ảnh mẫu: python -m app.seed_images"""
from app.config.settings import settings
from app.models.catalog import Event
from app.seed_images import attach
from tests.conftest import event_kwargs

JPG = b"\xff\xd8\xff" + b"0" * 50


def test_fills_only_missing_images(db, make_category, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", tmp_path / "up")
    src = tmp_path / "src"
    src.mkdir()
    for slug in ("chua-co", "co-san", "khong-ton-tai"):
        (src / f"{slug}.jpg").write_bytes(JPG)
    own = "/api/uploads/" + "a" * 32 + ".jpg"
    empty = Event(**event_kwargs(make_category.id, slug="chua-co"))
    owned = Event(**event_kwargs(make_category.id, slug="co-san", poster_url=own, banner_url=own))
    db.add_all([empty, owned])
    db.flush()

    assert attach(db, src, dry_run=True) == ["chua-co"] and empty.poster_url is None
    assert attach(db, src) == ["chua-co"]
    assert empty.poster_url == empty.banner_url and (tmp_path / "up" / empty.poster_url.rsplit("/", 1)[1]).read_bytes() == JPG
    assert (owned.poster_url, owned.banner_url) == (own, own)  # ảnh BTC tải lên giữ nguyên
    assert attach(db, src) == []
