"""Năm sơ đồ sân vận động 30.000–50.000 chỗ cho bộ sự kiện mẫu (app.seed_ha_an_huy).

Mỗi hàm trả về một spec version 3 như trình dựng sơ đồ của Ban tổ chức gửi lên, nên đi qua đúng
map_builder.validate_spec / build. Khán đài bán theo KHU (chọn số lượng); riêng sơ đồ "giao hưởng" có khu VIP chọn
từng ghế. Không vẽ từng ghế cho cả sân: 40.000 ghế sẽ làm trang chọn vé quá nặng, nhất là trên điện thoại."""
import math

W = 1000


def _ring(cx: float, cy: float, rx: tuple[float, float], ry: tuple[float, float], a0: float, a1: float, gap: float = 0.8) -> list:
    """Mảnh vành khuyên từ góc a0 tới a1 (độ; 0 = bên phải, 90 = phía dưới), chừa khe hai bên làm lối đi"""
    a0, a1 = a0 + gap, a1 - gap
    n = max(2, round(abs(a1 - a0) / 5))
    at = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    return ([[round(cx + rx[1] * math.cos(a), 1), round(cy + ry[1] * math.sin(a), 1)] for a in at]
            + [[round(cx + rx[0] * math.cos(a), 1), round(cy + ry[0] * math.sin(a), 1)] for a in reversed(at)])


def _rect(x: float, y: float, w: float, h: float) -> list:
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]


def _ellipse(cx: float, cy: float, rx: float, ry: float, n: int = 36) -> list:
    return [[round(cx + rx * math.cos(2 * math.pi * i / n), 1), round(cy + ry * math.sin(2 * math.pi * i / n), 1)] for i in range(n)]


def _zone(label: str, group: int, capacity: int, points: list) -> dict:
    return {"label": label, "group": group, "kind": "standing", "capacity": capacity, "points": points}


def _bowl(prefix: int, group, capacity, cx, cy, rx, ry, a0: float, a1: float, n: int) -> list[dict]:
    """n khu liền nhau trên một tầng khán đài, đánh số prefix+1…; group / capacity là số, hoặc hàm theo thứ tự khu"""
    step = (a1 - a0) / n
    pick = lambda v, i: v(i) if callable(v) else v  # noqa: E731
    return [_zone(str(prefix + i + 1), pick(group, i), pick(capacity, i), _ring(cx, cy, rx, ry, a0 + step * i, a0 + step * (i + 1)))
            for i in range(n)]


def _group(label: str, color: str, perks: str, most: int = 6, age: int | None = None, policy: str = "") -> dict:
    return {"label": label, "color": color, "perks": perks, "maxPerOrder": most, "minAge": age, "policy": policy}


NO_SWAP = "Vé không đổi khu sau khi thanh toán. Trẻ em dưới 16 tuổi cần đi cùng người lớn có vé cùng khu."


def giao_huong() -> dict:
    """Sân khấu ở đầu sân, dàn nhạc phía trước; mặt sân kê ghế, bốn khu VIP chọn từng ghế, hai tầng khán đài chữ U"""
    groups = [_group("Hàng ghế đầu", "#f2b705", "Tự chọn đúng số ghế, gần dàn nhạc nhất. Lối vào riêng, quà lưu niệm in tên đêm diễn.", 4, 12, NO_SWAP),
              _group("Mặt sân", "#e4572e", "Ghế ngồi trên mặt sân, nhìn thẳng sân khấu, lối vào Cổng A.", 6, 12, NO_SWAP),
              _group("Khán đài Vàng", "#d27fca", "Khán đài tầng 1 đối diện sân khấu, có mái che.", 6, None, NO_SWAP),
              _group("Khán đài Bạc", "#3b7dd8", "Khán đài tầng 1 hai bên cánh, có mái che.", 6, None, NO_SWAP),
              _group("Khán đài Đồng", "#2a9d8f", "Khán đài tầng 2, nhìn bao quát toàn sân.", 8, None, NO_SWAP)]
    seats = []
    for k, (label, x) in enumerate((("VIP A", 367), ("VIP B", 456), ("VIP C", 544), ("VIP D", 633))):
        seats.append({"label": label, "group": 0, "kind": "seated", "points": None,
                      "seating": {"x": x, "y": 214, "rows": 10, "seatsPerRow": 16, "spacing": 5, "rowGap": 6, "curve": 0, "rowStart": "A"}})
    floor = [_zone(f"Sân {'ABCDEF'[r * 3 + c]}", 1, 1100, _rect(326 + c * 117, 286 + r * 90, 112, 84)) for r in range(2) for c in range(3)]
    low = _bowl(100, lambda i: 2 if 4 <= i <= 7 else 3, 850, 500, 270, (232, 330), (270, 365), -18, 198, 12)
    up = _bowl(200, 4, lambda i: 1050 if 3 <= i <= 10 else 900, 500, 270, (342, 455), (377, 480), -18, 198, 14)
    return {"name": "Sân vận động Ánh Dương", "height": 780, "groups": groups, "zones": seats + floor + low + up,
            "decor": [{"kind": "stage", "label": "SÂN KHẤU", "points": [[330, 60], [670, 60], [700, 140], [300, 140]]},
                      {"kind": "block", "label": "DÀN NHẠC", "points": [[345, 150], [655, 150], [625, 194], [375, 194]]},
                      {"kind": "block", "label": "BÀN ÂM THANH", "points": _rect(440, 500, 120, 26)},
                      {"kind": "label", "label": "Cổng A", "x": 60, "y": 90, "size": 16},
                      {"kind": "label", "label": "Cổng B", "x": 940, "y": 90, "size": 16}]}


def san_khau_tron() -> dict:
    """Sân khấu tròn giữa sân, bốn lối cánh; khán giả ngồi kín 360 độ, hai tầng"""
    groups = [_group("Cánh Lửa", "#e4572e", "Ghế sát sân khấu tròn, tặng vòng tay phát sáng, vào cửa sớm 60 phút.", 4, 14, NO_SWAP),
              _group("Cánh Gió", "#f2b705", "Ghế trên mặt sân, tặng vòng tay phát sáng.", 6, 12, NO_SWAP),
              _group("Tầng 1 Đông Tây", "#d27fca", "Khán đài tầng 1 cạnh dài của sân, gần sân khấu.", 6, None, NO_SWAP),
              _group("Tầng 1 Nam Bắc", "#3b7dd8", "Khán đài tầng 1 hai đầu sân.", 6, None, NO_SWAP),
              _group("Tầng 2", "#2a9d8f", "Khán đài tầng 2, thấy trọn hiệu ứng ánh sáng toàn sân.", 8, None, NO_SWAP)]
    # Tên khu trong sân để ngắn (L1, G1…): trên điện thoại mỗi khu chỉ rộng chừng 40 px
    fire = [_zone(f"L{k + 1}", 0, 500, _ring(500, 390, (72, 138), (72, 122), 12 + 90 * k, 78 + 90 * k)) for k in range(4)]
    wind = [_zone(f"G{2 * k + s}", 1, 950, _ring(500, 390, (146, 226), (130, 194), 90 * k + (8 if s == 1 else 45), 90 * k + (45 if s == 1 else 82)))
            for k in range(4) for s in (1, 2)]
    side = lambda i: 3 if i in (0, 7, 8, 15) else 2  # noqa: E731
    low = _bowl(100, side, 850, 500, 390, (246, 345), (214, 276), 0, 360, 16)
    up = _bowl(200, 4, 1100, 500, 390, (357, 480), (288, 370), 0, 360, 20)
    return {"name": "Sân vận động Bốn Mùa", "height": 780, "groups": groups, "zones": fire + wind + low + up,
            "decor": [*({"kind": "block", "label": "", "points": _ring(500, 390, (50, 226), (50, 194), 90 * k - 5, 90 * k + 5, 0)} for k in range(4)),
                      {"kind": "stage", "label": "SÂN KHẤU", "points": _ellipse(500, 390, 62, 62)},
                      {"kind": "label", "label": "Cổng Bắc", "x": 60, "y": 40, "size": 16},
                      {"kind": "label", "label": "Cổng Nam", "x": 940, "y": 745, "size": 16}]}


def mong_ngua() -> dict:
    """Sân khấu dài ở một đầu sân, đường chạy chữ T ra giữa sân, khán đài hình móng ngựa"""
    groups = [_group("Chân Trời", "#f2b705", "Ghế sát đường chạy sân khấu, tặng áo mưa và bảng tên đeo cổ.", 4, 14, NO_SWAP),
              _group("Bình Minh", "#e4572e", "Ghế mặt sân, lối vào Cổng 1 và Cổng 2.", 6, 12, NO_SWAP),
              _group("Hoàng Hôn", "#d27fca", "Khán đài tầng 1, nhìn thẳng sân khấu, có mái che.", 6, None, NO_SWAP),
              _group("Đại Lộ", "#3b7dd8", "Khán đài tầng 1 hai bên cánh.", 6, None, NO_SWAP),
              _group("Trời Đêm", "#8ab17d", "Khán đài tầng 2, giá dễ mua nhất.", 8, None, NO_SWAP)]
    front = [_zone("A1", 0, 900, _rect(340, 170, 138, 100)), _zone("A2", 0, 900, _rect(522, 170, 138, 100))]
    floor = [_zone(f"B{i + 1}", 1, 1300, _rect(340 + (i % 3) * 108, 322 + (i // 3) * 76, 104, 70)) for i in range(6)]
    wings = [_zone(f"{side}{i + 1}", 3, 900, _rect(x, 165 + i * 72, 92, 68)) for side, x in (("T", 236), ("P", 672)) for i in range(4)]
    far = [_zone(f"{side}{i + 5}", 4, 1000, _rect(x, 165 + i * 72, 104, 68)) for side, x in (("T", 122), ("P", 774)) for i in range(4)]
    low = _bowl(100, 2, 1000, 500, 462, (172, 264), (80, 170), 0, 180, 6)
    up = _bowl(200, 4, 1150, 500, 462, (274, 378), (180, 285), 0, 180, 8)
    return {"name": "Sân vận động Chân Mây", "height": 760, "groups": groups, "zones": front + floor + wings + far + low + up,
            "decor": [{"kind": "stage", "label": "SÂN KHẤU CHÍNH", "points": [[250, 50], [750, 50], [750, 135], [250, 135]]},
                      {"kind": "stage", "label": "", "points": [[484, 135], [516, 135], [516, 278], [600, 278], [600, 312], [400, 312], [400, 278], [484, 278]]},
                      {"kind": "block", "label": "MÀN HÌNH", "points": _rect(130, 60, 105, 60)},
                      {"kind": "block", "label": "MÀN HÌNH", "points": _rect(765, 60, 105, 60)},
                      {"kind": "label", "label": "Cổng 1", "x": 60, "y": 180, "size": 16},
                      {"kind": "label", "label": "Cổng 2", "x": 940, "y": 180, "size": 16}]}


def quat() -> dict:
    """Đại nhạc hội ngoài trời: hai sân khấu cạnh nhau, chỗ ngồi xoè hình quạt thành năm vòng cung"""
    groups = [_group("Sao Băng", "#f2b705", "Vòng gần hai sân khấu nhất, khu nước uống riêng.", 4, 16, NO_SWAP),
              _group("Sao Mai", "#e4572e", "Vòng thứ hai, lối vào nhanh.", 6, 14, NO_SWAP),
              _group("Sao Hôm", "#d27fca", "Vòng giữa, gần khu ẩm thực.", 6, None, NO_SWAP),
              _group("Ngân Hà", "#3b7dd8", "Vòng thứ tư, ghế bậc thang.", 8, None, NO_SWAP),
              _group("Bầu Trời", "#2a9d8f", "Vòng ngoài cùng trên đồi, thấy toàn cảnh pháo sáng.", 10, None, NO_SWAP)]
    zones = []
    rings = (("A", 0, 130, 210, 5, 900), ("B", 1, 222, 312, 7, 1050), ("C", 2, 324, 420, 9, 1150),
             ("D", 3, 432, 530, 10, 1200), ("E", 4, 542, 640, 11, 1250))
    for letter, g, r0, r1, n, cap in rings:
        a0, a1 = (12, 168) if g < 3 else (28, 152) if g == 3 else (40, 140)
        step = (a1 - a0) / n
        for i in range(n):  # đánh số từ trái sang phải
            zones.append(_zone(f"{letter}{n - i}", g, cap, _ring(500, 95, (r0, r1), (r0, r1), a0 + step * i, a0 + step * (i + 1), 0.6)))
    return {"name": "Quảng trường Ngân Hà", "height": 790, "groups": groups, "zones": zones,
            "decor": [{"kind": "stage", "label": "SÂN KHẤU MẶT TRỜI", "points": [[250, 30], [492, 30], [492, 118], [392, 118]]},
                      {"kind": "stage", "label": "SÂN KHẤU MẶT TRĂNG", "points": [[508, 30], [750, 30], [608, 118], [508, 118]]},
                      {"kind": "block", "label": "ẨM THỰC", "points": _rect(30, 690, 110, 50)},
                      {"kind": "block", "label": "TRÒ CHƠI", "points": _rect(860, 690, 110, 50)},
                      {"kind": "label", "label": "Lối vào chính", "x": 500, "y": 765, "size": 18}]}


def gap_go() -> dict:
    """Buổi gặp gỡ: sân khấu chính nối cầu dài tới sân khấu tròn giữa khán giả, ghế ôm hai bên cầu"""
    groups = [_group("Trời Xanh", "#7cc4f2", "Ghế sát cầu sân khấu. Có tham gia rút thăm lên sân khấu chụp ảnh nhóm, tặng thẻ ảnh.", 2, 12, NO_SWAP),
              _group("Mây Trắng", "#f2b705", "Ghế mặt sân, tặng thẻ ảnh và băng rôn cổ vũ.", 4, 12, NO_SWAP),
              _group("Nắng Sớm", "#f07a7a", "Khán đài tầng 1, tặng băng rôn cổ vũ.", 6, None, NO_SWAP),
              _group("Gió Mát", "#2a9d8f", "Khán đài tầng 2, tặng thẻ ảnh điện tử.", 8, None, NO_SWAP)]
    near = [_zone(f"X{i + 1 + (0 if side == 'A' else 2)}", 0, 400, _rect(x, 180 + i * 76, 92, 70)) for side, x in (("A", 382), ("B", 526)) for i in range(2)]
    floor = [_zone(f"M{i + 1 + (0 if side == 'A' else 3)}", 1, 700, _rect(x, 180 + i * 76, 86, 70)) for side, x in (("A", 290), ("B", 624)) for i in range(3)]
    back = [_zone(f"M{k + 7}", 1, 800, _ring(500, 400, (76, 150), (76, 140), 150 - 40 * (k + 1), 150 - 40 * k)) for k in range(3)]
    low = _bowl(100, 2, 800, 500, 350, (228, 330), (200, 285), -18, 198, 14)
    up = _bowl(200, 3, 800, 500, 350, (342, 462), (296, 395), -26, 206, 18)
    return {"name": "Nhà thi đấu Trời Xanh", "height": 770, "groups": groups, "zones": near + floor + back + low + up,
            "decor": [{"kind": "stage", "label": "SÂN KHẤU CHÍNH", "points": [[320, 60], [680, 60], [650, 145], [350, 145]]},
                      {"kind": "stage", "label": "", "points": _rect(484, 145, 32, 205)},
                      {"kind": "stage", "label": "SÂN KHẤU TRÒN", "points": _ellipse(500, 385, 58, 46)},
                      {"kind": "block", "label": "BÀN KÝ TẶNG", "points": _rect(40, 690, 150, 44)},
                      {"kind": "label", "label": "Cổng vào", "x": 890, "y": 712, "size": 16}]}
