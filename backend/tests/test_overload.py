"""Quá đông khách: xếp hàng, từ chối gọn khi chờ lâu, không treo"""
import asyncio

import httpx
from fastapi import FastAPI

from app.config.database import engine
from app.config.settings import settings
from app.main import app as real_app
from app.middlewares.overload import CROWDED, OverloadGate


def _run(n: int, *, max_active: int, max_wait: float, work: float, path: str = "/api/viec", boom: bool = False):
    """Gọi n request cùng lúc vào ứng dụng nhỏ có cổng chặn → (các phản hồi, số request chạy đồng thời cao nhất, app)"""
    seen = {"now": 0, "peak": 0}
    inner = FastAPI()

    @inner.get(path)
    async def viec():
        seen["now"] += 1
        seen["peak"] = max(seen["peak"], seen["now"])
        try:
            await asyncio.sleep(work)
            if boom:
                raise RuntimeError("hỏng")
        finally:
            seen["now"] -= 1
        return {"ok": True}

    async def go():
        gate = OverloadGate(inner, max_active, max_wait)
        transport = httpx.ASGITransport(app=gate, raise_app_exceptions=False)
        async with httpx.AsyncClient(transport=transport, base_url="http://t") as c:
            first = await asyncio.gather(*(c.get(path) for _ in range(n)))
            again = await c.get(path)  # sau đợt đông vẫn phải phục vụ được
        return first, again

    first, again = asyncio.run(go())
    return first, again, seen["peak"]


def test_queued_requests_all_succeed_within_the_limit():
    first, again, peak = _run(20, max_active=5, max_wait=5, work=0.02)
    assert [r.status_code for r in first] == [200] * 20
    assert peak == 5 and again.status_code == 200


def test_waiting_too_long_gets_503_in_vietnamese_then_recovers():
    first, again, peak = _run(6, max_active=2, max_wait=0.1, work=0.4)
    assert sorted(r.status_code for r in first) == [200, 200, 503, 503, 503, 503]
    busy = next(r for r in first if r.status_code == 503)
    assert busy.json() == {"error": CROWDED} and busy.headers["retry-after"] == "5"
    assert peak == 2 and again.status_code == 200


def test_slot_is_released_when_the_api_crashes():
    first, again, _ = _run(4, max_active=1, max_wait=2, work=0, boom=True)
    assert [r.status_code for r in first] == [500] * 4 and again.status_code == 500


def test_health_is_never_queued():
    first, _, peak = _run(8, max_active=1, max_wait=0.05, work=0.2, path="/api/health")
    assert [r.status_code for r in first] == [200] * 8 and peak == 8


def test_accepted_requests_always_have_a_database_connection():
    """Pool phải dư chỗ cho /api/health và vòng dọn đơn giữ chỗ chạy nền"""
    assert engine.pool.size() + engine.pool._max_overflow >= settings.max_active_requests + 5
    assert any(m.cls is OverloadGate for m in real_app.user_middleware)

def test_stuck_query_is_cancelled_and_answers_503():
    """Câu lệnh treo bị PostgreSQL huỷ thay vì giữ kết nối mãi; khách nhận câu "thử lại", không phải lỗi 500"""
    from fastapi.testclient import TestClient
    from sqlalchemy import text

    from app.config.database import make_engine
    from app.middlewares.errors import BUSY_RETRY, install_error_handlers

    eng = make_engine(settings.test_database_url, "-c statement_timeout=100")
    app = FastAPI()
    install_error_handlers(app)

    @app.get("/treo")
    def treo():
        with eng.connect() as c:
            c.execute(text("SELECT pg_sleep(5)"))

    r = TestClient(app).get("/treo")
    eng.dispose()
    assert r.status_code == 503 and r.json() == {"error": BUSY_RETRY} and r.headers["retry-after"] == "2"


def test_web_connections_have_timeouts():
    from sqlalchemy import text

    from app.config.database import WEB_TIMEOUTS, make_engine

    eng = make_engine(settings.test_database_url, WEB_TIMEOUTS)
    with eng.connect() as c:
        got = [c.scalar(text(f"SHOW {n}")) for n in ("statement_timeout", "lock_timeout", "idle_in_transaction_session_timeout")]
    eng.dispose()
    assert got == ["15s", "8s", "1min"]
