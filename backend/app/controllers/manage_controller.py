"""Controller — xử lý request/response cho routers/manage.py: API Ban tổ chức & Quản trị sàn — giống server/manage.js của bản Node"""
import re
from fastapi import BackgroundTasks
from sqlalchemy.orm import Session
from app.middlewares.auth import public_user
from app.models.users import User
from app.middlewares.errors import not_found
from sqlalchemy import select
from app.models.catalog import Event
from app.services import admin_tools, manage, notify
from app.schemas.manage import OrganizerIn, OrganizerProfileIn, ReviewIn


def organizer_register(body: OrganizerIn, user: User, db: Session) -> dict:
    # POST /organizer/register
    manage.register_organizer(db, user, body.orgName, body.phone, body.description)
    db.commit()
    return {"user": public_user(user)}


def organizer_update_profile(body: OrganizerProfileIn, user: User, db: Session) -> dict:
    # PATCH /organizer/profile
    org = manage.validated_organizer(body.model_dump())
    manage.apply_organizer(db, user.id, org)
    db.commit()
    return {"organizer": manage.organizer_profile(db, user.id)}


def organizer_me(user: User, db: Session) -> dict:
    # GET /organizer/me
    return manage.organizer_dashboard(db, user)


def organizer_create_event(body: manage.OrgEventIn, user: User, db: Session) -> dict:
    # POST /organizer/events
    try:
        ev = manage.create_org_event(db, user, body)
        result = {"event": manage.event_summaries(db, [ev])[0]}
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def admin_overview(_admin: User, db: Session) -> dict:
    # GET /admin/overview
    return manage.overview(db)


def admin_review(event_id: str, body: ReviewIn, _admin: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /admin/events/{event_id}/review
    if not re.fullmatch(r"[0-9]{1,10}", event_id) or int(event_id) > 2_147_483_647:
        raise not_found(manage.REVIEW_NOT_FOUND)
    try:
        result = manage.review(db, int(event_id), body.decision, body.reason)
        title = db.scalar(select(Event.title).where(Event.id == int(event_id)))
        ok = result["status"] == "approved"
        note = " ".join(str(body.reason or "").split())[:300] or manage.DEFAULT_REJECT_REASON
        admin_tools.log(db, _admin, "event_approve" if ok else "event_reject", "event", event_id,
                        f"Duyệt sự kiện “{title}”" if ok else f"Trả lại sự kiện “{title}” — {note}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.event_reviewed(tasks, db, int(event_id))
    return result


def organizer_stats(days: int, user: User, db: Session) -> dict:
    # GET /organizer/stats
    return {"days": manage.organizer_stats(db, user.id, days)}


def organizer_event(event_id: str, user: User, db: Session) -> dict:
    # GET /organizer/events/{event_id}
    if not re.fullmatch(r"[0-9]{1,10}", event_id) or int(event_id) > 2_147_483_647:
        raise not_found(manage.EVENT_NOT_FOUND)
    return manage.organizer_event_detail(db, user.id, int(event_id))
