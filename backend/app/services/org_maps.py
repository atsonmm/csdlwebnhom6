"""Ban tổ chức bán theo sơ đồ có sẵn của sàn (Task F1): liệt kê sơ đồ + sinh hạng vé theo đúng quy ước catalog.

Quy ước (giống seed/catalog.json):
- zones: mỗi KHU một hạng vé (id = mã khu, group_id = nhóm của khu, sức chứa = sức chứa khu) + dòng kho tier_stock;
- seats: mỗi NHÓM ghế một hạng vé (id = group_id = mã nhóm, sức chứa = số ghế của nhóm), KHÔNG có tier_stock
  (đã bán = seat_holds — xem stock.tier_stats).
- mixed (0014, sơ đồ vector gộp): khu ĐỨNG → một hạng / khu như "zones"; ghế của các khu NGỒI → một hạng / nhóm
  như "seats" (ticket_tiers.seated = true). Mã nhóm và mã khu không trùng nhau (map_builder cấp chung một tập).
Giá đặt theo nhóm: prices = {mã nhóm: giá}; mọi nhóm có khu / ghế đều phải có giá.
"""
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config.rules import TIER_MAX_PER_ORDER
from app.models.catalog import MapGroup, MapSeat, MapZone, VenueMap
from app.services import map_builder
from app.utils.validators import as_str

MAP_MSG = "Sơ đồ không hợp lệ"
PRICE_MIN, PRICE_MAX = 10_000, 100_000_000


def _group_capacity(db: Session, map_ids: list[str]) -> dict[tuple[str, str], int]:
    # khu NGỒI cũng có capacity (= số ghế) nhưng ghế đã được đếm ở map_seats → chỉ cộng khu ĐỨNG
    zones = db.execute(select(MapZone.map_id, MapZone.group_id, func.sum(MapZone.capacity))
                       .where(MapZone.map_id.in_(map_ids), MapZone.kind == "standing")
                       .group_by(MapZone.map_id, MapZone.group_id)).all()
    seats = db.execute(select(MapSeat.map_id, MapSeat.group_id, func.count())
                       .where(MapSeat.map_id.in_(map_ids)).group_by(MapSeat.map_id, MapSeat.group_id)).all()
    return {(m, g): int(n) for m, g, n in [*zones, *seats]}


def list_maps(db: Session) -> list[dict]:
    """Mọi sơ đồ kèm nhóm (sắp theo sort_order) và sức chứa từng nhóm — 3 truy vấn cho toàn bộ"""
    maps = db.scalars(select(VenueMap).order_by(VenueMap.kind, VenueMap.id)).all()
    ids = [m.id for m in maps]
    cap = _group_capacity(db, ids)
    groups: dict[str, list[MapGroup]] = {}
    for g in db.scalars(select(MapGroup).where(MapGroup.map_id.in_(ids)).order_by(MapGroup.sort_order, MapGroup.id)):
        groups.setdefault(g.map_id, []).append(g)
    out = []
    for m in maps:
        gs = [{"id": g.id, "label": g.label, "color": g.color, "capacity": cap.get((m.id, g.id), 0),
               "maxPerOrder": min(g.max_per_order or TIER_MAX_PER_ORDER, TIER_MAX_PER_ORDER), "perks": g.perks}
              for g in groups.get(m.id, []) if cap.get((m.id, g.id), 0) > 0]
        out.append({"id": m.id, "kind": m.kind, "name": m.name, "capacity": sum(g["capacity"] for g in gs), "groups": gs})
    return out


def _price(raw: Any) -> int | None:
    from app.services.manage import _int  # import muộn: manage dùng module này

    p = _int(raw)
    return p if p is not None and PRICE_MIN <= p <= PRICE_MAX else None


PERKS_MAX = 500


def tiers_for_map(db: Session, layout: str, map_id: Any, prices: Any, organizer_id: int | None = None,
                  current_map_id: str | None = None, perks: Any = None) -> list[dict]:
    """Kiểm tra sơ đồ + giá → danh sách hạng vé (dạng dict như _validated_tiers, thêm group_id / max_per_order).
    Migration 0012: Ban tổ chức chỉ dùng được sơ đồ CỦA MÌNH, hoặc sơ đồ sự kiện đang sửa đã dùng từ trước
    (sự kiện cũ dùng mẫu của sàn); mẫu của sàn / sơ đồ của BTC khác → 400."""
    m = db.get(VenueMap, map_id) if isinstance(map_id, str) and map_id else None
    if m is None or m.kind != layout:
        raise HTTPException(400, MAP_MSG)
    if organizer_id is not None and m.organizer_id != organizer_id and m.id != current_map_id:
        raise HTTPException(400, MAP_MSG)
    prices = prices if isinstance(prices, dict) else {}
    cap = _group_capacity(db, [m.id])
    groups = [g for g in db.scalars(select(MapGroup).where(MapGroup.map_id == m.id)
                                    .order_by(MapGroup.sort_order, MapGroup.id)) if cap.get((m.id, g.id), 0) > 0]
    price_of: dict[str, int] = {}
    for g in groups:
        p = _price(prices.get(g.id))
        if p is None:
            raise HTTPException(400, f"Nhóm “{g.label}”: giá từ 10.000 ₫ đến 100.000.000 ₫")
        price_of[g.id] = p
    # quyền lợi riêng của sự kiện cho từng nhóm (bước Kiểu bán vé); không gửi nhóm đó → quyền lợi nhóm trong sơ đồ
    perks = perks if isinstance(perks, dict) else {}
    perks_of: dict[str, str] = {}
    for g in groups:
        raw = perks.get(g.id)
        text = (as_str(raw) if isinstance(raw, str) else g.perks or "").strip()
        if len(text) > PERKS_MAX:
            raise HTTPException(400, f"Nhóm “{g.label}”: quyền lợi tối đa {PERKS_MAX} ký tự")
        perks_of[g.id] = text
    by_id = {g.id: g for g in groups}

    seat_count = dict(db.execute(select(MapSeat.group_id, func.count()).where(MapSeat.map_id == m.id)
                                 .group_by(MapSeat.group_id)).all())

    def row(tid: str, name: str, group: MapGroup, capacity: int, seated: bool) -> dict:
        return {"id": tid, "name": name, "price": price_of[group.id], "capacity": capacity, "perks": perks_of[group.id],
                "sort_order": 0, "group_id": group.id, "seated": seated,
                "max_per_order": group.max_per_order or TIER_MAX_PER_ORDER, "given_id": None}

    # Theo thứ tự vẽ: khu đứng → hạng của khu; khu ngồi → hạng của NHÓM (lần đầu gặp nhóm đó)
    out: list[dict] = []
    seated_done: set[str] = set()
    zones = db.scalars(select(MapZone).where(MapZone.map_id == m.id).order_by(MapZone.sort_order, MapZone.id)).all()
    for z in zones:
        g = by_id.get(z.group_id)
        if g is None:
            continue
        if z.kind == "standing":
            out.append(row(z.id, z.label, g, z.capacity, False))
        elif g.id not in seated_done and seat_count.get(g.id):
            seated_done.add(g.id)
            out.append(row(g.id, g.label, g, int(seat_count[g.id]), True))
    for g in groups:  # sơ đồ ghế cũ (catalog) không có dòng khu: mỗi nhóm có ghế một hạng
        if g.id not in seated_done and seat_count.get(g.id):
            out.append(row(g.id, g.label, g, int(seat_count[g.id]), True))
    for i, t in enumerate(out, start=1):
        t["sort_order"] = i
    return out


# ======================================================================= Sơ đồ do Ban tổ chức tự tạo (migration 0012)
MAP_NOT_FOUND = "Không tìm thấy sơ đồ"
MAP_LOCKED = "Sơ đồ đang được dùng cho sự kiện, hãy nhân bản để sửa"


def _summaries(db: Session, maps: list[VenueMap], organizer_id: int | None) -> list[dict]:
    """Dòng sơ đồ cho BTC: nhóm + sức chứa (như list_maps) + spec, số sự kiện đang dùng, khoá, của mình"""
    from app.models.catalog import Event  # import muộn: tránh vòng import

    ids = [m.id for m in maps]
    if not ids:
        return []
    cap = _group_capacity(db, ids)
    groups: dict[str, list[MapGroup]] = {}
    for g in db.scalars(select(MapGroup).where(MapGroup.map_id.in_(ids)).order_by(MapGroup.sort_order, MapGroup.id)):
        groups.setdefault(g.map_id, []).append(g)
    used = dict(db.execute(select(Event.map_id, func.count()).where(Event.map_id.in_(ids)).group_by(Event.map_id)).all())
    out = []
    for m in maps:
        gs = [{"id": g.id, "label": g.label, "color": g.color, "capacity": cap.get((m.id, g.id), 0),
               "maxPerOrder": min(g.max_per_order or TIER_MAX_PER_ORDER, TIER_MAX_PER_ORDER), "perks": g.perks}
              for g in groups.get(m.id, []) if cap.get((m.id, g.id), 0) > 0]
        n = int(used.get(m.id, 0))
        out.append({"id": m.id, "kind": m.kind, "name": m.name, "capacity": sum(g["capacity"] for g in gs), "groups": gs,
                    "spec": m.spec, "imageUrl": m.image_url, "events": n, "locked": n > 0,
                    "mine": organizer_id is not None and m.organizer_id == organizer_id})
    return out


def list_for(db: Session, organizer_id: int) -> dict:
    """maps: sơ đồ của BTC + sơ đồ catalog mà sự kiện cũ của BTC đang dùng (để sửa sự kiện cũ).
    0014: không còn "sơ đồ mẫu" — Ban tổ chức tự dựng sơ đồ."""
    from app.models.catalog import Event

    used_templates = select(Event.map_id).where(Event.organizer_id == organizer_id, Event.map_id.is_not(None))
    mine = db.scalars(select(VenueMap).where((VenueMap.organizer_id == organizer_id) | VenueMap.id.in_(used_templates))
                      .order_by(VenueMap.created_at.desc(), VenueMap.id)).all()
    return {"maps": _summaries(db, list(mine), organizer_id)}


def _own(db: Session, organizer_id: int, map_id: str) -> VenueMap:
    m = db.get(VenueMap, map_id) if isinstance(map_id, str) and len(map_id) <= 60 else None
    if m is None or m.organizer_id != organizer_id:
        raise HTTPException(404, MAP_NOT_FOUND)
    return m


def _check_unlocked(db: Session, m: VenueMap) -> None:
    from app.models.catalog import Event

    if db.scalar(select(func.count()).select_from(Event).where(Event.map_id == m.id)):
        raise HTTPException(409, MAP_LOCKED)


def _new_id(db: Session, organizer_id: int) -> str:
    n = int(db.scalar(select(func.count()).select_from(VenueMap).where(VenueMap.organizer_id == organizer_id)) or 0) + 1
    while db.get(VenueMap, f"btc{organizer_id}-{n}") is not None:
        n += 1
    return f"btc{organizer_id}-{n}"


def _write_children(db: Session, map_id: str, built: dict) -> None:
    db.execute(delete(MapGroup).where(MapGroup.map_id == map_id))  # CASCADE: khu / ghế của nhóm cũ
    db.flush()
    db.add_all([MapGroup(map_id=map_id, **g) for g in built["groups"]])
    db.flush()
    db.add_all([MapZone(map_id=map_id, **z) for z in built["zones"]])  # khu (chỗ ngồi: số hàng × ghế trong shape)
    db.flush()
    if built["seats"]:  # sơ đồ chỗ ngồi: ghế của từng khu (section = mã khu)
        db.add_all([MapSeat(map_id=map_id, **s) for s in built["seats"]])
        db.flush()


def save(db: Session, organizer_id: int, raw: Any, map_id: str | None = None) -> dict:
    """Tạo (map_id None) hoặc thay toàn bộ sơ đồ của BTC từ spec; đang được sự kiện dùng → 409"""
    spec = map_builder.validate_spec(raw)
    built = map_builder.build(spec)
    if map_id is None:
        m = VenueMap(id=_new_id(db, organizer_id), organizer_id=organizer_id, kind=built["kind"], name=spec["name"])
        db.add(m)
    else:
        m = _own(db, organizer_id, map_id)
        _check_unlocked(db, m)
        m.kind, m.name = built["kind"], spec["name"]
    m.view_box, m.decor, m.spec, m.image_url = built["view_box"], built["decor"], spec, built["image_url"]
    db.flush()
    _write_children(db, m.id, built)
    return _summaries(db, [m], organizer_id)[0]


def remove(db: Session, organizer_id: int, map_id: str) -> dict:
    m = _own(db, organizer_id, map_id)
    _check_unlocked(db, m)
    db.delete(m)
    db.flush()
    return {"deleted": True}


def clone_map(db: Session, src_id: str, organizer_id: int, name: str | None = None) -> str:
    """Sao chép nguyên hình vẽ của một sơ đồ (kể cả mẫu) thành sơ đồ của BTC — giữ mã nhóm / khu / ghế"""
    src = db.get(VenueMap, src_id)
    new_id = _new_id(db, organizer_id)
    db.add(VenueMap(id=new_id, organizer_id=organizer_id, kind=src.kind, name=name or f"{src.name} (bản sao)",
                    view_box=src.view_box, decor=src.decor, spec=src.spec, image_url=src.image_url))
    db.flush()
    cols = lambda row, skip=("map_id",): {c.key: getattr(row, c.key) for c in row.__table__.columns if c.key not in skip}  # noqa: E731
    db.add_all([MapGroup(map_id=new_id, **cols(g)) for g in db.scalars(select(MapGroup).where(MapGroup.map_id == src_id))])
    db.flush()
    db.add_all([MapZone(map_id=new_id, **cols(z)) for z in db.scalars(select(MapZone).where(MapZone.map_id == src_id))])
    db.add_all([MapSeat(map_id=new_id, **cols(s)) for s in db.scalars(select(MapSeat).where(MapSeat.map_id == src_id))])
    db.flush()
    return new_id


def duplicate(db: Session, organizer_id: int, map_id: str) -> dict:
    """"Nhân bản để sửa": bản sao của sơ đồ CỦA MÌNH (đang khoá hay không); sơ đồ vector mở lại được trong trình dựng"""
    src = _own(db, organizer_id, map_id)
    if (src.spec or {}).get("version") == 3:  # sơ đồ vector: dựng lại từ spec (mã khu / ghế giữ nguyên)
        return save(db, organizer_id, {**src.spec, "name": f"{src.spec['name']} (bản sao)"[:60]})
    new_id = clone_map(db, src.id, organizer_id)
    return _summaries(db, [db.get(VenueMap, new_id)], organizer_id)[0]
