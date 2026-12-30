"""GET /api/share/{slug}: thẻ xem trước khi gửi liên kết sự kiện lên mạng xã hội"""
import re
from html import unescape

from sqlalchemy import update

from app.config.settings import settings
from app.models.catalog import Event


def tags(html: str) -> dict:
    return {k: unescape(v) for k, v in re.findall(r'<meta (?:name|property)="([^"]+)" content="([^"]*)" />', html)}


def first(api) -> dict:
    return next(e for e in api.get("/api/events?limit=200").json()["events"] if e["saleState"] != "ended")


def test_event_tags(api, monkeypatch):
    monkeypatch.setattr(settings, "public_url", "https://ve.example/")
    ev = first(api)
    r = api.get(f"/api/share/{ev['slug']}")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    t = tags(r.text)
    assert t["og:title"] == ev["title"]
    assert t["og:url"] == f"https://ve.example/su-kien/{ev['slug']}"
    y, m, d = ev["start"][:10].split("-")
    assert t["og:description"].startswith(f"{ev['startTime']}, {d}.{m}.{y} · {ev['venue']}")
    assert f"{ev['minPrice']:,}".replace(",", ".") + " ₫" in t["og:description"]


def test_image_is_a_full_address(api, api_db, monkeypatch):
    monkeypatch.setattr(settings, "public_url", "https://ve.example")
    slug = first(api)["slug"]
    old = api_db.query(Event.banner_url).filter(Event.slug == slug).scalar()
    try:
        api_db.execute(update(Event).where(Event.slug == slug).values(banner_url="/api/uploads/" + "a" * 32 + ".jpg"))
        api_db.commit()
        t = tags(api.get(f"/api/share/{slug}").text)
        assert t["og:image"] == "https://ve.example/api/uploads/" + "a" * 32 + ".jpg"
        assert t["twitter:card"] == "summary_large_image"
    finally:
        api_db.execute(update(Event).where(Event.slug == slug).values(banner_url=old))
        api_db.commit()


def test_organizer_text_is_escaped(api, api_db):
    slug = first(api)["slug"]
    old = api_db.query(Event.title).filter(Event.slug == slug).scalar()
    evil = '"><script>alert(1)</script>'
    try:
        api_db.execute(update(Event).where(Event.slug == slug).values(title=evil))
        api_db.commit()
        html = api.get(f"/api/share/{slug}").text
        assert "<script" not in html
        assert tags(html)["og:title"] == evil
    finally:
        api_db.execute(update(Event).where(Event.slug == slug).values(title=old))
        api_db.commit()


def test_unknown_event_gives_nothing(api):
    r = api.get("/api/share/khong-co")
    assert r.status_code == 200 and r.text == ""
