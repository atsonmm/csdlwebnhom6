"""Công cụ gắn ảnh mẫu: python -m app.seed_images"""
import hashlib
import json

from app.config.settings import settings
from app.models.catalog import Event
from app.seed_images import attach, refresh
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


def test_refresh_swaps_only_the_old_sample_image(db, make_category, tmp_path, monkeypatch):
    up, src = tmp_path / "up", tmp_path / "src"
    up.mkdir()
    src.mkdir()
    monkeypatch.setattr(settings, "upload_dir", up)
    new = JPG + b"moi"
    for slug in ("mau-cu", "btc-tu-tai"):
        (src / f"{slug}.jpg").write_bytes(new)
    old_hash = [hashlib.sha256(JPG).hexdigest()]
    (src / "replaced.json").write_text(json.dumps({"mau-cu": old_hash, "btc-tu-tai": old_hash}), encoding="utf-8")
    sample, own = "/api/uploads/" + "a" * 32 + ".jpg", "/api/uploads/" + "b" * 32 + ".jpg"
    (up / sample.rsplit("/", 1)[1]).write_bytes(JPG)
    (up / own.rsplit("/", 1)[1]).write_bytes(JPG + b"cua BTC")
    stale = Event(**event_kwargs(make_category.id, slug="mau-cu", poster_url=sample, banner_url=own))
    owned = Event(**event_kwargs(make_category.id, slug="btc-tu-tai", poster_url=own, banner_url=own))
    db.add_all([stale, owned])
    db.flush()

    assert refresh(db, src, dry_run=True) == ["mau-cu"] and stale.poster_url == sample
    assert refresh(db, src) == ["mau-cu"]
    assert (up / stale.poster_url.rsplit("/", 1)[1]).read_bytes() == new and stale.banner_url == own
    assert (owned.poster_url, owned.banner_url) == (own, own)
    assert refresh(db, src) == []
