"""Hình học của sơ đồ vector (mức 3): sinh vị trí ghế của một KHỐI GHẾ và đường viền khu.

Một khối ghế (zone kind "seated") mô tả bằng tham số, máy chủ tự tính toạ độ từng ghế:
- x, y: vị trí ghế giữa hàng đầu (hàng gần sân khấu nhất), rotation: góc xoay (độ, chiều kim đồng hồ);
- rows × seatsPerRow, hoặc rowCounts = số ghế từng hàng (khối hình thang);
- spacing: khoảng cách 2 ghế trong hàng, rowGap: khoảng cách 2 hàng;
- curve: bán kính cong của hàng đầu (0 = hàng thẳng). Các hàng sau đồng tâm, cong ôm về phía sân khấu;
- rowStart: chữ cái hàng đầu; numberStart / numberStep (1 hoặc 2 — đánh số lẻ/chẵn); reverse: đánh số phải → trái;
- removed: ghế bỏ đi (lối đi, cột) và accessible: ghế cho xe lăn — theo khoá "<hàng><số>" (vd "C12").

Trong hệ toạ độ riêng của khối: trục y hướng ra xa sân khấu (hàng sau có y lớn hơn).
Bản JavaScript frontend/src/utils/venueGeometry.js làm đúng phép tính này để xem trước khi kéo thả;
máy chủ luôn tính lại khi lưu nên dữ liệu trong CSDL không phụ thuộc trình duyệt.
"""
import math

LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
EDGE_PAD = 0.5  # đường viền cách tâm ghế ngoài cùng nửa khoảng ghế / nửa khoảng hàng (2 khối sát nhau không chồng viền)
ARC_STEPS = 10  # số điểm lấy mẫu mỗi cạnh cong


def row_label(start: str, r: int) -> str:
    """Nhãn hàng thứ r tính từ chữ start: A, B, …, Z, AA, AB, …"""
    n = LETTERS.index(start) + r
    out = ""
    n += 1
    while n:
        n, rem = divmod(n - 1, 26)
        out = LETTERS[rem] + out
    return out


def row_counts(s: dict) -> list[int]:
    counts = s.get("rowCounts")
    if counts:
        return list(counts)
    return [s["seatsPerRow"]] * s["rows"]


def _local(s: dict, r: int, t: float, dr: float = 0.0) -> tuple[float, float]:
    """Toạ độ riêng của khối: hàng r, vị trí t (0 = giữa hàng, đơn vị = 1 ghế), lệch dr ra xa sân khấu"""
    sp, gap, curve = s["spacing"], s["rowGap"], s["curve"]
    if not curve:
        return t * sp, r * gap + dr
    base = curve + r * gap
    th = t * sp / base
    rho = base + dr
    return rho * math.sin(th), rho * math.cos(th) - curve


def _world(s: dict, p: tuple[float, float]) -> tuple[float, float]:
    a = math.radians(s["rotation"])
    lx, ly = p
    return (round(s["x"] + lx * math.cos(a) - ly * math.sin(a), 1),
            round(s["y"] + lx * math.sin(a) + ly * math.cos(a), 1))


def seats(s: dict) -> list[dict]:
    """Ghế của khối theo thứ tự hàng → số: {row, num, key, x, y, accessible}; ghế trong removed bị bỏ qua
    (vị trí vẫn để trống → thành lối đi)"""
    removed, accessible = set(s.get("removed") or []), set(s.get("accessible") or [])
    out = []
    for r, n in enumerate(row_counts(s)):
        row = row_label(s["rowStart"], r)
        for i in range(n):
            idx = n - 1 - i if s.get("reverse") else i
            num = s["numberStart"] + idx * s["numberStep"]
            key = f"{row}{num}"
            if key in removed:
                continue
            x, y = _world(s, _local(s, r, i - (n - 1) / 2))
            out.append((r, num, {"row": row, "num": num, "key": key, "x": x, "y": y, "accessible": key in accessible}))
    out.sort(key=lambda q: (q[0], q[1]))
    return [q[2] for q in out]


def row_labels(s: dict) -> list[dict]:
    """Nhãn hàng đặt bên trái ghế đầu mỗi hàng (theo hướng nhìn lên sân khấu)"""
    out = []
    for r, n in enumerate(row_counts(s)):
        x, y = _world(s, _local(s, r, -(n - 1) / 2 - 1.4))
        out.append({"x": x, "y": y, "text": row_label(s["rowStart"], r)})
    return out


def _edge(s: dict, r: int, n: int, dr: float, forward: bool) -> list[tuple[float, float]]:
    half = (n - 1) / 2 + EDGE_PAD
    steps = ARC_STEPS if s["curve"] else 1
    ts = [-half + 2 * half * k / steps for k in range(steps + 1)]
    if not forward:
        ts.reverse()
    return [_local(s, r, t, dr) for t in ts]


def outline(s: dict) -> list[tuple[float, float]]:
    """Đường viền khu bao quanh mọi vị trí ghế (kể cả ghế đã bỏ): cạnh trước, cạnh phải, cạnh sau, cạnh trái"""
    counts = row_counts(s)
    last = len(counts) - 1
    pad_r = s["rowGap"] * EDGE_PAD
    pts = _edge(s, 0, counts[0], -pad_r, True)
    pts += [_local(s, r, (n - 1) / 2 + EDGE_PAD) for r, n in enumerate(counts)][1:-1] if last > 1 else []
    pts += _edge(s, last, counts[last], pad_r, False)
    pts += [_local(s, r, -(n - 1) / 2 - EDGE_PAD) for r, n in enumerate(counts)][1:-1][::-1] if last > 1 else []
    return [_world(s, p) for p in pts]


def seat_radius(s: dict) -> float:
    return round(min(s["spacing"], s["rowGap"]) * 0.4, 1)


def points_attr(points: list) -> str:
    """[[x, y], …] → "x,y x,y …" (thuộc tính points của <polygon>)"""
    return " ".join(f"{_num(x)},{_num(y)}" for x, y in points)


def _num(v: float) -> str:
    v = round(float(v), 1)
    return str(int(v)) if v.is_integer() else str(v)


def centroid(points: list) -> tuple[float, float]:
    """Tâm vùng của đa giác (dùng đặt nhãn); đa giác suy biến → trung bình các đỉnh"""
    a = cx = cy = 0.0
    n = len(points)
    for i in range(n):
        x0, y0 = points[i]
        x1, y1 = points[(i + 1) % n]
        cr = x0 * y1 - x1 * y0
        a += cr
        cx += (x0 + x1) * cr
        cy += (y0 + y1) * cr
    if abs(a) < 1e-6:
        return (round(sum(p[0] for p in points) / n, 1), round(sum(p[1] for p in points) / n, 1))
    return (round(cx / (3 * a), 1), round(cy / (3 * a), 1))
