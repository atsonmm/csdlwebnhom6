"""Chống treo khi quá đông khách: mỗi tiến trình chỉ xử lý tối đa `max_active` request cùng lúc.

Trước đây request vào bao nhiêu nhận bấy nhiêu. Mỗi request giữ một kết nối CSDL và cần một luồng để chạy, nên khi quá đông,
các luồng đứng chờ kết nối còn các request đang giữ kết nối lại chờ luồng để trả: cả tiến trình treo, phải khởi động lại.
Giới hạn này nhỏ hơn số kết nối của pool (config/database.py) nên request đã được nhận thì luôn có kết nối.

Request vượt mức xếp hàng theo thứ tự đến; chờ quá `max_wait` giây → 503 kèm Retry-After. Từ chối TRƯỚC khi vào API nên khách
nhận 503 chắc chắn chưa bị trừ vé, bấm lại là an toàn."""
import asyncio
from weakref import WeakKeyDictionary

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config.settings import settings

CROWDED = "Hệ thống đang đông khách, vui lòng thử lại sau ít giây"
EXEMPT = {"/api/health"}  # Docker dùng để biết máy chủ còn sống; bận không có nghĩa là hỏng


class OverloadGate:
    def __init__(self, app: ASGIApp, max_active: int, max_wait: float) -> None:
        self.app = app
        self.max_active = max_active
        self.max_wait = max_wait
        # Semaphore gắn với một vòng lặp sự kiện. Uvicorn chỉ có một vòng mỗi tiến trình; TestClient mở mỗi client một vòng.
        self._by_loop: WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = WeakKeyDictionary()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"] in EXEMPT:
            await self.app(scope, receive, send)
            return
        slots = self._by_loop.setdefault(asyncio.get_running_loop(), asyncio.Semaphore(self.max_active))
        try:
            async with asyncio.timeout(self.max_wait):
                await slots.acquire()
        except TimeoutError:
            busy = JSONResponse({"error": CROWDED}, status_code=503, headers={"Retry-After": "5"})
            await busy(scope, receive, send)
            return
        try:
            await self.app(scope, receive, send)
        finally:
            slots.release()


def install_overload_gate(app: FastAPI) -> None:
    app.add_middleware(OverloadGate, max_active=settings.max_active_requests, max_wait=settings.overload_wait_seconds)
