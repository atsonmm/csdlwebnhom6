"""Hồ sơ đăng ký Ban tổ chức: khách gửi → Admin duyệt (thành Ban tổ chức) hoặc trả lại (khách sửa rồi gửi lại).

Bảng organizers chỉ được ghi khi duyệt, nên mọi quyền của Ban tổ chức vẫn chỉ dựa vào users.role như trước."""
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.applications import OrganizerApplication as App
from app.models.catalog import Category
from app.models.locations import Province
from app.models.users import Organizer, User
from app.services import admin_tools
from app.services.catalog import _escape_like
from app.services.manage import image_url, validated_payout
from app.utils.textnorm import has_words, normalize_vi
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str, is_phone, new_email, normalize_phone, person_name

TAX_RE = re.compile(r"[0-9]{10}(-[0-9]{3})?")
WEB_RE = re.compile(r"https?://[^\s/]+\.[^\s/]{2,}(/\S*)?", re.IGNORECASE)
STATUSES = ("pending", "approved", "rejected")
DESCRIPTION_MIN, DESCRIPTION_MAX = 30, 500
LIST_MAX = 100
NOT_FOUND = "Không tìm thấy hồ sơ đăng ký"
EDITED = "Người đăng ký vừa sửa hồ sơ này, hãy xem lại trước khi quyết định"


def _text(raw: dict, key: str, low: int, high: int, message: str) -> str:
    value = " ".join(as_str(raw.get(key)).split())
    if not low <= len(value) <= high or (low and not has_words(value)):
        raise HTTPException(400, message)
    return value


def validated(db: Session, raw: dict) -> dict:
    """Kiểm tra toàn bộ hồ sơ (4 bước của form) → cột của organizer_applications"""
    kind = raw.get("kind")
    if kind not in ("individual", "company"):
        raise HTTPException(400, "Vui lòng chọn cá nhân hoặc doanh nghiệp")
    name = _text(raw, "orgName", 2, 80, "Vui lòng nhập tên đơn vị tổ chức (2–80 ký tự)")
    tax = None
    if kind == "company":
        tax = re.sub(r"\s", "", as_str(raw.get("taxCode")))
        if not TAX_RE.fullmatch(tax):
            raise HTTPException(400, "Mã số thuế gồm 10 chữ số, hoặc 10 chữ số kèm -XXX của chi nhánh")
    category = as_str(raw.get("category"))
    if not category or db.get(Category, category[:40]) is None:
        raise HTTPException(400, "Vui lòng chọn lĩnh vực tổ chức chính")
    description = as_str(raw.get("description")).strip()
    if not DESCRIPTION_MIN <= len(description) <= DESCRIPTION_MAX or not has_words(description, 15, None):
        raise HTTPException(400, f"Giới thiệu đơn vị cần {DESCRIPTION_MIN}–{DESCRIPTION_MAX} ký tự")
    website = as_str(raw.get("website")).strip()
    if website and (len(website) > 200 or not WEB_RE.fullmatch(website)):
        raise HTTPException(400, "Website cần bắt đầu bằng http:// hoặc https://")
    contact = _text(raw, "contactName", 2, 60, "Vui lòng nhập họ tên người đại diện (2–60 ký tự)")
    if person_name(contact) is None:
        raise HTTPException(400, "Họ tên người đại diện chỉ gồm chữ cái (2–60 ký tự)")
    title = _text(raw, "contactTitle", 0, 60, "Chức vụ tối đa 60 ký tự")
    if not is_phone(raw.get("phone")):
        raise HTTPException(400, "Số điện thoại liên hệ không hợp lệ")
    email = new_email(raw.get("email"))
    if email is None:
        raise HTTPException(400, "Email liên hệ không hợp lệ")
    province = raw.get("provinceCode")
    if isinstance(province, bool) or not isinstance(province, int) or not 0 < province < 1000 or db.get(Province, province) is None:
        raise HTTPException(400, "Vui lòng chọn tỉnh / thành phố")
    address = _text(raw, "address", 5, 200, "Vui lòng nhập địa chỉ (5–200 ký tự)")
    payout = validated_payout(raw.get("payout") or {})
    if raw.get("acceptTerms") is not True:
        raise HTTPException(400, "Bạn cần đồng ý với Điều khoản dành cho Ban tổ chức")
    return {"kind": kind, "org_name": name, "tax_code": tax, "category_id": category, "description": description,
            "website": website or None, "logo_url": image_url(raw.get("logoUrl")), "contact_name": contact,
            "contact_title": title or None, "phone": normalize_phone(raw.get("phone")), "email": email,
            "province_code": province, "address": address, "bank_name": payout["bankName"],
            "bank_account_number": payout["accountNumber"], "bank_account_holder": payout["accountHolder"],
            "bank_branch": payout["branch"]}


def submit(db: Session, user: User, raw: dict) -> App:
    """Gửi hồ sơ mới (hoặc gửi lại sau khi bị trả). Khoá dòng tài khoản: bấm gửi hai lần chỉ ra một hồ sơ"""
    db.refresh(user, with_for_update=True)
    if user.role == "admin":
        raise HTTPException(400, "Tài khoản quản trị không thể đăng ký làm Ban tổ chức")
    if user.role == "organizer":
        raise HTTPException(409, "Tài khoản của bạn đã là Ban tổ chức")
    if db.scalar(select(App.id).where(App.user_id == user.id, App.status == "pending")) is not None:
        raise HTTPException(409, "Hồ sơ của bạn đang chờ duyệt")
    row = App(user_id=user.id, **validated(db, raw))
    db.add(row)
    db.flush()
    db.refresh(row)
    return row


def update(db: Session, user: User, raw: dict) -> App:
    """Khách sửa hồ sơ của mình khi còn chờ duyệt: giữ mã hồ sơ và thứ tự chờ. Khoá dòng hồ sơ như decide() nên
    không thể sửa một hồ sơ vừa được duyệt"""
    row = db.scalar(select(App).where(App.user_id == user.id, App.status == "pending").with_for_update()
                    .execution_options(populate_existing=True))
    if row is None:
        raise HTTPException(409, "Hồ sơ không còn chờ duyệt nên không sửa được nữa")
    for column, value in validated(db, raw).items():
        setattr(row, column, value)
    row.edited_at = func.clock_timestamp()
    db.flush()
    db.refresh(row)
    return row


def version(a: App) -> str:
    """Đổi sau mỗi lần khách sửa"""
    return (a.edited_at or a.created_at).isoformat()


def to_json(db: Session, a: App) -> dict:
    return {"id": a.id, "code": f"HS-{a.id:05d}", "status": a.status, "kind": a.kind, "orgName": a.org_name, "taxCode": a.tax_code,
            "category": a.category_id, "categoryLabel": db.get(Category, a.category_id).label,
            "description": a.description, "website": a.website, "logoUrl": a.logo_url, "contactName": a.contact_name,
            "contactTitle": a.contact_title, "phone": a.phone, "email": a.email, "provinceCode": a.province_code,
            "provinceName": db.get(Province, a.province_code).name, "address": a.address,
            "payout": {"bankName": a.bank_name, "accountNumber": a.bank_account_number,
                       "accountHolder": a.bank_account_holder, "branch": a.bank_branch},
            "rejectReason": a.reject_reason, "createdAt": iso_vn(a.created_at), "editedAt": iso_vn(a.edited_at),
            "version": version(a), "decidedAt": iso_vn(a.decided_at)}


def latest(db: Session, user: User) -> dict | None:
    """Hồ sơ mới nhất của chính người dùng (None = chưa gửi lần nào)"""
    row = db.scalar(select(App).where(App.user_id == user.id).order_by(App.id.desc()).limit(1))
    return to_json(db, row) if row else None


# ------------------------------------------------------------------ Admin
def _checks(db: Session, a: App) -> list[dict]:
    """Những điểm sàn tự đối chiếu, kể cả điểm đạt để Admin biết đã kiểm gì. Chỉ nhắc, không tự từ chối"""
    out = []

    def check(ok: bool, passed: str, warning: str) -> None:
        out.append({"ok": ok, "text": passed if ok else warning})

    other = (App.user_id != a.user_id) & App.status.in_(("pending", "approved"))
    if a.tax_code:
        check(db.scalar(select(App.id).where(other, App.tax_code == a.tax_code).limit(1)) is None,
              "Mã số thuế chưa dùng ở hồ sơ khác", "Mã số thuế trùng với hồ sơ của tài khoản khác")
    in_apps = select(App.user_id).where(other, App.bank_account_number == a.bank_account_number)
    in_orgs = select(Organizer.user_id).where(Organizer.user_id != a.user_id, Organizer.bank_account_number == a.bank_account_number)
    check(db.scalar(in_apps.union(in_orgs).limit(1)) is None,
          "Số tài khoản chưa dùng ở đơn vị khác", "Số tài khoản nhận tiền trùng với đơn vị khác")
    check(db.scalar(select(Organizer.user_id).where(Organizer.user_id != a.user_id,
                                                    func.lower(Organizer.org_name) == a.org_name.lower()).limit(1)) is None,
          "Tên đơn vị chưa có Ban tổ chức nào dùng", "Tên đơn vị trùng với một Ban tổ chức đang hoạt động")
    if a.kind == "individual":
        # “Khắc Thái” khớp “NGUYEN KHAC THAI”: người đăng ký hay bỏ họ, ngân hàng thì ghi đủ
        holder, contact = (set(normalize_vi(x).split()) for x in (a.bank_account_holder, a.contact_name))
        check(contact <= holder or holder <= contact,
              "Chủ tài khoản khớp tên người đại diện", "Tên chủ tài khoản khác tên người đại diện")
    return out


def _history(db: Session, user_ids: set[int]) -> dict[int, list[dict]]:
    """Mọi lần nộp của từng tài khoản, mới nhất trước"""
    out: dict[int, list[dict]] = {}
    if user_ids:
        stmt = select(App, User.name).outerjoin(User, User.id == App.decided_by).where(App.user_id.in_(user_ids)).order_by(App.id.desc())
        for h, decider in db.execute(stmt):
            out.setdefault(h.user_id, []).append({
                "id": h.id, "code": f"HS-{h.id:05d}", "status": h.status, "createdAt": iso_vn(h.created_at),
                "decidedAt": iso_vn(h.decided_at), "decidedBy": decider, "rejectReason": h.reject_reason})
    return out


def admin_list(db: Session, status: str, q: str) -> dict:
    """Hồ sơ theo trạng thái: đang chờ → cũ trước (ai gửi trước duyệt trước), đã xử lý → mới trước"""
    if status not in STATUSES:
        raise HTTPException(400, "Trạng thái không hợp lệ")
    stmt = select(App, User).join(User, User.id == App.user_id).where(App.status == status)
    text = " ".join((q or "").split())[:80]
    if text:
        like = f"%{_escape_like(text)}%"
        stmt = stmt.where(or_(*(col.ilike(like, escape="\\") for col in (
            App.org_name, App.contact_name, App.email, App.phone, App.tax_code))))
    order = (App.id,) if status == "pending" else (App.decided_at.desc(), App.id.desc())
    rows = db.execute(stmt.order_by(*order).limit(LIST_MAX)).all()
    history = _history(db, {a.user_id for a, _ in rows})
    pending = db.scalar(select(func.count()).select_from(App).where(App.status == "pending")) or 0
    out = []
    for a, u in rows:
        checks = _checks(db, a) if a.status == "pending" else []
        out.append(to_json(db, a) | {
            "account": {"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "createdAt": iso_vn(u.created_at),
                        "google": u.google_sub is not None},
            "attempts": len(history[a.user_id]), "history": history[a.user_id],
            "checks": checks, "warnings": [x["text"] for x in checks if not x["ok"]]})
    return {"pending": pending, "applications": out}


def decide(db: Session, admin: User, application_id: int, decision: Any, reason: Any, seen: Any = None) -> App:
    """Duyệt → ghi hồ sơ Ban tổ chức + đổi vai trò; trả lại → bắt buộc lý do. Ghi nhật ký cùng transaction.
    seen: bản Admin đang xem. Khách đã sửa sau đó (có thể đổi cả tài khoản nhận tiền) → 409, bắt xem lại"""
    if decision not in ("approve", "reject"):
        raise HTTPException(400, "Quyết định không hợp lệ")
    a = db.scalar(select(App).where(App.id == application_id).with_for_update())
    if a is None:
        raise HTTPException(404, NOT_FOUND)
    if a.status != "pending":
        raise HTTPException(409, "Hồ sơ này đã được xử lý")
    if a.edited_at is not None and seen != version(a):
        raise HTTPException(409, EDITED)
    if decision == "reject":
        note = " ".join(as_str(reason).split())
        if not 5 <= len(note) <= 300:
            raise HTTPException(400, admin_tools.REASON_MSG)
        a.status, a.reject_reason = "rejected", note
        summary, action = f"Trả lại hồ sơ đăng ký của “{a.org_name}” — {note}", "organizer_reject"
    else:
        user = db.get(User, a.user_id, with_for_update=True, populate_existing=True)
        if user.locked_at is not None:
            raise HTTPException(409, "Tài khoản này đang bị khoá, không thể duyệt")
        values = {"org_name": a.org_name, "phone": a.phone, "description": a.description, "logo_url": a.logo_url,
                  "bank_name": a.bank_name, "bank_account_number": a.bank_account_number,
                  "bank_account_holder": a.bank_account_holder, "bank_branch": a.bank_branch}
        db.execute(insert(Organizer).values(user_id=user.id, **values)
                   .on_conflict_do_update(index_elements=["user_id"], set_=values))
        user.role = "organizer"
        a.status = "approved"
        summary, action = f"Duyệt Ban tổ chức “{a.org_name}”", "organizer_approve"
    a.decided_at, a.decided_by = func.now(), admin.id
    db.flush()
    db.refresh(a)
    admin_tools.log(db, admin, action, "organizer", a.user_id, summary)
    return a
