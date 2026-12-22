"""Controller — bảng câu hỏi khi đặt vé: xử lý request/response cho routers/questions.py"""
from sqlalchemy.orm import Session

from app.middlewares.errors import not_found
from app.models.catalog import Event
from app.models.users import User
from app.schemas.questions import QuestionsIn
from app.services import questions
from app.services.catalog import public_events_query
from app.services.org_orders import own_event


def organizer_list(event_id: int, user: User, db: Session) -> dict:
    # GET /organizer/events/{id}/questions — lần đọc đầu tạo câu Điều khoản mặc định nên phải commit
    own_event(db, user.id, event_id)
    result = {"questions": [questions.question_json(q) for q in questions.list_for_event(db, event_id)]}
    db.commit()
    return result


def organizer_replace(event_id: int, body: QuestionsIn, user: User, db: Session) -> dict:
    # PUT /organizer/events/{id}/questions
    try:
        rows = questions.replace_for_event(db, user.id, event_id, body.questions)
        result = {"questions": [questions.question_json(q) for q in rows]}
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def public_list(slug: str, db: Session) -> dict:
    # GET /events/{slug}/questions — chỉ sự kiện công khai
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        raise not_found("Sự kiện không tồn tại")
    result = {"questions": [questions.question_json(q) for q in questions.list_for_event(db, ev.id)]}
    db.commit()
    return result
