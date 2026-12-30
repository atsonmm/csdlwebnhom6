"""Khu "Đang thịnh hành": top sự kiện chưa diễn theo vé bán 30 ngày gần nhất và lượt lưu"""
from datetime import datetime, time, timedelta, timezone
from itertools import count

import pytest

from app.models.catalog import Event, Show, TicketTier
from app.models.sales import Order, OrderItem
from app.models.saved import SavedEvent
from app.models.users import User
from app.services.catalog import hot_events
from tests.conftest import event_kwargs

NOW = datetime.now(timezone.utc)


@pytest.fixture
def shop(db, make_category, make_user):
    """add(slug, ngày tới suất diễn), buy(slug, số vé, ...), save(slug, số người)"""
    ids = count(1)

    class Shop:
        def add(self, slug: str, days: int = 10, **over) -> None:
            ev = Event(**event_kwargs(make_category.id, slug=slug, title=slug, **over))
            db.add(ev)
            db.flush()
            db.add_all([Show(event_id=ev.id, id="20270101-1930", starts_at=NOW + timedelta(days=days), end_time=time(22, 0)),
                        TicketTier(event_id=ev.id, id="ve-1", name="Vé", price=100, capacity=100, max_per_order=6)])
            db.flush()

        def _id(self, slug: str) -> int:
            return db.query(Event.id).filter(Event.slug == slug).scalar()

        def buy(self, slug: str, qty: int, *, days_ago: int = 1, status: str = "paid", kind: str = "primary") -> None:
            oid, eid = f"TN-T{next(ids):06d}", self._id(slug)
            db.add(Order(id=oid, user_id=make_user.id, event_id=eid, show_id="20270101-1930", subtotal=100 * qty, discount=0,
                         total=100 * qty, method="qr", buyer_name="B", buyer_email="b@x.vn", buyer_phone="0912345678",
                         status=status, kind=kind, created_at=NOW - timedelta(days=days_ago)))
            db.flush()
            db.add(OrderItem(order_id=oid, tier_id="ve-1", event_id=eid, price=100, qty=qty))
            db.flush()

        def save(self, slug: str, people: int) -> None:
            for _ in range(people):
                u = User(name="K", email=f"k{next(ids)}@x.vn", password_hash="h")
                db.add(u)
                db.flush()
                db.add(SavedEvent(user_id=u.id, event_id=self._id(slug)))
            db.flush()

        def hot(self, **kw) -> list[str]:
            return [c.slug for c in hot_events(db, **kw)]

    return Shop()


def test_sold_tickets_then_saves_then_nearest_show(shop):
    for slug, days in (("xa", 20), ("gan", 5), ("luu", 30), ("ban", 40)):
        shop.add(slug, days)
    shop.buy("ban", 2)
    shop.save("luu", 3)  # 3 lượt lưu = 1,5 điểm < 2 vé
    assert shop.hot() == ["ban", "luu", "gan", "xa"]
    assert shop.hot(limit=2) == ["ban", "luu"]


def test_only_recent_paid_primary_orders_count(shop):
    shop.add("gan", 5)
    shop.add("xa", 20)
    shop.buy("xa", 5, days_ago=31)
    shop.buy("xa", 5, status="refunded")
    shop.buy("xa", 5, status="cancelled")
    shop.buy("xa", 5, kind="resale")
    assert shop.hot() == ["gan", "xa"]
    shop.buy("xa", 1)
    assert shop.hot() == ["xa", "gan"]


def test_past_and_hidden_events_are_left_out(shop):
    shop.add("da-dien", -1)
    shop.add("an", 5, active=False)
    shop.add("con", 5)
    shop.buy("da-dien", 6)
    assert shop.hot() == ["con"]
