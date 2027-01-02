"""Ứng dụng FastAPI của TicketNow — mọi API nằm dưới /api"""
import asyncio
import contextlib
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.config.database import engine, get_db
from app.middlewares import ratelimit
from app.middlewares.errors import install_error_handlers
from app.middlewares.overload import install_overload_gate
from app.middlewares.request_guard import install_request_guard
from app.middlewares.security_headers import install_security_headers
from app.middlewares.security_log import install_security_log
from app.utils.spa import install_spa
from app.routers import admin, applications, auth, catalog, chatbot, contact, locations, manage, notifications, orders, organizer, payments, profiles, questions, queue, reports, resale, saved, share, totp, uploads
from app.services import hold_sweeper



@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Vòng nền nhả đơn giữ chỗ hết hạn (hold_sweeper_seconds = 0 → tắt); dừng sạch khi tắt máy chủ"""
    ratelimit.use_database(engine)  # mọi tiến trình đếm chung một chỗ
    task = (asyncio.create_task(hold_sweeper.run_sweeper(settings.hold_sweeper_seconds))
            if settings.hold_sweeper_seconds > 0 else None)
    try:
        yield
    finally:
        ratelimit.use_database(None)
        if task is not None:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task


app = FastAPI(title="TicketNow API", lifespan=lifespan)
install_error_handlers(app)

install_overload_gate(app)  # gắn đầu tiên = lớp trong cùng: phản hồi 503 vẫn được ghi log và có header bảo mật
install_request_guard(app)
install_security_log(app)  # sau request_guard: ghi được cả request bị chặn
install_security_headers(app)  # gắn sau cùng = lớp ngoài cùng: phản hồi bị chặn (413, 415) cũng có header

api = APIRouter(prefix="/api")


@api.get("/health", tags=["Hệ thống"])
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))  # không trả phiên bản PostgreSQL: API này công khai
    return {"ok": True}


app.include_router(api)
app.include_router(catalog.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(payments.router, prefix="/api")
app.include_router(applications.router, prefix="/api")
app.include_router(manage.router, prefix="/api")
app.include_router(organizer.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(uploads.router, prefix="/api")
app.include_router(locations.router, prefix="/api")
app.include_router(resale.router, prefix="/api")
app.include_router(questions.router, prefix="/api")
app.include_router(chatbot.router, prefix="/api")
app.include_router(profiles.router, prefix="/api")
app.include_router(queue.router, prefix="/api")
app.include_router(saved.router, prefix="/api")
app.include_router(share.router, prefix="/api")
app.include_router(contact.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(totp.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")


DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if settings.env == "prod" and (DIST / "index.html").is_file():
    install_spa(app, DIST)
