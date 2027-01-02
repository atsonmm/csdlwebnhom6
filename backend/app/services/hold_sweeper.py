"""Dọn đơn giữ chỗ hết hạn trong nền (spec 2026-11-11-checkout-hold-questions, mục 4).

Lớp 1 (nhả lười) nằm ở booking.hold_order / confirm_order và catalog.availability — chỉ động tới suất đang có người hỏi.
Lớp 2 (file này): vòng lặp asyncio trong lifespan của FastAPI, mỗi `hold_sweeper_seconds` giây nhả MỌI đơn hết hạn còn lại
(người dùng đóng tab / mất mạng). Không phụ thuộc đồng hồ giao diện, không cần pg_cron."""
import asyncio
import logging
from typing import Callable

from sqlalchemy.orm import Session

from app.config.database import SessionLocal
from app.middlewares import ratelimit
from app.services import booking, event_queue, inbox, saved

log = logging.getLogger("ticketnhip.hold_sweeper")


def sweep_once(session_factory: Callable[[], Session] = SessionLocal) -> int:
    """Nhả mọi đơn 'pending' đã quá hạn bằng một session riêng; trả về số đơn đã nhả"""
    with session_factory() as db:
        released = booking.release_expired(db)
        db.commit()
        ratelimit.sweep(db)
        event_queue.sweep(db)  # dòng phòng chờ đã hết hạn / bỏ đi
        inbox.purge(db)  # thông báo cũ quá 90 ngày
        db.commit()
        return len(released)


def tick() -> None:
    """Một lượt việc nền: nhả đơn hết hạn, rồi gửi lời nhắc mở bán (việc trước lỗi thì việc sau vẫn chạy)"""
    try:
        sweep_once()
    finally:
        saved.send_due()


async def run_sweeper(interval_seconds: float = 60.0, sweep: Callable[[], object] | None = None) -> None:
    """Chạy mãi tới khi bị huỷ. Ngủ trước rồi mới dọn (khởi động / test ngắn không đụng CSDL); lỗi một lượt chỉ ghi log,
    vòng lặp vẫn sống. `sweep` mặc định gọi tick (tra theo tên lúc gọi để test thay thế được)."""
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            await asyncio.to_thread(sweep or (lambda: tick()))
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 — vòng nền không được chết vì một lượt lỗi
            log.exception("Dọn đơn giữ chỗ hết hạn lỗi, thử lại ở lượt sau")
