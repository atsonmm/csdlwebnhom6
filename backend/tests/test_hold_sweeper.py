"""Dọn đơn giữ chỗ hết hạn: nhả lười theo suất + vòng lặp nền (spec 2026-11-11-checkout-hold-questions, mục 4)"""
import asyncio
import contextlib
import time

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.main import app
from app.models.sales import Order
from app.schemas.booking import OrderIn
from app.services import booking, hold_sweeper
from tests.booking_helpers import make_customer
from tests.resale_helpers import LIST_EVENT, future_show
from tests.test_api_hold import clean, expire_now, sold  # noqa: F401  (clean: fixture tự chạy dọn dữ liệu)


def hold(db, email: str, show: str, qty: int = 1) -> Order:
    order = booking.hold_order(db, make_customer(db, email), OrderIn(slug=LIST_EVENT, showId=show,
                                                                    items=[{"tierId": "thuong", "qty": qty}]))
    db.commit()
    return order


def test_sweep_once_releases_all_expired_and_counts(api_db, engine):
    show0, show1 = future_show(api_db, LIST_EVENT, 0), future_show(api_db, LIST_EVENT, 1)
    due = [hold(api_db, "quet-1@hold.test", show0, 2), hold(api_db, "quet-2@hold.test", show0, 1),
           hold(api_db, "quet-3@hold.test", show1, 3)]
    alive = hold(api_db, "con-han@hold.test", show1, 1)
    for o in due:
        expire_now(api_db, o.id)
    assert hold_sweeper.sweep_once(lambda: Session(engine)) == 3
    assert sold(api_db, LIST_EVENT, show0, "thuong") == 0
    assert sold(api_db, LIST_EVENT, show1, "thuong") == 1  # chỉ còn đơn chưa hết hạn
    api_db.expire_all()
    assert api_db.get(Order, alive.id).status == "pending"
    assert hold_sweeper.sweep_once(lambda: Session(engine)) == 0


def test_availability_releases_expired_for_that_show_only(api, api_db):
    client = TestClient(app)
    show0, show1 = future_show(api_db, LIST_EVENT, 0), future_show(api_db, LIST_EVENT, 1)
    a, b = hold(api_db, "suat0@hold.test", show0, 2), hold(api_db, "suat1@hold.test", show1, 2)
    expire_now(api_db, a.id)
    expire_now(api_db, b.id)
    r = client.get(f"/api/events/{LIST_EVENT}/availability", params={"show": show0})
    assert r.status_code == 200
    api_db.expire_all()
    assert api_db.get(Order, a.id).status == "expired" and sold(api_db, LIST_EVENT, show0, "thuong") == 0
    assert api_db.get(Order, b.id).status == "pending"  # suất khác chưa ai hỏi tới → để vòng nền dọn


def test_hold_order_first_releases_expired_holds_of_the_show(api_db):
    show = future_show(api_db, LIST_EVENT)
    old = hold(api_db, "cu@hold.test", show, 4)
    expire_now(api_db, old.id)
    hold(api_db, "moi@hold.test", show, 1)
    api_db.expire_all()
    assert api_db.get(Order, old.id).status == "expired"
    assert sold(api_db, LIST_EVENT, show, "thuong") == 1


def test_sweeper_loop_survives_exception():
    calls: list[int] = []

    def sweep() -> None:
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("boom")

    async def main() -> None:
        task = asyncio.create_task(hold_sweeper.run_sweeper(0.01, sweep))
        await asyncio.sleep(0.3)
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task

    asyncio.run(main())
    assert len(calls) >= 2  # lượt đầu lỗi, vòng lặp vẫn chạy tiếp


def test_lifespan_runs_and_stops_the_sweeper(monkeypatch):
    calls: list[int] = []
    monkeypatch.setattr(hold_sweeper, "sweep_once", lambda *a, **k: calls.append(1) or 0)
    monkeypatch.setattr("app.main.settings.hold_sweeper_seconds", 0.05)
    with TestClient(app):  # vào context = chạy lifespan
        time.sleep(0.4)
    assert len(calls) >= 1
    seen = len(calls)
    time.sleep(0.2)
    assert len(calls) == seen  # thoát lifespan là vòng nền đã dừng


def test_lifespan_disabled_when_interval_is_zero(monkeypatch):
    calls: list[int] = []
    monkeypatch.setattr(hold_sweeper, "sweep_once", lambda *a, **k: calls.append(1) or 0)
    monkeypatch.setattr("app.main.settings.hold_sweeper_seconds", 0)
    with TestClient(app):
        time.sleep(0.2)
    assert calls == []
