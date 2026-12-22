"""Rollback GIỮA CHỪNG khi đặt vé: lỗi sau khi đã ghi một phần (orders / tier_stock / trạng thái 'paid') thì cả transaction
bị huỷ — không còn đơn, không còn vé, kho trả về như cũ. (Khác test_failed_response…: ở đó lỗi xảy ra SAU khi ghi xong.)"""
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.main import app
from app.models.sales import Order, OrderItem, Ticket
from app.services import booking
from tests.test_api_orders_create import LIST, ORDERS, logged_in, order, remaining, restore_stock  # noqa: F401


def _counts(db) -> tuple[int, int, int]:
    db.expire_all()
    return tuple(db.scalar(select(func.count()).select_from(m)) for m in (Order, OrderItem, Ticket))


def _post_expecting_500(logged_in, tier) -> int:
    client = TestClient(app, raise_server_exceptions=False, cookies=dict(logged_in.cookies))
    return client.post(ORDERS, json=order(LIST, items=[{"tierId": tier["id"], "qty": 2}])).status_code


def test_failure_after_stock_taken_rolls_back_order_and_stock(logged_in, api_db, monkeypatch):
    """Lỗi ngay sau _take_stock (đã INSERT orders + đã trừ tier_stock, chưa có order_items) → không còn gì"""
    tier = LIST["tiers"][0]
    before_stock, before_rows = remaining(logged_in, LIST, tier["id"]), _counts(api_db)
    real = booking._take_stock

    def take_then_fail(*args, **kwargs):
        real(*args, **kwargs)
        raise RuntimeError("lỗi giữa chừng sau khi trừ kho")

    monkeypatch.setattr(booking, "_take_stock", take_then_fail)
    status = _post_expecting_500(logged_in, tier)
    monkeypatch.undo()
    assert status == 500
    assert _counts(api_db) == before_rows
    assert remaining(logged_in, LIST, tier["id"]) == before_stock


def test_failure_before_tickets_issued_keeps_order_unpaid_and_no_tickets(logged_in, api_db, monkeypatch):
    """Lỗi lúc sinh vé (đơn đã UPDATE 'paid', order_items đã ghi, chưa có tickets) → rollback hết: không đơn, không vé"""
    tier = LIST["tiers"][0]
    before_stock, before_rows = remaining(logged_in, LIST, tier["id"]), _counts(api_db)

    def boom(db, n):
        raise RuntimeError("lỗi giữa chừng khi sinh mã vé")

    monkeypatch.setattr(booking, "_new_ticket_codes", boom)
    status = _post_expecting_500(logged_in, tier)
    monkeypatch.undo()
    assert status == 500
    assert _counts(api_db) == before_rows  # không đơn 'paid' mồ côi, không order_items, không vé
    assert remaining(logged_in, LIST, tier["id"]) == before_stock
