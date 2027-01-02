"""API đọc danh mục: sự kiện, suất, hạng vé, sơ đồ, trang chủ, vé còn lại
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/catalog_controller.py"""
from typing import Literal
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.config.database import get_db
from app.middlewares.auth import current_user
from app.models.users import User
from app.schemas.catalog import Availability, CategoryList, CouponList, CouponOut, EventDetail, EventList, HomeOut
from app.controllers import catalog_controller as ctrl

router = APIRouter(tags=["Danh mục"])


@router.get("/categories", response_model=CategoryList, response_model_by_alias=True)
def categories(db: Session = Depends(get_db)) -> CategoryList:
    return ctrl.categories(db)


@router.get("/coupons", response_model=CouponList, response_model_by_alias=True)
def coupons(user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> CouponList:
    """Các mã giảm giá đang bật để khách chọn ở bước Thanh toán; used = tài khoản này đã dùng"""
    return ctrl.coupons(user, db)


@router.get("/coupons/{code}", response_model=CouponOut, response_model_by_alias=True)
def coupon(code: str, user: User | None = Depends(current_user), db: Session = Depends(get_db)) -> CouponOut:
    return ctrl.coupon(code, user, db)


@router.get("/events", response_model=EventList, response_model_by_alias=True)
def event_list(
    q: str | None = Query(None, max_length=100, description="Tìm không dấu theo tên, thành phố, địa điểm, thể loại"),
    category: str | None = None,
    city: str | None = None,
    organizer: bool = Query(False, description="Chỉ sự kiện do Ban tổ chức tạo"),
    sort: Literal["start", "reviewed"] = "start",
    limit: int = Query(60, ge=1, le=200),
    db: Session = Depends(get_db),
) -> EventList:
    return ctrl.event_list(q, category, city, organizer, sort, limit, db)


@router.get("/events/{slug}/availability", response_model=Availability, response_model_by_alias=True,
            response_model_exclude_none=True)
def event_availability(slug: str, show: str | None = None, user: User | None = Depends(current_user),
                       db: Session = Depends(get_db)) -> Availability:
    """Vé còn lại theo hạng; đăng nhập thì có thêm `held` (vé bạn đang giữ — hạn mức theo tài khoản)"""
    return ctrl.event_availability(slug, show, db, user.id if user else None)


@router.get("/events/{slug}/resale")
def event_resale(
    slug: str,
    show: str | None = None,
    tier: str | None = None,
    sort: Literal["price_asc", "price_desc", "newest"] = "price_asc",
    partial: bool = False,
    viewer: User | None = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Vé bán lại của một sự kiện (chợ sang tay, migration 0016): lọc suất / hạng / chỉ tin cho mua lẻ, sắp theo giá"""
    return ctrl.event_resale(slug, show, tier, sort, partial, viewer, db)


@router.get("/events/{slug}", response_model=EventDetail, response_model_by_alias=True)
def event_detail(slug: str, db: Session = Depends(get_db)) -> EventDetail:
    return ctrl.event_detail(slug, db)


@router.get("/home", response_model=HomeOut, response_model_by_alias=True)
def home(db: Session = Depends(get_db)) -> HomeOut:
    return ctrl.home(db)


@router.get("/maps/{map_id}")
def venue_map(map_id: str, db: Session = Depends(get_db)) -> dict:
    return ctrl.venue_map(map_id, db)
