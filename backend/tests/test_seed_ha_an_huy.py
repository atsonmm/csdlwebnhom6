"""Bộ 5 sự kiện mẫu có Hà An Huy (app.seed_ha_an_huy)"""
import hashlib
import json
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app import seed_ha_an_huy as pack
from app.config.settings import settings
from app.models.catalog import Event, HomeSlot, MapSeat, MapZone, Show
from app.models.questions import EventQuestion
from app.models.sales import SeatHold, TierStock
from app.seed import load_catalog
from app.services import questions as rules
from app.services import catalog as cat
from app.utils.timefmt import VN
from tests.conftest import event_kwargs

CATALOG = Path(__file__).resolve().parent.parent / "seed" / "catalog.json"
NOW = datetime(2026, 12, 29, 21, 0, tzinfo=VN)


@pytest.fixture
def loaded(db, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    load_catalog(db, json.loads(CATALOG.read_text(encoding="utf-8")))
    return pack.load_shows(db, now=NOW, images=True)


def _event(db, slug):
    return db.scalar(select(Event).where(Event.slug == slug))


def test_every_map_has_30000_to_50000_places(db, loaded):
    assert len(loaded) == 5
    for slug, places in loaded.items():
        assert 30_000 <= places <= 50_000, slug
        ev = _event(db, slug)
        assert db.scalar(select(func.sum(MapZone.capacity)).where(MapZone.map_id == ev.map_id)) == places


def test_every_event_is_complete(db, loaded):
    seen = set()
    for slug in loaded:
        ev = _event(db, slug)
        assert len(ev.intro_images) >= 10 and ev.poster_url and ev.banner_url
        assert not seen & set(ev.intro_images)
        seen |= set(ev.intro_images)
        assert pack.DEMO == ev.description[0] == ev.notes[0] and ev.terms_and_conditions.startswith(pack.DEMO)
        assert len(ev.description) >= 5 and len(ev.notes) >= 5
        assert "[" not in ev.venue + ev.address + ev.host_name + "".join(ev.description)


def test_questions_follow_the_organizer_rules(db, loaded):
    for slug in loaded:
        rows = rules.list_for_event(db, _event(db, slug).id)
        assert 8 <= len(rows) <= rules.MAX_QUESTIONS and rows[0].id == rules.TERMS_ID
        assert {q.kind for q in rows} == set(rules.KINDS)
        for q in rows:
            rules._clean(rules.question_json(q), {})


def test_photos_are_real_and_different():
    data = [p.read_bytes() for s in pack.SHOWS for p in sorted((pack.IMAGES / s.slug).glob("[0-9]*.jpg"))]
    assert len(data) >= 50 and len(set(data)) == len(data)
    assert max(map(len, data)) < 2 * 1024 * 1024


def test_home_tabs(db, loaded):
    home = cat.home_sections(db)
    assert [c.slug for c in home["featured-new"]][:4] == [s.slug for s in pack.SHOWS if s.section == "featured-new"]
    assert home["featured-upcoming"][0].slug == "dai-nhac-hoi-dem-ngan-ha"


def test_share_of_tickets_left(db, loaded):
    left = {s: cat.open_stock(db, [_event(db, s)], NOW)[_event(db, s).id] for s in loaded}
    share = {s: a / b for s, (a, b) in left.items()}
    assert share["ha-an-huy-duong-chan-troi"] <= 0.1  # sắp hết vé
    assert share["dai-nhac-hoi-dem-ngan-ha"] == 1     # chưa mở bán nên chưa bán vé nào
    assert 0.2 < share["ha-an-huy-doi-canh"] < 0.8


def test_running_again_changes_nothing_a_customer_did(db, loaded, tmp_path):
    ev = _event(db, "ha-an-huy-duong-chan-troi")
    st = db.scalar(select(TierStock).where(TierStock.event_id == ev.id, TierStock.tier_id == "101"))
    st.sold = st.capacity - st.presold  # khách mua nốt
    db.flush()
    files, images, slots = len(list(tmp_path.iterdir())), list(ev.intro_images), db.scalar(select(func.count()).select_from(HomeSlot))
    seats = db.scalar(select(func.count()).select_from(SeatHold))
    assert pack.load_shows(db, now=NOW + timedelta(days=3), images=True) == loaded
    ev = _event(db, "ha-an-huy-duong-chan-troi")
    st = db.scalar(select(TierStock).where(TierStock.event_id == ev.id, TierStock.tier_id == "101"))
    assert st.presold + st.sold == st.capacity
    assert (len(list(tmp_path.iterdir())), ev.intro_images) == (files, images)
    assert db.scalar(select(func.count()).select_from(HomeSlot)) == slots
    assert db.scalar(select(func.count()).select_from(SeatHold)) == seats


def test_numbered_seats_are_sold_one_by_one(db, loaded):
    ev = _event(db, "ha-an-huy-giao-huong-do")
    total = db.scalar(select(func.count()).select_from(MapSeat).where(MapSeat.map_id == ev.map_id))
    a = cat.availability(db, ev.slug, "suat-1")
    left = {t.id: t.remaining for t in a.tiers}["hang-ghe-dau"]
    assert ev.layout == "mixed" and total == 640 and left == total - len(a.unavailable_seats) and 0 < left < total


def test_cover_events_say_they_are_simulated_once_and_keep_their_text(db, make_category):
    ev = Event(**event_kwargs(make_category.id, slug=pack.COVERS[0], description=["Giới thiệu"], notes=["Lưu ý"]))
    other = Event(**event_kwargs(make_category.id, slug="su-kien-khac", description=["Khác"]))
    db.add_all([ev, other])
    db.flush()
    for _ in range(2):
        assert pack.mark_covers(db) == [pack.COVERS[0]]
        db.flush()
    assert (ev.description, ev.notes, ev.terms_and_conditions) == ([pack.DEMO, "Giới thiệu"], [pack.DEMO, "Lưu ý"], pack.DEMO)
    assert other.description == ["Khác"]


def test_rerun_swaps_only_the_old_sample_poster(db, loaded, tmp_path):
    slug = "ha-an-huy-duong-chan-troi"
    ev = _event(db, slug)
    folder = tmp_path / "bo" / slug
    folder.mkdir(parents=True)
    now = (tmp_path / ev.poster_url.rsplit("/", 1)[1]).read_bytes()
    (folder / "poster.jpg").write_bytes(now + b"moi")
    before, banner = ev.poster_url, ev.banner_url
    (folder.parent / "replaced.json").write_text("{}", encoding="utf-8")
    pack._pictures(ev, folder)
    assert ev.poster_url == before  # ảnh không nằm trong danh sách bản cũ thì giữ
    (folder.parent / "replaced.json").write_text(json.dumps({slug: [hashlib.sha256(now).hexdigest()]}), encoding="utf-8")
    pack._pictures(ev, folder)
    assert (tmp_path / ev.poster_url.rsplit("/", 1)[1]).read_bytes() == now + b"moi" and ev.banner_url == banner


def test_refreshing_pictures_keeps_the_show_dates(db, loaded):
    ev = _event(db, "ha-an-huy-duong-chan-troi")
    ev.poster_url = None
    db.flush()
    starts = select(Show.starts_at).where(Show.event_id == ev.id)
    before = db.scalars(starts).all()
    pack.refresh_pictures(db)
    assert ev.poster_url and before and db.scalars(starts).all() == before
