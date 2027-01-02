"""Controller — hồ sơ đăng ký Ban tổ chức (routers/applications.py)"""
import re

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy.orm import Session

from app.models.users import User
from app.schemas.applications import ApplicationIn, DecideApplicationIn
from app.services import applications, notify


def submit(body: ApplicationIn, user: User, db: Session, tasks: BackgroundTasks) -> dict:
    try:
        row = applications.submit(db, user, body.model_dump())
        result = {"application": applications.to_json(db, row)}
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.application_received(tasks, db, result["application"]["id"])
    return result


def update(body: ApplicationIn, user: User, db: Session) -> dict:
    try:
        row = applications.update(db, user, body.model_dump())
        result = {"application": applications.to_json(db, row)}
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def mine(user: User, db: Session) -> dict:
    return {"application": applications.latest(db, user)}


def admin_list(status: str, q: str, db: Session) -> dict:
    return applications.admin_list(db, status, q)


def decide(application_id: str, body: DecideApplicationIn, admin: User, db: Session, tasks: BackgroundTasks) -> dict:
    if not re.fullmatch(r"[0-9]{1,9}", application_id):
        raise HTTPException(404, applications.NOT_FOUND)
    try:
        row = applications.decide(db, admin, int(application_id), body.decision, body.reason, body.version)
        result = {"ok": True, "status": row.status}
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.application_decided(tasks, db, int(application_id))
    return result
