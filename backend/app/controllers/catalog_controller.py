"""Controller — xử lý request/response cho routers/catalog.py: API đọc danh mục: sự kiện, suất, hạng vé, sơ đồ, trang chủ, vé còn lại"""
from typing import Literal
from sqlalchemy.orm import Session
from app.middlewares.errors import not_found
from app.models.users import User
from app.schemas.catalog import Availability, CategoryList, CouponList, CouponOut, EventDetail, EventList, HomeOut
from app.services import catalog as svc


def categories(db: Session) -> CategoryList:
    # GET /categories
    return CategoryList(categories=svc.list_categories(db))


def coupons(user: User | None, db: Session) -> CouponList:
    # GET /coupons
    return CouponList(coupons=svc.list_coupons(db, user))


def coupon(code: str, user: User | None, db: Session) -> CouponOut:
    # GET /coupons/{code}
    found = svc.get_coupon(db, code, user)
    if found is None:
        raise not_found("Mã giảm giá không hợp lệ")
    return found


def event_list(q: str | None, category: str | None, city: str | None, organizer: bool, sort: Literal["start", "reviewed"], limit: int, db: Session) -> EventList:
    # GET /events
    return EventList(events=svc.list_events(db, q=q, category=category, city=city, organizer=organizer,
                                            sort=sort, limit=limit))


def event_availability(slug: str, show: str | None, db: Session, user_id: int | None = None) -> Availability:
    # GET /events/{slug}/availability
    try:
        return svc.availability(db, slug, show, user_id)
    except svc.EventNotFound:
        raise not_found("Sự kiện không tồn tại") from None
    except svc.ShowNotFound:
        raise not_found("Suất diễn không tồn tại") from None


def event_resale(slug: str, show, tier, sort, partial, viewer, db: Session) -> dict:
    # GET /events/{slug}/resale
    from app.services import resale

    found = resale.event_listings(db, slug, show, tier, sort, partial, viewer.id if viewer else None)
    if found is None:
        raise not_found("Sự kiện không tồn tại")
    return found


def event_detail(slug: str, db: Session) -> EventDetail:
    # GET /events/{slug}
    found = svc.get_event_detail(db, slug)
    if found is None:
        raise not_found("Sự kiện không tồn tại")
    return found


def home(db: Session) -> HomeOut:
    # GET /home
    return HomeOut(sections=svc.home_sections(db))


def venue_map(map_id: str, db: Session) -> dict:
    # GET /maps/{map_id}
    found = svc.get_map(db, map_id)
    if found is None:
        raise not_found("Sơ đồ không tồn tại")
    return found
