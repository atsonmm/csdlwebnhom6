"""Truy vấn danh mục từ PostgreSQL. Chỉ trả dữ liệu công khai:
sự kiện đã duyệt và active, suất và hạng vé active."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from sqlalchemy import Select, exists, func, select
from sqlalchemy.orm import Session

from app.models.catalog import Category as CategoryRow
from app.models.catalog import HOME_SECTIONS, Event, HomeSlot, MapGroup, MapSeat, MapZone, Show, TicketTier, VenueMap
from app.models.sales import Coupon, Order, OrderItem, SeatHold
from app.models.saved import SavedEvent
from app.models.users import Organizer, User
from app.config.rules import MAX_PER_ORDER
from app.services.stock import open_stock, show_stats, tier_stats
from app.schemas.catalog import Availability, Category, CouponOut, EventCard, HomeCard, EventDetail, OrganizerOut, ShowOut, TierOut, TierRemaining
from app.utils.textnorm import normalize_vi
from app.utils.timefmt import hhmm, iso_vn
from app.utils.online import public_address

DEFAULT_ORG_BIO = "Ban tổ chức trên TicketNow."
RELATED_LIMIT = 4
NEW_FOR = timedelta(days=7)  # "mới mở bán" trong 7 ngày đầu
HOT_LIMIT = 10  # "Đang thịnh hành"
HOT_WINDOW = timedelta(days=30)
HOT_SAVE_WEIGHT = 0.5  # một lượt lưu bằng nửa vé bán được
LOW_SHARE = 0.1  # "sắp hết vé" khi còn từ 10% số vé trở xuống


# ---------------------------------------------------------------- danh mục, mã giảm giá
def list_categories(db: Session) -> list[Category]:
    rows = db.scalars(select(CategoryRow).order_by(CategoryRow.sort_order)).all()
    return [Category(id=r.id, label=r.label, dot=r.dot) for r in rows]


def used_coupons(db: Session, user: User | None) -> set[str]:
    """Mã tài khoản này đã dùng ở đơn đã thanh toán (khách chưa đăng nhập: rỗng)"""
    if user is None:
        return set()
    return set(db.scalars(select(Order.coupon_code).where(Order.user_id == user.id, Order.status == "paid",
                                                          Order.coupon_code.is_not(None)).distinct()))


def list_coupons(db: Session, user: User | None = None) -> list[CouponOut]:
    """Mọi mã đang bật, hiện công khai ở bước Thanh toán"""
    rows = db.scalars(select(Coupon).where(Coupon.active).order_by(Coupon.min_order, Coupon.code))
    used = used_coupons(db, user)
    return [CouponOut(code=c.code, amount=c.amount, min_order=c.min_order, used=c.code in used) for c in rows]


def get_coupon(db: Session, code: str, user: User | None = None) -> CouponOut | None:
    row = db.scalar(select(Coupon).where(func.upper(Coupon.code) == code.upper(), Coupon.active))
    if row is None:
        return None
    return CouponOut(code=row.code, amount=row.amount, min_order=row.min_order, used=row.code in used_coupons(db, user))


# ---------------------------------------------------------------- sự kiện công khai
def public_events_query() -> Select:
    """Sự kiện khách xem được: đã duyệt, active, còn ít nhất 1 suất active"""
    has_show = exists().where(Show.event_id == Event.id, Show.active)
    return select(Event).where(Event.status == "approved", Event.active, has_show)


def _active_shows(db: Session, event_ids: list[int]) -> dict[int, list[Show]]:
    out: dict[int, list[Show]] = {i: [] for i in event_ids}
    rows = db.scalars(select(Show).where(Show.event_id.in_(event_ids), Show.active).order_by(Show.starts_at, Show.id))
    for s in rows:
        out[s.event_id].append(s)
    return out


def _sale_status(ev: Event, now: datetime) -> str:
    return "coming" if ev.sale_start is not None and ev.sale_start > now else "on-sale"


def sale_state(*, now: datetime, last_show: datetime, sale_start: datetime | None, sale_end: datetime | None,
               remaining: int, capacity: int) -> str:
    """Tình trạng bán để hiện nhãn trên thẻ. remaining / capacity chỉ tính các suất chưa diễn."""
    if last_show <= now:
        return "ended"
    if sale_start is not None and sale_start > now:
        return "coming"
    if remaining <= 0:
        return "sold-out"
    if sale_end is not None and sale_end <= now:
        return "closed"
    if remaining <= capacity * LOW_SHARE:
        return "low"
    if sale_start is not None and now - sale_start <= NEW_FOR:
        return "new"
    return "on-sale"


def _cards(db: Session, events: list[Event]) -> list[EventCard]:
    """Dựng thẻ cho nhiều sự kiện bằng vài truy vấn gộp (không truy vấn lặp theo từng sự kiện)"""
    if not events:
        return []
    ids = [e.id for e in events]
    labels = dict(db.execute(select(CategoryRow.id, CategoryRow.label)).all())
    shows = _active_shows(db, ids)
    min_price = dict(
        db.execute(
            select(TicketTier.event_id, func.min(TicketTier.price))
            .where(TicketTier.event_id.in_(ids), TicketTier.active)
            .group_by(TicketTier.event_id)
        ).all()
    )
    from app.services.resale import resale_counts  # import muộn: resale dùng public_events_query

    resale = resale_counts(db, ids)
    now = datetime.now(timezone.utc)
    stock = open_stock(db, events, now)
    cards = []
    for e in events:
        first = shows[e.id][0]
        remaining, capacity = stock.get(e.id, (0, 0))
        cards.append(
            EventCard(
                slug=e.slug,
                title=e.title,
                category=e.category_id,
                category_label=labels.get(e.category_id, "Khác"),
                city=e.city,
                venue=e.venue,
                start=iso_vn(first.starts_at),
                start_time=hhmm(first.starts_at),
                min_price=min_price.get(e.id, 0),
                status=_sale_status(e, now),
                sale_state=sale_state(now=now, last_show=shows[e.id][-1].starts_at, sale_start=e.sale_start,
                                      sale_end=e.ticket_sale_end_at, remaining=remaining, capacity=capacity),
                sale_opens_at=iso_vn(e.sale_start),
                poster_url=e.poster_url,
                banner_url=e.banner_url,
                resale_count=resale.get(e.id, 0),  # 0016: vé đang bán lại thật (tin còn mở)
            )
        )
    return cards


def to_card(db: Session, event: Event) -> EventCard:
    return _cards(db, [event])[0]


def tier_remaining(db: Session, event: Event, show_id: str) -> dict[str, int]:
    """Vé còn lại theo hạng của một suất.
    Theo loại vé hoặc theo khu: capacity trừ presold trừ sold (bảng tier_stock).
    Theo ghế: số ghế của nhóm chưa có trong seat_holds của suất."""
    return {tid: st.remaining for (_eid, tid), st in tier_stats(db, [event], show_id).items()}


def _organizer(db: Session, ev: Event) -> OrganizerOut:
    if ev.organizer_id is not None:
        org = db.get(Organizer, ev.organizer_id)
        return OrganizerOut(id=ev.organizer_id, name=org.org_name, bio=org.description or DEFAULT_ORG_BIO, logo_url=org.logo_url)
    return OrganizerOut(name=ev.host_name or "[BAN TỔ CHỨC]", bio=ev.host_bio or DEFAULT_ORG_BIO)


def _related(db: Session, ev: Event, limit: int = RELATED_LIMIT) -> list[EventCard]:
    others = list(db.scalars(public_events_query().where(Event.id != ev.id)))
    shows = _active_shows(db, [e.id for e in others])
    others.sort(key=lambda e: (-2 * (e.category_id == ev.category_id) - (e.city == ev.city), shows[e.id][0].starts_at))
    return _cards(db, others[:limit])  # chọn trước, chỉ dựng thẻ cho các sự kiện được hiện


def get_event_detail(db: Session, slug: str) -> EventDetail | None:
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        return None
    return build_event_detail(db, ev)


def is_sold_out(db: Session, ev: Event) -> bool:
    """Mọi suất chưa diễn đều hết vé (tính cả vé đang được giữ)"""
    now = datetime.now(timezone.utc)
    open_ids = {s.id for s in _active_shows(db, [ev.id])[ev.id] if s.starts_at > now}
    return not any(st.remaining > 0 for (_e, sid, _t), st in show_stats(db, [ev]).items() if sid in open_ids)


def build_event_detail(db: Session, ev: Event, *, with_related: bool = True) -> EventDetail:
    """JSON trang sự kiện cho MỘT sự kiện bất kỳ trạng thái (bản công khai lọc trước bằng public_events_query;
    Admin xem trước hồ sơ chờ duyệt dùng with_related=False)"""
    card = to_card(db, ev)
    shows = _active_shows(db, [ev.id])[ev.id]
    category = db.get(CategoryRow, ev.category_id)
    rows = db.execute(
        select(TicketTier, MapGroup.label, MapGroup.color, MapGroup.min_age, MapGroup.policy)
        .outerjoin(MapGroup, (MapGroup.map_id == ev.map_id) & (MapGroup.id == TicketTier.group_id))
        .where(TicketTier.event_id == ev.id, TicketTier.active)
        .order_by(TicketTier.sort_order, TicketTier.id)
    ).all()
    now = datetime.now(timezone.utc)
    open_ids = [s.id for s in shows if s.starts_at > now]
    per_show = show_stats(db, [ev])
    current = open_ids[0] if open_ids else shows[0].id  # vé hiển thị theo suất còn mở đầu tiên
    remaining = {tid: st.remaining for (_e, sid, tid), st in per_show.items() if sid == current}
    sold_out = not any(st.remaining > 0 for (_e, sid, _t), st in per_show.items() if sid in open_ids)
    tiers = [
        TierOut(
            id=t.id,
            name=t.name,
            price=t.price,
            perks=t.perks,
            capacity=t.capacity,
            remaining=remaining.get(t.id, 0),
            max=min(t.max_per_order, MAX_PER_ORDER),  # hạng cũ có thể > 10: kẹp theo trần chung
            group=t.group_id,
            group_label=label if t.group_id else None,
            color=color if t.group_id else None,
            seated=t.seated,
            min_age=min_age,
            policy=policy or "",
        )
        for t, label, color, min_age, policy in rows
    ]
    return EventDetail(
        **card.model_dump(),
        marker=category.dot if category else "bg-ink",
        address=public_address(ev),
        end_time=hhmm(shows[0].end_time),
        shows=[
            ShowOut(id=s.id, start=iso_vn(s.starts_at), start_time=hhmm(s.starts_at), end_time=hhmm(s.end_time),
                    closed=s.starts_at <= now)
            for s in shows
        ],
        layout=ev.layout,
        map=ev.map_id,
        organizer=_organizer(db, ev),
        description=list(ev.description),
        notes=list(ev.notes),
        tiers=tiers,
        max_per_order=MAX_PER_ORDER,
        sold_out=sold_out,
        related=_related(db, ev) if with_related else [],
        intro_images=list(ev.intro_images or []),
        is_online=bool(ev.is_online),
        terms=ev.terms_and_conditions,
        can_contact=bool(ev.contact_email),
        sale_ends_at=iso_vn(ev.ticket_sale_end_at),
    )


class EventNotFound(Exception):
    pass


class ShowNotFound(Exception):
    pass


def availability(db: Session, slug: str, show_id: str | None, user_id: int | None = None) -> Availability:
    """Vé còn lại theo hạng của một suất (mặc định: suất active sớm nhất).
    Ném EventNotFound / ShowNotFound nếu sự kiện hoặc suất không công khai."""
    ev = db.scalar(public_events_query().where(Event.slug == slug))
    if ev is None:
        raise EventNotFound
    shows = _active_shows(db, [ev.id])[ev.id]
    show = next((s for s in shows if s.id == show_id), None) if show_id else shows[0]
    if show is None:
        raise ShowNotFound
    from app.services.booking import release_expired  # import muộn: booking import catalog

    if release_expired(db, event_id=ev.id, show_id=show.id):  # nhả lười đơn giữ chỗ hết hạn của suất này
        db.commit()
    remaining = tier_remaining(db, ev, show.id)
    order = db.scalars(select(TicketTier.id).where(TicketTier.event_id == ev.id, TicketTier.active)
                       .order_by(TicketTier.sort_order, TicketTier.id)).all()
    unavailable = None
    if ev.layout in ("seats", "mixed"):
        unavailable = sorted(db.scalars(select(SeatHold.seat_id).where(SeatHold.event_id == ev.id,
                                                                        SeatHold.show_id == show.id)))
    held = None
    if user_id is not None:  # hạn mức theo tài khoản: UI trừ phần đã giữ khỏi số tối đa được chọn
        from app.services.booking import held_by_tier  # import muộn: booking import catalog

        held = held_by_tier(db, user_id, ev.id, show.id)
    return Availability(show=show.id, tiers=[TierRemaining(id=t, remaining=remaining[t],
                                                           held=None if held is None else held.get(t, 0)) for t in order],
                        unavailable_seats=unavailable)


def _escape_like(word: str) -> str:
    r"""Ký tự % _ \ người dùng gõ vào là chữ thường, không phải ký tự đại diện của LIKE"""
    return word.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")


def list_events(db: Session, *, q: str | None = None, category: str | None = None, city: str | None = None,
                organizer: bool = False, sort: Literal["start", "reviewed"] = "start", limit: int = 60, upcoming: bool = False) -> list[EventCard]:
    """Danh sách sự kiện công khai. q: tìm không dấu, mọi từ phải xuất hiện trong search_text.
    upcoming: chỉ sự kiện còn suất chưa diễn, xếp và ghi ngày theo suất SẮP DIỄN gần nhất (không phải suất đầu tiên)."""
    stmt = public_events_query()
    now = datetime.now(timezone.utc)
    for word in normalize_vi(q or "").split():
        stmt = stmt.where(Event.search_text.ilike(f"%{_escape_like(word)}%", escape="\\"))
    if category:
        stmt = stmt.where(Event.category_id == category)
    if city:
        stmt = stmt.where(Event.city == city)
    if organizer:
        stmt = stmt.where(Event.organizer_id.is_not(None))
    if sort == "reviewed":
        stmt = stmt.order_by(Event.reviewed_at.desc().nulls_last(), Event.id.desc())
    else:
        first_start = (select(func.min(Show.starts_at)).where(Show.event_id == Event.id, Show.active, *([Show.starts_at > now] if upcoming else []))
                       .correlate(Event).scalar_subquery())
        stmt = stmt.order_by(first_start, Event.id)
    if not upcoming:
        return _cards(db, list(db.scalars(stmt.limit(limit))))
    events = list(db.scalars(stmt.where(select(Show.id).where(Show.event_id == Event.id, Show.active, Show.starts_at > now)
                                        .correlate(Event).exists()).limit(limit)))
    nexts = dict(db.execute(select(Show.event_id, func.min(Show.starts_at)).where(
        Show.event_id.in_([e.id for e in events]), Show.active, Show.starts_at > now).group_by(Show.event_id)).all())
    return [c.model_copy(update={"start": iso_vn(nexts[e.id]), "start_time": hhmm(nexts[e.id])})
            for e, c in zip(events, _cards(db, events), strict=True)]


# ---------------------------------------------------------------- trang chủ
def hot_events(db: Session, limit: int = HOT_LIMIT) -> list[EventCard]:
    """Sự kiện chưa diễn, nóng nhất trước: vé bán (đơn mua từ BTC đã thanh toán) trong 30 ngày + nửa điểm mỗi lượt lưu.
    Bằng điểm thì suất diễn gần nhất đứng trước."""
    now = datetime.now(timezone.utc)
    upcoming = (
        select(Show.event_id, func.min(Show.starts_at).label("next_show"))
        .where(Show.active, Show.starts_at > now)
        .group_by(Show.event_id)
        .subquery()
    )
    sold = (
        select(Order.event_id, func.sum(OrderItem.qty).label("n"))
        .join(OrderItem, OrderItem.order_id == Order.id)
        .where(Order.status == "paid", Order.kind == "primary", Order.created_at >= now - HOT_WINDOW)
        .group_by(Order.event_id)
        .subquery()
    )
    saved = select(SavedEvent.event_id, func.count().label("n")).group_by(SavedEvent.event_id).subquery()
    score = func.coalesce(sold.c.n, 0) + HOT_SAVE_WEIGHT * func.coalesce(saved.c.n, 0)
    events = db.scalars(
        public_events_query()
        .join(upcoming, upcoming.c.event_id == Event.id)
        .outerjoin(sold, sold.c.event_id == Event.id)
        .outerjoin(saved, saved.c.event_id == Event.id)
        .order_by(score.desc(), upcoming.c.next_show, Event.id)
        .limit(limit)
    ).all()
    return _cards(db, list(events))


# Khu còn trong CSDL nhưng giao diện không hiển thị nữa: không trả về cho trang chủ
HIDDEN_SECTIONS = ("posters",)


def home_sections(db: Session) -> dict[str, list[HomeCard]]:
    """7 khu trang chủ (HOME_SECTIONS trừ HIDDEN_SECTIONS), mỗi khu theo thứ tự position; bỏ slot có sự kiện không công khai.
    Riêng "trending" không dùng slot: tự xếp hạng bằng hot_events"""
    public = public_events_query().subquery()
    rows = db.execute(
        select(HomeSlot, Event)
        .join(Event, Event.id == HomeSlot.event_id)
        .where(HomeSlot.event_id.in_(select(public.c.id)), HomeSlot.section.not_in(("trending", *HIDDEN_SECTIONS)))
        .order_by(HomeSlot.section, HomeSlot.position)
    ).all()
    events = {e.id: e for _, e in rows}
    cards = {c.slug: c for c in _cards(db, list(events.values()))}
    out: dict[str, list[HomeCard]] = {name: [] for name in HOME_SECTIONS if name not in HIDDEN_SECTIONS}
    for slot, ev in rows:
        out[slot.section].append(HomeCard(**cards[ev.slug].model_dump(), meta=slot.meta or {}))
    out["trending"] = [HomeCard(**c.model_dump(), meta={"rank": i}) for i, c in enumerate(hot_events(db), 1)]
    return out


# ---------------------------------------------------------------- sơ đồ địa điểm
def get_map(db: Session, map_id: str) -> dict | None:
    """Sơ đồ theo đúng dạng object JS cũ (ZONE_MAPS / getSeatMap) để ZoneMap, SeatMap dùng thẳng"""
    vm = db.get(VenueMap, map_id)
    if vm is None:
        return None
    groups = db.scalars(select(MapGroup).where(MapGroup.map_id == map_id).order_by(MapGroup.sort_order, MapGroup.id))
    out: dict = {"id": vm.id, "kind": vm.kind, "name": vm.name}
    if vm.image_url:
        out["imageUrl"] = vm.image_url  # 0013: sơ đồ ảnh — zones[*].shape là vùng bấm trên ảnh (hoặc type "none")
    if vm.view_box is not None:
        out["viewBox"] = vm.view_box
    out.update(vm.decor or {})
    out["groups"] = {
        g.id: {"label": g.label, "color": g.color, "ink": g.ink, "max": g.max_per_order, "perks": g.perks}
        for g in groups
    }
    vector = (vm.decor or {}).get("format") == "vector"  # 0014: sơ đồ vector (format, decor, rowLabels trong decor)
    if vm.kind in ("zones", "mixed") or vm.image_url or vector:  # sơ đồ ảnh chỗ ngồi cũng có danh sách khu
        zones = db.scalars(select(MapZone).where(MapZone.map_id == map_id).order_by(MapZone.sort_order, MapZone.id))
        out["zones"] = [
            {"id": z.id, "label": z.label, "group": z.group_id, "cap": z.capacity, "text": z.text, "shape": z.shape,
             **({"kind": z.kind} if vector else {})}
            for z in zones
        ]
    if vm.kind in ("seats", "mixed"):
        seats = db.scalars(select(MapSeat).where(MapSeat.map_id == map_id).order_by(MapSeat.sort_order, MapSeat.id))
        out["seats"] = [
            {"id": s.id, "x": s.x, "y": s.y, "row": s.row_label, "num": s.num, "section": s.section,
             "group": s.group_id, "label": s.label, **({"type": s.seat_type} if s.seat_type != "standard" else {})}
            for s in seats
        ]
    return out
