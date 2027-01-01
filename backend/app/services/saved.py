"""Lưu sự kiện, theo dõi Ban tổ chức, nhắc mở bán.

Bấm lại nhiều lần không lỗi (thêm trùng thì bỏ qua). Lời nhắc do vòng nền gửi: mỗi lượt "nhận việc" bằng cách ghi sent_at
trong một câu UPDATE có SKIP LOCKED, nên nhiều tiến trình máy chủ cùng chạy cũng không gửi trùng."""
import logging
from collections.abc import Callable
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import and_, delete, func, or_, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config.database import SessionLocal
from app.models.catalog import Event, Show
from app.models.saved import OrganizerFollow, SavedEvent, SaleReminder
from app.models.users import Organizer, User
from app.services import inbox, mailer, notify
from app.services.catalog import _cards, public_events_query

log = logging.getLogger("ticketnhip.reminders")
BATCH = 50
RETRY_FOR = timedelta(hours=1)  # máy chủ thư lỗi: thử lại trong một giờ kể từ lúc mở bán


def _event(db: Session, slug: str) -> Event:
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        raise HTTPException(404, "Không tìm thấy sự kiện")
    return ev


def ids(db: Session, user: User) -> dict:
    """GET /saved/ids — đủ để tô trạng thái các nút"""
    def slugs(model, *where):
        return list(db.scalars(select(Event.slug).join(model, model.event_id == Event.id).where(model.user_id == user.id, *where)))

    return {"events": slugs(SavedEvent), "reminders": slugs(SaleReminder, SaleReminder.sent_at.is_(None)),
            "organizers": list(db.scalars(select(OrganizerFollow.organizer_id).where(OrganizerFollow.user_id == user.id)))}


def overview(db: Session, user: User) -> dict:
    """GET /saved — trang Đã lưu: mới bấm trước, bỏ qua sự kiện không còn công khai"""
    def cards(model, *where):
        events = db.scalars(public_events_query().join(model, model.event_id == Event.id)
                            .where(model.user_id == user.id, *where).order_by(model.created_at.desc(), Event.id)).all()
        return [c.model_dump(by_alias=True) for c in _cards(db, list(events))]

    orgs = db.scalars(select(Organizer).join(OrganizerFollow, OrganizerFollow.organizer_id == Organizer.user_id)
                      .where(OrganizerFollow.user_id == user.id).order_by(OrganizerFollow.created_at.desc())).all()
    return {"events": cards(SavedEvent), "reminders": cards(SaleReminder, SaleReminder.sent_at.is_(None)),
            "organizers": [{"id": o.user_id, "orgName": o.org_name, "logoUrl": o.logo_url} for o in orgs]}


def save_event(db: Session, user: User, slug: str) -> None:
    db.execute(insert(SavedEvent).values(user_id=user.id, event_id=_event(db, slug).id).on_conflict_do_nothing())


def unsave_event(db: Session, user: User, slug: str) -> None:
    db.execute(delete(SavedEvent).where(SavedEvent.user_id == user.id, SavedEvent.event_id.in_(select(Event.id).where(Event.slug == slug))))


def follow(db: Session, user: User, org_id: int) -> None:
    if db.get(Organizer, org_id) is None:
        raise HTTPException(404, "Không tìm thấy Ban tổ chức")
    db.execute(insert(OrganizerFollow).values(user_id=user.id, organizer_id=org_id).on_conflict_do_nothing())


def unfollow(db: Session, user: User, org_id: int) -> None:
    db.execute(delete(OrganizerFollow).where(OrganizerFollow.user_id == user.id, OrganizerFollow.organizer_id == org_id))


def remind(db: Session, user: User, slug: str) -> None:
    ev = _event(db, slug)
    if ev.sale_start is None or ev.sale_start <= datetime.now(timezone.utc):
        raise HTTPException(400, "Sự kiện đã mở bán, bạn có thể mua vé ngay")
    if not user.email:
        raise HTTPException(400, "Hãy thêm email ở Trang cá nhân để nhận lời nhắc")
    # đã nhắc rồi mà Ban tổ chức dời ngày mở bán: bấm lại thì chờ lần mở bán mới
    inbox.forget_sale_opened(db, user.id, ev.id)
    db.execute(insert(SaleReminder).values(user_id=user.id, event_id=ev.id)
               .on_conflict_do_update(index_elements=["user_id", "event_id"], set_={"sent_at": None}))


def cancel_reminder(db: Session, user: User, slug: str) -> None:
    db.execute(delete(SaleReminder).where(SaleReminder.user_id == user.id, SaleReminder.event_id.in_(select(Event.id).where(Event.slug == slug))))


def send_due(session_factory: Callable[[], Session] = SessionLocal) -> int:
    """Gửi lời nhắc của các sự kiện vừa mở bán → số email đã gửi. Thông báo trên web luôn được lưu;
    chưa cấu hình email thì phần email để nguyên, chờ lượt sau."""
    now = datetime.now(timezone.utc)
    key = tuple_(SaleReminder.user_id, SaleReminder.event_id)
    with session_factory() as db:
        ready = (select(SaleReminder.user_id, SaleReminder.event_id)
                 .join(Event, Event.id == SaleReminder.event_id).join(User, User.id == SaleReminder.user_id)
                 .where(SaleReminder.sent_at.is_(None), Event.status == "approved", Event.active,
                        or_(Event.sale_start.is_(None), Event.sale_start <= now),
                        or_(Event.ticket_sale_end_at.is_(None), Event.ticket_sale_end_at > now),
                        select(Show.id).where(Show.event_id == Event.id, Show.active, Show.starts_at > now).exists(),
                        and_(User.email.is_not(None), User.locked_at.is_(None))))
        inbox.add_sale_opened(db, ready)
        db.commit()
        if not mailer.configured():
            return 0
        due = ready.order_by(SaleReminder.created_at).limit(BATCH).with_for_update(of=SaleReminder, skip_locked=True)
        rows = [tuple(r) for r in db.execute(due)]
        if not rows:
            return 0
        db.execute(update(SaleReminder).where(key.in_(rows)).values(sent_at=func.now()))
        messages = notify.sale_opened(db, rows)
        db.commit()  # nhận việc xong và trả kết nối CSDL trước khi gửi (có thể lâu)
        sent = mailer.send_all(messages)
        if sent == 0:
            fresh = select(Event.id).where(Event.sale_start > now - RETRY_FOR)
            db.execute(update(SaleReminder).where(key.in_(rows), SaleReminder.event_id.in_(fresh)).values(sent_at=None))
            db.commit()
        log.info("Nhắc mở bán: đã gửi %d/%d email", sent, len(messages))
        return sent
