"""Trình dựng sơ đồ VECTOR của Ban tổ chức (mức 3): khu vẽ tự do + khối ghế cong/thẳng + sửa từng ghế.

Spec (lưu nguyên ở venue_maps.spec để mở lại sửa):
    {version: 3, name, imageUrl (ảnh nền tham khảo, không bắt buộc), height (khung rộng 1000 × cao height),
     groups: [{label, color, maxPerOrder, perks, minAge (độ tuổi tối thiểu, tuỳ chọn), policy (chính sách)}],
     decor:  [{kind: "stage"|"block", label, points: [[x, y], …]} | {kind: "label", label, x, y, size}],
     zones:  [{label, group (chỉ số hạng giá), kind: "standing", points, capacity}
              | {label, group, kind: "seated", points (tuỳ chọn), seating: {…xem venue_geometry…}}]}

Một sơ đồ có thể vừa có khu ĐỨNG vừa có khu NGỒI → venue_maps.kind:
    chỉ khu đứng = "zones", chỉ khu ngồi = "seats", có cả hai = "mixed".
Hàm thuần — org_maps.py lưu kết quả vào venue_maps / map_groups / map_zones / map_seats.
"""
import math
import re
from typing import Any

from fastapi import HTTPException

from app.config.rules import TIER_MAX_PER_ORDER
from app.services import venue_geometry as geo
from app.utils.textnorm import has_words, one_line, slugify
from app.utils.validators import as_str

PALETTE = ["#f2b705", "#e4572e", "#3b7dd8", "#2a9d8f", "#d27fca", "#7cc4f2", "#f07a7a", "#8ab17d"]
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
ROW_KEY = re.compile(r"^[A-Z]{1,2}[0-9]{1,4}$")
WIDTH = 1000
MAX_GROUPS, MAX_ZONES, MAX_SEATS, MAX_DECOR, MAX_POINTS = 16, 150, 8000, 40, 80
SEAT_ZONE_ID = 16  # mã khu ngồi ≤ 16 ký tự → mã ghế "<khu>-AB1157" ≤ 23 (map_seats.id 30, section 20)
DECOR_KINDS = ("stage", "block", "label")


def _bad(msg: str) -> HTTPException:
    return HTTPException(400, msg)


def _int(raw: Any) -> int | None:
    if isinstance(raw, bool):
        return None
    if isinstance(raw, int):
        return raw
    if isinstance(raw, float) and raw.is_integer():
        return int(raw)
    if isinstance(raw, str) and re.fullmatch(r"-?[0-9]{1,9}", raw.strip()):
        return int(raw)
    return None


def _float(raw: Any) -> float | None:
    if isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)) and math.isfinite(raw):
        return float(raw)
    if isinstance(raw, str):
        try:
            v = float(raw.strip())
        except ValueError:
            return None
        return v if math.isfinite(v) else None
    return None


def _in(raw: Any, lo: float, hi: float, msg: str, *, integer: bool = False) -> float:
    v = _int(raw) if integer else _float(raw)
    if v is None or not lo <= v <= hi:
        raise _bad(msg)
    return v if integer else round(v, 1)


def _ink(color: str) -> bool:
    """Màu sáng → chữ tối (độ sáng cảm nhận > 0,6)"""
    r, g, b = (int(color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return 0.299 * r + 0.587 * g + 0.114 * b > 0.6


def _unique_id(base: str, used: set[str], fallback: str, limit: int = 50) -> str:
    base = (slugify(base) or fallback)[:limit].rstrip("-")
    out, n = base, 2
    while out in used:
        suffix = f"-{n}"
        out, n = f"{base[:limit - len(suffix)].rstrip('-')}{suffix}", n + 1
    used.add(out)
    return out


def _points(raw: Any, height: int, what: str, required: bool = True) -> list[list[float]] | None:
    if raw in (None, []) and not required:
        return None
    if not isinstance(raw, list) or not 3 <= len(raw) <= MAX_POINTS:
        raise _bad(f"{what}: cần vẽ hình có từ 3 đến {MAX_POINTS} đỉnh")
    out = []
    for p in raw:
        if not isinstance(p, (list, tuple)) or len(p) != 2:
            raise _bad(f"{what}: đỉnh không hợp lệ")
        x, y = _float(p[0]), _float(p[1])
        if x is None or y is None or not -50 <= x <= WIDTH + 50 or not -50 <= y <= height + 50:
            raise _bad(f"{what}: hình nằm ngoài khung sơ đồ")
        out.append([round(x, 1), round(y, 1)])
    return out


def _seating(raw: Any, height: int, label: str) -> dict:
    s = raw if isinstance(raw, dict) else {}
    w = f"Khu “{label}”"
    out = {
        "x": _in(s.get("x"), -50, WIDTH + 50, f"{w}: vị trí khối ghế không hợp lệ"),
        "y": _in(s.get("y"), -50, height + 50, f"{w}: vị trí khối ghế không hợp lệ"),
        "rotation": _in(s.get("rotation", 0), -360, 360, f"{w}: góc xoay từ -360 đến 360 độ"),
        "spacing": _in(s.get("spacing", 14), 4, 80, f"{w}: khoảng cách ghế từ 4 đến 80"),
        "rowGap": _in(s.get("rowGap", 14), 4, 80, f"{w}: khoảng cách hàng từ 4 đến 80"),
        "curve": _in(s.get("curve", 0), 0, 5000, f"{w}: độ cong từ 0 đến 5000"),
        "numberStart": _in(s.get("numberStart", 1), 0, 999, f"{w}: số ghế đầu từ 0 đến 999", integer=True),
        "numberStep": _in(s.get("numberStep", 1), 1, 2, f"{w}: bước đánh số là 1 hoặc 2", integer=True),
        "reverse": bool(s.get("reverse")),
    }
    if out["curve"] and out["curve"] < 20:
        raise _bad(f"{w}: độ cong 0 (hàng thẳng) hoặc từ 20 trở lên")
    start = as_str(s.get("rowStart") or "A").strip().upper()
    if len(start) != 1 or start not in geo.LETTERS:
        raise _bad(f"{w}: hàng đầu là một chữ cái A–Z")
    out["rowStart"] = start
    counts = s.get("rowCounts")
    if isinstance(counts, list) and counts:
        if len(counts) > 60:
            raise _bad(f"{w}: tối đa 60 hàng")
        cs = [_int(c) for c in counts]
        if any(c is None or not 1 <= c <= 80 for c in cs):
            raise _bad(f"{w}: mỗi hàng từ 1 đến 80 ghế")
        out.update(rows=len(cs), seatsPerRow=max(cs), rowCounts=cs)
    else:
        out["rows"] = _in(s.get("rows"), 1, 60, f"{w}: số hàng từ 1 đến 60", integer=True)
        out["seatsPerRow"] = _in(s.get("seatsPerRow"), 1, 80, f"{w}: số ghế mỗi hàng từ 1 đến 80", integer=True)
        out["rowCounts"] = None
    if geo.LETTERS.index(start) + out["rows"] > 26 * 27:
        raise _bad(f"{w}: quá nhiều hàng")
    for key in ("removed", "accessible"):
        vals = s.get(key) if isinstance(s.get(key), list) else []
        keys = sorted({as_str(v).strip().upper() for v in vals if ROW_KEY.match(as_str(v).strip().upper())})
        out[key] = keys[:5000]
    return out


def _decor(raw: Any, height: int) -> list[dict]:
    items = raw if isinstance(raw, list) else []
    if len(items) > MAX_DECOR:
        raise _bad(f"Tối đa {MAX_DECOR} vật trang trí (sân khấu, nhãn…)")
    out = []
    for i, d in enumerate(items):
        d = d if isinstance(d, dict) else {}
        kind = as_str(d.get("kind"))
        if kind not in DECOR_KINDS:
            raise _bad(f"Vật trang trí {i + 1}: loại không hợp lệ")
        label = as_str(d.get("label")).strip()[:40]
        if kind == "label":
            if not label:
                raise _bad(f"Nhãn {i + 1}: nhập nội dung")
            out.append({"kind": kind, "label": label,
                        "x": _in(d.get("x"), 0, WIDTH, f"Nhãn “{label}”: vị trí không hợp lệ"),
                        "y": _in(d.get("y"), 0, height, f"Nhãn “{label}”: vị trí không hợp lệ"),
                        "size": _in(d.get("size", 16), 8, 60, f"Nhãn “{label}”: cỡ chữ từ 8 đến 60")})
        else:
            out.append({"kind": kind, "label": label,
                        "points": _points(d.get("points"), height, label or ("Sân khấu" if kind == "stage" else "Vật trang trí"))})
    return out


def validate_spec(raw: Any) -> dict:
    """Form của trình dựng → spec chuẩn hoá"""
    from app.services.uploads import URL_RE  # import muộn: uploads đọc settings

    if not isinstance(raw, dict):
        raise _bad("Sơ đồ không hợp lệ")
    name = one_line(as_str(raw.get("name")))
    if not 2 <= len(name) <= 60 or not has_words(name):
        raise _bad("Vui lòng nhập tên sơ đồ (2–60 ký tự)")
    image = raw.get("imageUrl") or None
    if image is not None and (not isinstance(image, str) or not URL_RE.match(image)):
        raise _bad("Ảnh nền sơ đồ không hợp lệ")
    height = _in(raw.get("height", 700), 300, 1600, "Chiều cao khung sơ đồ từ 300 đến 1600", integer=True)
    # ảnh nền: luôn dùng để BTC vẽ theo; showImage = cho người mua thấy (mờ dưới sơ đồ) với độ rõ imageOpacity
    show_image = bool(raw.get("showImage")) and image is not None
    opacity = _in(raw.get("imageOpacity", 0.35), 0.05, 1, "Độ rõ ảnh nền từ 5% đến 100%")

    groups_raw = raw.get("groups") if isinstance(raw.get("groups"), list) else []
    if not 1 <= len(groups_raw) <= MAX_GROUPS:
        raise _bad(f"Cần từ 1 đến {MAX_GROUPS} hạng giá")
    groups, seen = [], set()
    for i, g in enumerate(groups_raw):
        g = g if isinstance(g, dict) else {}
        label = one_line(as_str(g.get("label")))
        if not 1 <= len(label) <= 30 or not has_words(label, 1):
            raise _bad(f"Hạng giá {i + 1}: nhập tên (1–30 ký tự)")
        if label.casefold() in seen:
            raise _bad(f"Tên hạng giá bị trùng: {label}")
        seen.add(label.casefold())
        color = as_str(g.get("color")).strip() or PALETTE[i % len(PALETTE)]
        if not HEX.match(color):
            raise _bad(f"Hạng giá “{label}”: màu không hợp lệ")
        mpo = g.get("maxPerOrder")
        mpo = TIER_MAX_PER_ORDER if mpo in (None, "") else _int(mpo)
        if mpo is None or not 1 <= mpo <= TIER_MAX_PER_ORDER:
            raise _bad(f"Hạng giá “{label}”: tối đa mỗi đơn từ 1 đến {TIER_MAX_PER_ORDER}")
        age = g.get("minAge")
        age = None if age in (None, "") else _int(age)
        if g.get("minAge") not in (None, "") and (age is None or not 0 <= age <= 99):
            raise _bad(f"Hạng giá “{label}”: độ tuổi tối thiểu từ 0 đến 99")
        perks, policy = as_str(g.get("perks")).strip(), as_str(g.get("policy")).strip()
        if len(perks) > 500 or len(policy) > 1000:
            raise _bad(f"Hạng giá “{label}”: quyền lợi tối đa 500 ký tự, chính sách tối đa 1.000 ký tự")
        groups.append({"label": label, "color": color.lower(), "maxPerOrder": mpo, "perks": perks, "minAge": age or None,
                       "policy": policy})

    zones_raw = raw.get("zones") if isinstance(raw.get("zones"), list) else []
    if not 1 <= len(zones_raw) <= MAX_ZONES:
        raise _bad(f"Cần từ 1 đến {MAX_ZONES} khu")
    zones, names, total = [], set(), 0
    for i, z in enumerate(zones_raw):
        z = z if isinstance(z, dict) else {}
        label = one_line(as_str(z.get("label")))
        if not 1 <= len(label) <= 30 or not has_words(label, 1):
            raise _bad(f"Khu {i + 1}: nhập tên (1–30 ký tự)")
        if label.casefold() in names:
            raise _bad(f"Tên khu bị trùng: {label}")
        names.add(label.casefold())
        gi = _int(z.get("group"))
        if gi is None or not 0 <= gi < len(groups):
            raise _bad(f"Khu “{label}”: hạng giá không hợp lệ")
        kind = as_str(z.get("kind") or "standing")
        if kind == "standing":
            cap = _int(z.get("capacity"))
            if cap is None or not 1 <= cap <= 50_000:
                raise _bad(f"Khu “{label}”: sức chứa từ 1 đến 50.000")
            zones.append({"label": label, "group": gi, "kind": kind, "capacity": cap,
                          "points": _points(z.get("points"), height, f"Khu “{label}”")})
        elif kind == "seated":
            seating = _seating(z.get("seating"), height, label)
            n = len(geo.seats(seating))
            if n == 0:
                raise _bad(f"Khu “{label}”: chưa có ghế nào")
            total += n
            zones.append({"label": label, "group": gi, "kind": kind, "seating": seating,
                          "points": _points(z.get("points"), height, f"Khu “{label}”", required=False)})
        else:
            raise _bad(f"Khu “{label}”: loại khu không hợp lệ")
    if total > MAX_SEATS:
        raise _bad(f"Sơ đồ tối đa {MAX_SEATS:,} ghế (đang có {total:,})".replace(",", "."))
    used = {z["group"] for z in zones}
    for gi, g in enumerate(groups):
        if gi not in used:
            raise _bad(f"Hạng giá “{g['label']}” chưa có khu nào")
    return {"version": 3, "name": name, "imageUrl": image, "showImage": show_image, "imageOpacity": opacity,
            "height": height, "groups": groups,
            "decor": _decor(raw.get("decor"), height), "zones": zones}


def map_kind(zones: list[dict]) -> str:
    kinds = {z["kind"] for z in zones}
    return "mixed" if len(kinds) > 1 else ("seats" if kinds == {"seated"} else "zones")


def build(spec: dict) -> dict:
    """spec đã qua validate_spec → dữ liệu lưu vào venue_maps / map_groups / map_zones / map_seats"""
    used: set[str] = set()  # mã nhóm và mã khu dùng CHUNG một tập: hạng vé lấy id từ cả hai, không được trùng
    groups = [{"id": _unique_id(g["label"], used, f"hang-{i + 1}"), "label": g["label"], "color": g["color"],
               "ink": _ink(g["color"]), "max_per_order": g["maxPerOrder"], "perks": g["perks"], "sort_order": i,
               "min_age": g.get("minAge"), "policy": g.get("policy", "")}
              for i, g in enumerate(spec["groups"])]
    zones, seats, row_labels = [], [], []
    for i, z in enumerate(spec["zones"]):
        seated = z["kind"] == "seated"
        zid = _unique_id(z["label"], used, f"khu-{i + 1}", SEAT_ZONE_ID if seated else 50)
        gid = groups[z["group"]]["id"]
        if seated:
            s = z["seating"]
            pts = z["points"] or geo.outline(s)
            zone_seats = geo.seats(s)
            for q in zone_seats:
                seats.append({"id": f"{zid}-{q['key']}", "section": zid, "row_label": q["row"], "num": q["num"],
                              "group_id": gid, "x": q["x"], "y": q["y"],
                              "seat_type": "accessible" if q["accessible"] else "standard",
                              "label": f"{z['label']} · Hàng {q['row']} · Ghế {q['num']}" + (" · Xe lăn" if q["accessible"] else ""),
                              "sort_order": len(seats)})
            row_labels += [{**r, "zone": zid} for r in geo.row_labels(s)]
            cap, shape = len(zone_seats), {"type": "poly", "points": geo.points_attr(pts), "seatR": geo.seat_radius(s)}
        else:
            pts = z["points"]
            cap, shape = z["capacity"], {"type": "poly", "points": geo.points_attr(pts)}
        cx, cy = geo.centroid(pts)
        shape.update(lx=cx, ly=cy)
        zones.append({"id": zid, "label": z["label"], "group_id": gid, "capacity": cap, "kind": z["kind"],
                      "text": [z["label"]], "shape": shape, "sort_order": i})
    decor = []
    for d in spec["decor"]:
        if d["kind"] == "label":
            decor.append({"kind": "label", "text": [d["label"]], "lx": d["x"], "ly": d["y"], "fs": d["size"]})
        else:
            cx, cy = geo.centroid(d["points"])
            decor.append({"kind": d["kind"], "shape": {"type": "poly", "points": geo.points_attr(d["points"])},
                          "text": [d["label"]] if d["label"] else [], "lx": cx, "ly": cy})
    return {"kind": map_kind(spec["zones"]), "name": spec["name"], "image_url": spec["imageUrl"],
            "view_box": f"0 0 {WIDTH} {spec['height']}",
            "decor": {"format": "vector", "decor": decor, "rowLabels": row_labels,
                      **({"background": {"url": spec["imageUrl"], "opacity": spec["imageOpacity"]}} if spec.get("showImage") else {})},
            "groups": groups, "zones": zones, "seats": seats, "capacity": sum(z["capacity"] for z in zones)}
