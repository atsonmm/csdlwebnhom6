"""Thẻ xem trước liên kết sự kiện, chỉ nginx gọi để chèn vào trang (không phải API cho giao diện)"""
from fastapi import APIRouter, Depends, Request
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.config.settings import settings
from app.services import share

router = APIRouter(include_in_schema=False)


@router.get("/share/{slug}", response_class=HTMLResponse)
def event_share(slug: str, request: Request, db: Session = Depends(get_db)) -> HTMLResponse:
    # Chưa đặt PUBLIC_URL (chạy trên máy cá nhân): dùng địa chỉ đang mở
    here = f"{request.headers.get('x-forwarded-proto', request.url.scheme)}://{request.headers.get('host', '')}"
    return HTMLResponse(share.event_tags(db, slug, settings.public_url or here), headers={"Cache-Control": "no-store"})
