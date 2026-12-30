"""Thẻ xem trước khi gửi liên kết sự kiện lên mạng xã hội (Open Graph).

Facebook, Zalo… không chạy JavaScript, chỉ đọc HTML gốc. nginx chèn đoạn này vào <head> của /su-kien/<slug>
(SSI, xem frontend/nginx/app.inc.template và frontend/index.html)."""
from datetime import datetime
from html import escape

from sqlalchemy.orm import Session

from app.models.catalog import Event
from app.services.catalog import _cards, public_events_query

SITE = "TicketNow"


def _summary(card, online: bool) -> str:
    """"20:00, 11.01.2027 · Sân khấu Đồi Sao Rơi, Đà Lạt · Giá từ 850.000 ₫" """
    day = datetime.fromisoformat(card.start).strftime("%d.%m.%Y")
    place = f"Online, {card.venue}" if online else ", ".join(x for x in (card.venue, card.city) if x)
    if card.sale_state == "ended":
        last = "Đã diễn ra"
    elif card.min_price:
        last = f"Giá từ {card.min_price:,} ₫".replace(",", ".")
    else:
        last = "Miễn phí"
    return " · ".join((f"{card.start_time}, {day}", place, last))


def event_tags(db: Session, slug: str, site_url: str) -> str:
    """Các thẻ <title>, <meta> của một sự kiện; sự kiện không tồn tại / không công khai → chuỗi rỗng (nginx dùng thẻ chung)"""
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        return ""
    card = _cards(db, [ev])[0]
    site = site_url.rstrip("/")
    text = _summary(card, ev.is_online)
    image = card.banner_url or card.poster_url
    if image and image.startswith("/"):
        image = site + image  # mạng xã hội cần địa chỉ đầy đủ
    metas = [
        ("name", "description", text),
        ("property", "og:type", "website"),
        ("property", "og:site_name", SITE),
        ("property", "og:locale", "vi_VN"),
        ("property", "og:title", card.title),
        ("property", "og:description", text),
        ("property", "og:url", f"{site}/su-kien/{card.slug}"),
        ("name", "twitter:card", "summary_large_image" if image else "summary"),
    ]
    if image:
        metas.append(("property", "og:image", image))
    lines = [f"<title>{escape(card.title)} · {SITE}</title>"]
    lines += [f'<meta {kind}="{name}" content="{escape(value)}" />' for kind, name, value in metas]
    return "\n".join(lines)
