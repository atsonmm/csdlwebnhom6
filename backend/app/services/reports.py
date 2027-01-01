"""Khách báo cáo sự kiện vi phạm; Quản trị xem theo từng sự kiện rồi đánh dấu đã xử lý. Không tự gỡ sự kiện, không báo cho Ban tổ chức"""
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import report_quota
from app.models.catalog import Event
from app.models.reports import REASONS, EventReport
from app.models.users import Organizer, User
from app.services import admin_tools
from app.services.catalog import public_events_query
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str

DETAIL_MIN, DETAIL_MAX = 10, 1000
SHOWN = 500  # số báo cáo mới nhất trả về một lần


def create(db: Session, user: User, slug: str, reason: Any, raw_detail: Any) -> None:
    if as_str(reason) not in REASONS:
        raise HTTPException(400, "Hãy chọn lý do báo cáo")
    detail = as_str(raw_detail).strip()
    if len(detail) > DETAIL_MAX:
        raise HTTPException(400, f"Mô tả tối đa {DETAIL_MAX} ký tự")
    if reason == "other" and len(detail) < DETAIL_MIN:
        raise HTTPException(400, f"Hãy mô tả vấn đề (ít nhất {DETAIL_MIN} ký tự)")
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        raise HTTPException(404, "Không tìm thấy sự kiện")
    report_quota.hit(f"user:{user.id}")
    added = db.scalar(insert(EventReport).values(event_id=ev.id, user_id=user.id, reason=reason, detail=detail or None)
                      .on_conflict_do_nothing(constraint="uq_event_reports_event_user").returning(EventReport.id))
    if added is None:
        raise HTTPException(409, "Bạn đã báo cáo sự kiện này rồi")


def open_reports(db: Session) -> dict:
    """Báo cáo chưa xử lý gom theo sự kiện, sự kiện có báo cáo mới nhất trước. upTo = báo cáo mới nhất Quản trị nhìn thấy"""
    rows = db.execute(select(EventReport, Event, Organizer.org_name, User.name, User.email)
                      .join(Event, Event.id == EventReport.event_id).join(User, User.id == EventReport.user_id)
                      .outerjoin(Organizer, Organizer.user_id == Event.organizer_id)
                      .where(EventReport.resolved_at.is_(None)).order_by(EventReport.id.desc()).limit(SHOWN)).all()
    events: dict[int, dict] = {}
    for r, ev, org_name, name, email in rows:
        item = events.setdefault(ev.id, {"eventId": ev.id, "title": ev.title, "status": ev.status, "orgName": org_name or ev.host_name,
                                         "upTo": r.id, "reports": []})
        item["reports"].append({"id": r.id, "reason": r.reason, "detail": r.detail, "createdAt": iso_vn(r.created_at),
                                "reporterName": name, "reporterEmail": email})
    total = db.scalar(select(func.count(func.distinct(EventReport.event_id))).where(EventReport.resolved_at.is_(None))) or 0
    return {"events": list(events.values()), "openCount": total}


def resolve(db: Session, admin: User, event_id: int, up_to: Any) -> int:
    """Chỉ đóng các báo cáo tới upTo: báo cáo đến sau lúc Quản trị mở danh sách vẫn còn chờ xử lý"""
    if not isinstance(up_to, int) or isinstance(up_to, bool) or not 0 < up_to < 2**31:
        raise HTTPException(400, "Dữ liệu không hợp lệ")
    done = db.execute(update(EventReport).where(EventReport.event_id == event_id, EventReport.id <= up_to, EventReport.resolved_at.is_(None))
                      .values(resolved_at=func.now(), resolved_by=admin.id)).rowcount
    if not done:
        raise HTTPException(409, "Các báo cáo này đã được xử lý")
    title = db.scalar(select(Event.title).where(Event.id == event_id))
    admin_tools.log(db, admin, "report_resolve", "event", event_id, f"Xử lý {done} báo cáo của sự kiện “{title}”")
    return done
