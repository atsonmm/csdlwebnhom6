"""Màn duyệt hồ sơ của Admin: khối `review` của GET /admin/events/{id} (không migration, tính động).

checklist: 8 mục, mỗi mục {key, label, status: pass|warn|fail, note}. Luật (đã chốt với người dùng 2026-11-22):
  media (poster + banner) · description (strip HTML: ≥300 pass, 100–299 warn, <100 fail) · schedule (không suất tương lai /
  đóng bán đã qua / <2 giờ = fail; <24 giờ = warn) · pricing (lẫn hạng 0đ = fail; toàn 0đ = warn) · capacity (sơ đồ: tổng
  chỗ trên sơ đồ phải bằng tổng vé phát hành) · bank · terms · duplicate (cùng tên + địa điểm + giờ với sự kiện khác).
"""
import re
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit import AdminAudit
from app.models.catalog import Event, MapSeat, MapZone, Show, TicketTier, VenueMap
from app.models.locations import Province, Ward
from app.models.questions import EventQuestion
from app.models.users import Organizer, User
from app.services import manage
from app.utils.timefmt import iso_vn

TAG_RE = re.compile(r"<[^>]*>")
DESC_PASS, DESC_WARN = 300, 100
CLOSE_FAIL, CLOSE_WARN = timedelta(hours=2), timedelta(hours=24)
REASON_SEP = " — "


def _item(key: str, label: str, status: str, note: str) -> dict:
    return {"key": key, "label": label, "status": status, "note": note}


def description_length(parts: list[str] | None) -> int:
    text = TAG_RE.sub(" ", " ".join(parts or []))
    return len(" ".join(text.split()))


def _fmt(dt: datetime) -> str:
    return dt.astimezone(manage.VN).strftime("%H:%M %d/%m/%Y")


def checklist(db: Session, ev: Event, org: Organizer | None, now: datetime) -> tuple[list[dict], list[dict]]:
    shows = list(db.scalars(select(Show).where(Show.event_id == ev.id, Show.active).order_by(Show.starts_at)))
    tiers = list(db.scalars(select(TicketTier).where(TicketTier.event_id == ev.id, TicketTier.active)
                            .order_by(TicketTier.sort_order)))
    out: list[dict] = []

    # 1. media
    missing = [n for n, v in (("poster", ev.poster_url), ("banner", ev.banner_url)) if not v]
    out.append(_item("media", "Poster & banner", "fail" if missing else "pass",
                     f"Thiếu {' và '.join(missing)}" if missing else "Có đủ poster và banner"))

    # 2. mô tả
    n = description_length(ev.description)
    st = "pass" if n >= DESC_PASS else "warn" if n >= DESC_WARN else "fail"
    out.append(_item("description", "Mô tả sự kiện", st, f"{n} ký tự (nên ≥ {DESC_PASS})"))

    # 3. thời gian & suất diễn
    future = [s for s in shows if s.starts_at > now]
    if not future:
        out.append(_item("schedule", "Thời gian & suất diễn", "fail", "Không có suất diễn nào trong tương lai"))
    else:
        close = ev.ticket_sale_end_at or future[-1].starts_at
        left = close - now
        if left <= CLOSE_FAIL:
            out.append(_item("schedule", "Thời gian & suất diễn", "fail",
                             f"Đóng bán vé lúc {_fmt(close)}: đã qua hoặc còn dưới 2 giờ"))
        elif left < CLOSE_WARN:
            out.append(_item("schedule", "Thời gian & suất diễn", "warn", f"Đóng bán vé lúc {_fmt(close)}: còn dưới 24 giờ"))
        else:
            out.append(_item("schedule", "Thời gian & suất diễn", "pass",
                             f"{len(future)} suất sắp diễn, đóng bán vé lúc {_fmt(close)}"))

    # 4. giá vé
    zero = [t for t in tiers if t.price <= 0]
    if not tiers:
        out.append(_item("pricing", "Giá vé", "fail", "Chưa có hạng vé nào"))
    elif zero and len(zero) == len(tiers):
        out.append(_item("pricing", "Giá vé", "warn", "Toàn bộ hạng vé 0 ₫ (sự kiện miễn phí) — kiểm tra lại"))
    elif zero:
        out.append(_item("pricing", "Giá vé", "fail", f"Lẫn hạng vé 0 ₫: {', '.join(t.name for t in zero)} — nghi nhập nhầm"))
    else:
        out.append(_item("pricing", "Giá vé", "pass", f"{len(tiers)} hạng vé, đều có giá"))

    # 5. sức chứa & sơ đồ
    issued = sum(t.capacity for t in tiers)
    if ev.map_id is None:
        out.append(_item("capacity", "Sức chứa & sơ đồ", "fail" if issued <= 0 else "pass",
                         "Tổng sức chứa phải > 0" if issued <= 0 else f"{issued} vé, không áp dụng sơ đồ"))
    else:
        standing = int(db.scalar(select(func.coalesce(func.sum(MapZone.capacity), 0)).where(MapZone.map_id == ev.map_id, MapZone.kind == "standing")) or 0)  # khu NGỒI đã nằm trong MapSeat
        seats = int(db.scalar(select(func.count()).select_from(MapSeat).where(MapSeat.map_id == ev.map_id)) or 0)
        total = standing + seats
        if issued <= 0 or total <= 0:
            out.append(_item("capacity", "Sức chứa & sơ đồ", "fail", f"Sơ đồ {total} chỗ, phát hành {issued} vé: sức chứa phải > 0"))
        elif total != issued:
            out.append(_item("capacity", "Sức chứa & sơ đồ", "fail", f"Sơ đồ có {total} chỗ nhưng phát hành {issued} vé"))
        else:
            out.append(_item("capacity", "Sức chứa & sơ đồ", "pass", f"Sơ đồ và vé phát hành khớp: {total} chỗ"))

    # 6. ngân hàng
    bank = [org.bank_name, org.bank_account_number, org.bank_account_holder] if org else []
    ok_bank = bool(bank) and all(v and str(v).strip() for v in bank)
    out.append(_item("bank", "Tài khoản nhận tiền của BTC", "pass" if ok_bank else "fail",
                     "Đã điền đủ ngân hàng, số tài khoản, chủ tài khoản" if ok_bank else "BTC chưa điền đủ thông tin nhận tiền"))

    # 7. điều khoản
    has_terms = bool((ev.terms_and_conditions or "").strip())
    out.append(_item("terms", "Điều khoản", "pass" if has_terms else "fail", "Có nội dung điều khoản" if has_terms else "Điều khoản trống"))

    # 8. trùng lặp: cùng tên (không phân biệt hoa thường) + địa điểm + giờ bắt đầu của một suất, trừ sự kiện đã huỷ / trả lại
    starts = [s.starts_at for s in shows]
    dups: list[dict] = []
    if starts:
        rows = db.execute(
            select(Event.id, Event.title, Event.status).join(Show, Show.event_id == Event.id)
            .where(Event.id != ev.id, Event.status.in_(("pending", "approved")), Show.active, Show.starts_at.in_(starts),
                   func.lower(Event.title) == ev.title.lower(), func.lower(Event.venue) == ev.venue.lower()).distinct()).all()
        dups = [{"id": i, "title": t, "status": s} for i, t, s in rows]
    out.append(_item("duplicate", "Trùng sự kiện khác", "fail" if dups else "pass",
                     f"Trùng {len(dups)} sự kiện: cùng tên, địa điểm, giờ bắt đầu" if dups else "Không trùng sự kiện nào"))
    return out, dups


def organizer_block(db: Session, ev: Event) -> tuple[dict | None, Organizer | None]:
    if ev.organizer_id is None:
        return None, None
    org = db.get(Organizer, ev.organizer_id)
    user = db.get(User, ev.organizer_id)
    others = list(db.scalars(select(Event).where(Event.organizer_id == ev.organizer_id, Event.id != ev.id)))
    sums = manage.event_summaries(db, others)
    ids = [e.id for e in others] + [ev.id]
    rejected_logged = {int(r) for r in db.scalars(select(AdminAudit.target_id).where(
        AdminAudit.action == "event_reject", AdminAudit.target_type == "event", AdminAudit.target_id.in_([str(i) for i in ids])))}
    rejects = int(db.scalar(select(func.count()).select_from(AdminAudit).where(
        AdminAudit.action == "event_reject", AdminAudit.target_type == "event",
        AdminAudit.target_id.in_([str(i) for i in ids]))) or 0)
    # hồ sơ bị trả lại trước khi có nhật ký (migration 0025): tính thêm sự kiện đang ở trạng thái 'rejected' chưa có dòng nhật ký
    rejects += sum(1 for e in others + [ev] if e.status == "rejected" and e.id not in rejected_logged)
    stats = {"events": len(others), "approved": sum(1 for e in others if e.status == "approved"),
             "rejections": rejects, "ticketsSold": sum(s["sold"] for s in sums),
             "joinedAt": iso_vn(org.created_at) if org else None,
             "locked": bool(user and user.locked_at), "lockedReason": user.locked_reason if user else None}
    return stats, org


def previous_rejection(db: Session, ev: Event) -> dict | None:
    """Lần trả lại gần nhất: dòng nhật ký 'event_reject' mới nhất của sự kiện (lý do nằm sau ' — '), không có thì lý do đang lưu"""
    row = db.execute(select(AdminAudit.summary, AdminAudit.created_at).where(
        AdminAudit.action == "event_reject", AdminAudit.target_type == "event", AdminAudit.target_id == str(ev.id))
        .order_by(AdminAudit.created_at.desc(), AdminAudit.id.desc()).limit(1)).first()
    if row is not None:
        summary, at = row
        reason = summary.split("”" + REASON_SEP, 1)[1] if ("”" + REASON_SEP) in summary else None
        return {"reason": reason or ev.reject_reason, "at": iso_vn(at)}
    if ev.reject_reason:
        return {"reason": ev.reject_reason, "at": iso_vn(ev.reviewed_at) if ev.reviewed_at else None}
    return None


def detail_block(db: Session, ev: Event) -> dict:
    """Dữ liệu thô cho tab "Hồ sơ chi tiết" (đọc thẳng từ CSDL, không phụ thuộc JSON trang khách)"""
    shows = list(db.scalars(select(Show).where(Show.event_id == ev.id, Show.active).order_by(Show.starts_at)))
    tiers = list(db.scalars(select(TicketTier).where(TicketTier.event_id == ev.id, TicketTier.active).order_by(TicketTier.sort_order)))
    qs = list(db.scalars(select(EventQuestion).where(EventQuestion.event_id == ev.id).order_by(EventQuestion.sort_order)))
    vmap = db.get(VenueMap, ev.map_id) if ev.map_id else None
    map_info = None
    if vmap is not None:
        standing = int(db.scalar(select(func.coalesce(func.sum(MapZone.capacity), 0)).where(MapZone.map_id == vmap.id, MapZone.kind == "standing")) or 0)
        seats = int(db.scalar(select(func.count()).select_from(MapSeat).where(MapSeat.map_id == vmap.id)) or 0)
        map_info = {"id": vmap.id, "name": vmap.name, "kind": vmap.kind, "imageUrl": vmap.image_url, "standing": standing, "seats": seats}
    org = db.get(Organizer, ev.organizer_id) if ev.organizer_id is not None else None
    province = db.get(Province, ev.province_code) if ev.province_code is not None else None
    ward = db.get(Ward, ev.ward_code) if ev.ward_code is not None else None
    return {"province": province.name if province else None, "ward": ward.name if ward else None, "street": ev.street or None,
            "hostName": ev.host_name, "hostBio": ev.host_bio, "introImages": ev.intro_images or [],
            "organizerForm": ({"orgName": org.org_name, "phone": org.phone, "description": org.description, "logoUrl": org.logo_url,
                               "bankName": org.bank_name, "bankAccountNumber": org.bank_account_number,
                               "bankAccountHolder": org.bank_account_holder, "bankBranch": org.bank_branch} if org else None),
            "posterUrl": ev.poster_url, "bannerUrl": ev.banner_url, "isOnline": bool(ev.is_online), "layout": ev.layout,
            "venue": ev.venue, "address": ev.address, "city": ev.city, "category": ev.category_id,
            "description": ev.description or [], "notes": ev.notes or [], "terms": ev.terms_and_conditions or "", "contactEmail": ev.contact_email,
            "saleStart": iso_vn(ev.sale_start) if ev.sale_start else None,
            "saleEnd": iso_vn(ev.ticket_sale_end_at) if ev.ticket_sale_end_at else None,
            "shows": [{"id": s.id, "startsAt": iso_vn(s.starts_at), "endTime": s.end_time.strftime("%H:%M")} for s in shows],
            "tiers": [{"id": t.id, "name": t.name, "price": t.price, "capacity": t.capacity, "maxPerOrder": t.max_per_order,
                       "perks": t.perks or ""} for t in tiers],
            "map": map_info,
            "questions": [{"id": q.id, "kind": q.kind, "label": q.label, "required": q.required,
                           "options": q.options} for q in qs]}


def review_block(db: Session, ev: Event) -> dict:
    now = manage.now_utc()
    stats, org = organizer_block(db, ev)
    items, dups = checklist(db, ev, org, now)
    return {"checklist": items, "organizerStats": stats, "duplicateEvents": dups,
            "previousRejection": previous_rejection(db, ev), "detail": detail_block(db, ev)}
