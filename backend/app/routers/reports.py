"""Báo cáo sự kiện vi phạm: khách gửi, Quản trị xử lý"""
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import require_role, require_user
from app.models.users import User
from app.services import reports

router = APIRouter(tags=["Báo cáo sự kiện"])
ADMIN = require_role("admin")


class ReportIn(BaseModel):
    reason: Any = ""  # scam | wrong_info | inappropriate | copyright | other
    detail: Any = ""  # ≤ 1000 ký tự; bắt buộc (từ 10 ký tự) khi reason = other


class ResolveIn(BaseModel):
    upTo: Any = None  # upTo của sự kiện trong GET /admin/event-reports


@router.post("/events/{slug}/report", status_code=201)
def report_event(slug: str, body: ReportIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Báo cáo sự kiện vi phạm; mỗi tài khoản một lần cho mỗi sự kiện (lần sau → 409)"""
    reports.create(db, user, slug, body.reason, body.detail)
    db.commit()
    return {"ok": True}


@router.get("/admin/event-reports")
def admin_event_reports(_admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Báo cáo chưa xử lý, gom theo sự kiện; openCount = số sự kiện đang bị báo cáo"""
    return reports.open_reports(db)


@router.post("/admin/event-reports/{event_id}/resolve")
def admin_resolve_reports(event_id: str, body: ResolveIn, admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Đánh dấu đã xử lý các báo cáo của một sự kiện (tới upTo)"""
    if not (event_id.isascii() and event_id.isdigit() and int(event_id) < 2**31):
        raise HTTPException(404, "Không tìm thấy")
    done = reports.resolve(db, admin, int(event_id), body.upTo)
    db.commit()
    return {"resolved": done}
