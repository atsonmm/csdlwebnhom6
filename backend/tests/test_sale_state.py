"""Nhãn tình trạng bán trên thẻ sự kiện (saleState) và bộ sự kiện mẫu đủ trường hợp (app.seed_cases)"""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select, update

from app.models.catalog import Event, HomeSlot, Show
from app.models.sales import TierStock
from app.seed_cases import CASES, load_cases
from app.services.catalog import sale_state
from tests.api_helpers import drop_org_event, make_org_event, org_show_id

NOW = datetime(2027, 1, 1, tzinfo=timezone.utc)
DAY = timedelta(days=1)


@pytest.mark.parametrize("want,over", [
    ("on-sale", {}),
    ("on-sale", {"remaining": 11}),
    ("low", {"remaining": 10}),
    ("sold-out", {"remaining": 0}),
    ("new", {"sale_start": NOW - DAY}),
    ("on-sale", {"sale_start": NOW - 8 * DAY}),
    ("low", {"sale_start": NOW - DAY, "remaining": 5}),          # sắp hết quan trọng hơn mới mở
    ("coming", {"sale_start": NOW + DAY}),
    ("closed", {"sale_end": NOW - DAY}),
    ("sold-out", {"sale_end": NOW - DAY, "remaining": 0}),
    ("ended", {"last_show": NOW - DAY, "remaining": 0}),
])
def test_sale_state_rules(want, over):
    base = dict(now=NOW, last_show=NOW + 30 * DAY, sale_start=None, sale_end=None, remaining=80, capacity=100)
    assert sale_state(**{**base, **over}) == want


def _state(api, slug):
    return next(e["saleState"] for e in api.get("/api/events?limit=200").json()["events"] if e["slug"] == slug)


def test_card_follows_real_stock_and_open_shows_only(api, api_db):
    ev = make_org_event(api_db, slug="btc-nhan")
    try:
        assert _state(api, "btc-nhan") == "on-sale"
        api_db.add(TierStock(event_id=ev.id, show_id=org_show_id(ev), tier_id="ve-1", capacity=50, presold=0, sold=50))
        api_db.commit()
        assert _state(api, "btc-nhan") == "sold-out"
        assert api.get("/api/events/btc-nhan").json()["saleState"] == "sold-out"
        # suất đã diễn còn vé thừa không làm sự kiện "còn vé"
        api_db.add(Show(event_id=ev.id, id="cu", starts_at=datetime.now(timezone.utc) - DAY, end_time=datetime.now().time()))
        api_db.commit()
        assert _state(api, "btc-nhan") == "sold-out"
    finally:
        drop_org_event(api_db, ev)


def test_cases_cover_every_state_and_reload_safely(api, api_db):
    before = api.get("/api/home").json()["sections"]
    try:
        load_cases(api_db)
        api_db.commit()
        got = {c.slug: _state(api, c.slug) for c in CASES}
        assert got == {c.slug: c.state for c in CASES}
        assert set(got.values()) == {"new", "low", "sold-out", "coming", "closed", "ended"}
        first = api.get("/api/home").json()["sections"]
        assert {c.slug for c in CASES} <= {e["slug"] for s in ("featured-new", "featured-upcoming") for e in first[s]}
        for name, cards in before.items():  # không mất sự kiện nào đang có trên trang chủ
            assert {c["slug"] for c in cards} <= {c["slug"] for c in first[name]}
        assert "sold-out" in [e["saleState"] for e in first["featured-new"][:4]]  # thấy ngay, không phải kéo ngang

        sold = next(c.slug for c in CASES if c.state == "low")
        eid = api_db.scalar(select(Event.id).where(Event.slug == sold))
        api_db.execute(update(TierStock).where(TierStock.event_id == eid, TierStock.tier_id == "pho-thong").values(sold=1))
        api_db.commit()
        n = api_db.scalar(select(func.count()).select_from(HomeSlot))
        load_cases(api_db)
        api_db.commit()
        assert api_db.scalar(select(func.count()).select_from(HomeSlot)) == n
        assert [e["slug"] for e in api.get("/api/home").json()["sections"]["featured-new"]] == [e["slug"] for e in first["featured-new"]]
        assert api_db.scalar(select(TierStock.sold).where(TierStock.event_id == eid, TierStock.tier_id == "pho-thong")) == 1
    finally:
        api_db.rollback()
        api_db.query(Event).filter(Event.slug.in_([c.slug for c in CASES])).delete()
        api_db.commit()


def test_open_stock_matches_show_stats(api_db):
    """Phép cộng nhanh trong CSDL phải trùng nguồn số liệu chung, kể cả sự kiện theo ghế / theo khu"""
    from app.services.stock import open_stock, show_stats

    now = datetime.now(timezone.utc)
    events = list(api_db.scalars(select(Event)))
    assert {"seats", "zones", "list"} <= {e.layout for e in events}
    open_ids = set(api_db.execute(select(Show.event_id, Show.id).where(Show.starts_at > now)))
    want: dict[int, tuple[int, int]] = {}
    for (eid, sid, _t), st in show_stats(api_db, events).items():
        if (eid, sid) in open_ids:
            a, b = want.get(eid, (0, 0))
            want[eid] = (a + st.remaining, b + st.capacity)
    assert open_stock(api_db, events, now) == want
