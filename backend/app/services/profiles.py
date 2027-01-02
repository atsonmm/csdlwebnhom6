"""Trang cá nhân: hồ sơ người dùng (tự xem / sửa), trang công khai của Ban tổ chức, hồ sơ đầy đủ cho Quản trị.
Ảnh đại diện, ngày sinh, giới tính: migration 0027."""
from datetime import date, datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.middlewares.auth import public_user
from app.middlewares.ratelimit import LoginLimiter
from app.models.catalog import Event
from app.models.money_codes import MoneyCode
from app.models.sales import Order, Ticket
from app.models.users import Organizer, PasswordReset, User, UserSession
from app.services import uploads
from app.services.catalog import _cards, public_events_query
from app.utils.security import NO_PASSWORD, hash_password, verify_password
from app.utils.timefmt import VN, iso_vn
from app.utils.validators import PHONE_RE, as_str, check_new_password, new_email, normalize_phone, person_error, person_name, raw_str

GENDERS = ("male", "female", "other")


def _stats(db: Session, user_id: int) -> dict:
    paid = (Order.user_id == user_id, Order.status == "paid")
    orders, spent = db.execute(select(func.count(), func.coalesce(func.sum(Order.total), 0)).where(*paid)).one()
    tickets = db.scalar(select(func.count()).select_from(Ticket).join(Order, Order.id == Ticket.order_id).where(*paid)) or 0
    return {"orders": orders, "tickets": tickets, "spent": int(spent)}


def _organizer(db: Session, user_id: int, private: bool) -> dict | None:
    org = db.get(Organizer, user_id)
    if org is None:
        return None
    out = {"id": user_id, "orgName": org.org_name, "phone": org.phone, "description": org.description,
           "logoUrl": org.logo_url, "createdAt": iso_vn(org.created_at)}
    if private:
        out |= {"bankName": org.bank_name, "bankAccountHolder": org.bank_account_holder, "bankBranch": org.bank_branch,
                # chỉ hiện 4 số cuối tài khoản ngân hàng
                "bankAccountLast4": (org.bank_account_number or "")[-4:] or None}
    return out


def _recent_orders(db: Session, user_id: int, limit: int = 10) -> list[dict]:
    rows = db.execute(select(Order, Event.title, Event.slug).join(Event, Event.id == Order.event_id)
                      .where(Order.user_id == user_id).order_by(Order.created_at.desc()).limit(limit)).all()
    return [{"id": o.id, "event": title, "slug": slug, "total": o.total, "status": o.status, "method": o.method,
             "createdAt": iso_vn(o.created_at)} for o, title, slug in rows]


def _org_events(db: Session, user_id: int) -> list[dict]:
    rows = db.scalars(select(Event).where(Event.organizer_id == user_id).order_by(Event.created_at.desc())).all()
    return [{"id": e.id, "slug": e.slug, "title": e.title, "status": e.status, "city": e.city,
             "createdAt": iso_vn(e.created_at)} for e in rows]


def my_profile(db: Session, user: User) -> dict:
    """GET /auth/profile — hồ sơ của chính mình"""
    return {"user": public_user(user) | {"createdAt": iso_vn(user.created_at), "hasPassword": user.password_hash != NO_PASSWORD,
                                         "emailLocked": user.google_sub is not None, "gender": user.gender,
                                         "birthDate": user.birth_date.isoformat() if user.birth_date else None},
            "stats": _stats(db, user.id),
            "organizer": _organizer(db, user.id, private=True),
            "recentOrders": _recent_orders(db, user.id, 5)}


def _birth_date(raw: Any) -> date | None:
    if raw in ("", None):
        return None
    try:
        day = date.fromisoformat(as_str(raw))
    except ValueError:
        raise HTTPException(400, "Ngày sinh không hợp lệ") from None
    if not date(1900, 1, 1) <= day <= datetime.now(VN).date():
        raise HTTPException(400, "Ngày sinh không hợp lệ")
    return day


def _gender(raw: Any) -> str | None:
    if raw in ("", None):
        return None
    if raw not in GENDERS:
        raise HTTPException(400, "Giới tính không hợp lệ")
    return raw


def update_profile(db: Session, user: User, body: Any, limiter: LoginLimiter) -> dict:
    """PATCH /auth/profile — đổi họ tên, email, số điện thoại (phải còn ít nhất một cách liên lạc), ngày sinh, giới tính (không gửi = giữ nguyên).
    Đổi email cần mật khẩu: mã xác nhận rút tiền gửi về email này, ai mượn được phiên đăng nhập cũng không được tự trỏ sang hộp thư khác"""
    name = " ".join(as_str(body.name).split())
    if name != user.name and person_name(name) is None:  # tên cũ giữ nguyên thì không xét lại
        raise HTTPException(400, person_error(name))
    email = as_str(body.email).strip().lower() or None
    if email and email != user.email and new_email(email) is None:  # email cũ giữ nguyên thì không xét lại
        raise HTTPException(400, "Email không hợp lệ")
    if user.google_sub is not None and email != user.email:  # email đã được Google xác minh
        raise HTTPException(400, "Email của tài khoản liên kết Google không đổi được")
    phone = normalize_phone(body.phone) if as_str(body.phone).strip() else None
    if phone and not PHONE_RE.match(phone):
        raise HTTPException(400, "Số điện thoại không hợp lệ")
    if not email and not phone:
        raise HTTPException(400, "Cần giữ ít nhất email hoặc số điện thoại")
    for field, value, msg in (("email", email, "Email này đã được đăng ký"), ("phone", phone, "Số điện thoại này đã được đăng ký")):
        if value and db.scalar(select(User.id).where(getattr(User, field) == value, User.id != user.id)):
            raise HTTPException(409, msg)
    if email != user.email:
        key = f"email|{user.id}"
        limiter.check(key)
        if not verify_password(raw_str(body.currentPassword), user.password_hash):
            limiter.fail(key)
            raise HTTPException(400, "Mật khẩu hiện tại không đúng")
        limiter.clear(key)
        db.execute(delete(MoneyCode).where(MoneyCode.user_id == user.id))  # mã đã gửi tới địa chỉ cũ thì bỏ
        # liên kết đặt lại mật khẩu cũng vậy: dùng nó được tính là đã xác minh email, nên không được mang sang địa chỉ mới
        db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
        user.email_verified_at = None
    birth_date = _birth_date(body.birthDate) if "birthDate" in body.model_fields_set else user.birth_date
    gender = _gender(body.gender) if "gender" in body.model_fields_set else user.gender
    user.name, user.email, user.phone, user.birth_date, user.gender = name, email, phone, birth_date, gender
    try:
        db.flush()
    except IntegrityError as e:
        raise HTTPException(409, "Email hoặc số điện thoại đã được đăng ký") from e
    return my_profile(db, user)


def change_avatar(db: Session, user: User, data: bytes) -> dict:
    """POST /auth/avatar — lưu ảnh mới rồi mới xoá ảnh cũ"""
    old, user.avatar_url = user.avatar_url, uploads.save_for_user(db, user.id, data)
    url = user.avatar_url
    uploads.forget(db, old)
    db.commit()
    uploads.delete_image(old)
    return {"avatarUrl": url}


def change_password(db: Session, user: User, body: Any, limiter: LoginLimiter, keep_session: str) -> dict:
    """POST /auth/password — cần mật khẩu hiện tại; đăng xuất mọi thiết bị khác"""
    key = f"password|{user.id}"
    limiter.check(key)
    if not verify_password(raw_str(body.current), user.password_hash):
        limiter.fail(key)
        raise HTTPException(400, "Mật khẩu hiện tại không đúng")
    new = raw_str(body.password)
    check_new_password(new)
    limiter.clear(key)
    user.password_hash = hash_password(new)
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.token_hash != keep_session))
    db.flush()
    return {"ok": True}


def organizer_public(db: Session, org_id: int) -> dict:
    """GET /organizers/{id} — trang công khai của Ban tổ chức + sự kiện đang bán"""
    org = _organizer(db, org_id, private=False)
    if org is None:
        raise HTTPException(404, "Không tìm thấy Ban tổ chức")
    org.pop("phone", None)
    events = db.scalars(public_events_query().where(Event.organizer_id == org_id)).all()
    cards = _cards(db, list(events))
    cards.sort(key=lambda c: c.start)
    return {"organizer": org, "events": [c.model_dump(by_alias=True) for c in cards]}


def admin_user_detail(db: Session, user_id: int) -> dict:
    """GET /admin/users/{id} — toàn bộ hồ sơ một tài khoản cho Quản trị"""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Không tìm thấy tài khoản")
    org = _organizer(db, user.id, private=True)
    return {"user": public_user(user) | {"createdAt": iso_vn(user.created_at), "locked": user.locked_at is not None,
                                         "lockedAt": iso_vn(user.locked_at), "lockedReason": user.locked_reason},
            "stats": _stats(db, user.id),
            "organizer": org,
            "events": _org_events(db, user.id) if org else [],
            "recentOrders": _recent_orders(db, user.id, 10)}


# Quản trị · Sự kiện chia 3 mục: Chờ duyệt (đã có ở /admin/overview) | Đang mở bán | Đã đóng đơn
EVENT_GROUPS = {"open": {"on-sale", "upcoming-sale"}, "closed": {"closed", "ended", "cancelled", "rejected"}}


def admin_events(db: Session, group: str) -> dict:
    """GET /admin/events?group=open|closed — tóm tắt sự kiện (vé bán, doanh thu, phase) theo nhóm"""
    from app.services.manage import event_summaries  # import muộn: tránh vòng import

    if group not in EVENT_GROUPS:
        raise HTTPException(400, "Nhóm không hợp lệ")
    events = db.scalars(select(Event).where(Event.status != "pending").order_by(Event.created_at.desc())).all()
    rows = [s for s in event_summaries(db, list(events)) if s["phase"] in EVENT_GROUPS[group]]
    rows.sort(key=lambda s: (s["date"] or ""), reverse=group == "closed")
    return {"events": rows}
