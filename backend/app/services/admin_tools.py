"""Công cụ vận hành của Admin: nhật ký thao tác, quản lý người dùng (khoá / mở), tin bán lại đáng ngờ + gỡ tin.

Mọi thao tác ghi nhật ký CÙNG transaction với thao tác (người gọi commit) → không có thao tác nào mà thiếu dấu vết."""
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.models.audit import ACTIONS, AdminAudit
from app.models.catalog import Event, TicketTier
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.users import Organizer, User, UserSession
from app.services import manage, resale
from app.services.catalog import _escape_like
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str

LOW_PRICE_RATIO = 0.5  # tin có giá dưới một nửa giá gốc bị gắn cờ "đáng ngờ" (cùng ngưỡng cảnh báo bên người bán)
REASON_MSG = "Lý do cần 5–300 ký tự"
PAGE_SIZE = 20


def log(db: Session, admin: User, action: str, target_type: str, target_id: Any, summary: str) -> None:
    """Ghi một dòng nhật ký (flush, không commit — người gọi commit cùng thao tác)"""
    assert action in ACTIONS, action
    db.add(AdminAudit(admin_id=admin.id, action=action, target_type=target_type, target_id=str(target_id),
                      summary=summary[:500]))
    db.flush()


def _page(page: Any) -> int:
    return int(page) if isinstance(page, str) and re.fullmatch(r"[0-9]{1,6}", page) and int(page) >= 1 else 1


def audit_list(db: Session, action: str, page: Any) -> dict:
    """GET /admin/audit?action=&page= — mới trước, 20 dòng / trang"""
    if action and action not in ACTIONS:
        raise HTTPException(400, "Loại thao tác không hợp lệ")
    p = _page(page)
    q = select(AdminAudit, User.name).outerjoin(User, User.id == AdminAudit.admin_id)
    cnt = select(func.count()).select_from(AdminAudit)
    if action:
        q, cnt = q.where(AdminAudit.action == action), cnt.where(AdminAudit.action == action)
    rows = db.execute(q.order_by(AdminAudit.created_at.desc(), AdminAudit.id.desc())
                      .limit(PAGE_SIZE).offset((p - 1) * PAGE_SIZE)).all()
    return {"items": [{"id": a.id, "action": a.action, "targetType": a.target_type, "targetId": a.target_id,
                       "summary": a.summary, "adminName": name, "createdAt": iso_vn(a.created_at)} for a, name in rows],
            "total": db.scalar(cnt) or 0, "page": p, "pageSize": PAGE_SIZE}


# ------------------------------------------------------------------ người dùng
def users_list(db: Session, q: str, role: str, locked: str, page: Any) -> dict:
    """GET /admin/users?q=&role=&locked=&page= — tìm theo tên / email / số điện thoại"""
    if role and role not in ("customer", "organizer", "admin"):
        raise HTTPException(400, "Vai trò không hợp lệ")
    p = _page(page)
    conds = []
    text = " ".join((q or "").split())[:80]
    if text:
        like = f"%{_escape_like(text)}%"
        conds.append(or_(*(col.ilike(like, escape="\\") for col in (User.name, User.email, User.phone))))
    if role:
        conds.append(User.role == role)
    if locked == "yes":
        conds.append(User.locked_at.is_not(None))
    elif locked == "no":
        conds.append(User.locked_at.is_(None))
    total = db.scalar(select(func.count()).select_from(User).where(*conds)) or 0
    rows = db.execute(select(User, Organizer.org_name).outerjoin(Organizer, Organizer.user_id == User.id).where(*conds)
                      .order_by(User.created_at.desc(), User.id.desc()).limit(PAGE_SIZE).offset((p - 1) * PAGE_SIZE)).all()
    return {"users": [{"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "role": u.role,
                       "orgName": org, "createdAt": iso_vn(u.created_at), "locked": u.locked_at is not None,
                       "lockedReason": u.locked_reason} for u, org in rows],
            "total": total, "page": p, "pageSize": PAGE_SIZE}


def set_lock(db: Session, admin: User, user_id: int, locked: Any, reason: Any) -> dict:
    """Khoá / mở khoá. Khoá = đặt locked_at + thu hồi mọi phiên đang mở. Không khoá admin (kể cả chính mình)."""
    if not isinstance(locked, bool):  # thiếu / sai kiểu không được hiểu thành "mở khoá"
        raise HTTPException(400, "Dữ liệu không hợp lệ")
    text = " ".join(as_str(reason).split())
    if locked and not 5 <= len(text) <= 300:
        raise HTTPException(400, REASON_MSG)
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise HTTPException(404, "Không tìm thấy tài khoản")
    if user.role == "admin":
        raise HTTPException(403, "Không thể khoá tài khoản quản trị")
    if locked == (user.locked_at is not None):
        raise HTTPException(409, "Tài khoản đã ở trạng thái này")
    if locked:
        user.locked_at, user.locked_reason = manage.now_utc(), text
        db.execute(delete(UserSession).where(UserSession.user_id == user.id))
    else:
        user.locked_at, user.locked_reason = None, None
    log(db, admin, "user_lock" if locked else "user_unlock", "user", user.id,
        f"{'Khoá' if locked else 'Mở khoá'} tài khoản {user.email or user.phone}" + (f" — {text}" if locked else ""))
    db.flush()
    return {"user": {"id": user.id, "locked": locked, "lockedReason": user.locked_reason}}


# ------------------------------------------------------------------ tin bán lại
def listings(db: Session, flag: str, status: str) -> dict:
    """GET /admin/resale-listings?flag=low|all&status=listed|sold|cancelled|all
    suspicious = giá < 50% giá gốc HOẶC người bán lập tài khoản trong 24 giờ qua"""
    if flag not in ("low", "all") or status not in ("listed", "sold", "cancelled", "all"):
        raise HTTPException(400, "Tham số không hợp lệ")
    now = manage.now_utc()
    q = (select(ResaleListing, TicketTier.price, TicketTier.name, Event.title, User.name, User.created_at)
         .join(TicketTier, (TicketTier.event_id == ResaleListing.event_id) & (TicketTier.id == ResaleListing.tier_id))
         .join(Event, Event.id == ResaleListing.event_id).join(User, User.id == ResaleListing.seller_id))
    if status != "all":
        q = q.where(ResaleListing.status == status)
    if flag == "low":
        q = q.where(ResaleListing.price < TicketTier.price * LOW_PRICE_RATIO)
    rows = db.execute(q.order_by(ResaleListing.created_at.desc()).limit(100)).all()
    ids = [r[0].id for r in rows]
    qty = dict(db.execute(select(ResaleListingTicket.listing_id, func.count())
                          .where(ResaleListingTicket.listing_id.in_(ids), ResaleListingTicket.status.in_(("listed", "held")))
                          .group_by(ResaleListingTicket.listing_id)).all()) if ids else {}
    out = []
    for lst, face, tier_name, title, seller, seller_created in rows:
        low = lst.price < face * LOW_PRICE_RATIO
        new_seller = (now - seller_created).total_seconds() < 86400
        out.append({"id": lst.id, "eventTitle": title, "tierName": tier_name, "price": lst.price, "facePrice": face,
                    "qty": int(qty.get(lst.id, 0)), "status": lst.status, "sellerName": seller,
                    "createdAt": iso_vn(lst.created_at),
                    "flags": [f for f, on in (("low_price", low), ("new_seller", new_seller)) if on]})
    return {"listings": out}


def remove_listing(db: Session, admin: User, listing_id: str, reason: Any) -> dict:
    """Gỡ tin vi phạm: dùng chung resale.cancel_listing (nhả người đang giữ chỗ, mở khoá vé), ghi nhật ký cùng transaction"""
    text = " ".join(as_str(reason).split())
    if not 5 <= len(text) <= 300:
        raise HTTPException(400, REASON_MSG)
    lst = resale.cancel_listing(db, admin, listing_id, as_admin=True)
    log(db, admin, "listing_remove", "listing", lst.id, f"Gỡ tin bán lại {lst.id} — {text}")
    return {"listing": {"id": lst.id, "status": lst.status}}
