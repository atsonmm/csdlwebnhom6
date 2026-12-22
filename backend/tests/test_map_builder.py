"""Trình dựng sơ đồ VECTOR (spec v3, migration 0014): khu đứng vẽ tự do + khối ghế + vật trang trí. Hàm thuần."""
import math

import pytest
from fastapi import HTTPException

from app.services import venue_geometry as geo
from app.services.map_builder import build, validate_spec

GROUPS = [{"label": "VIP", "color": "#f2b705", "maxPerOrder": 4, "perks": "Gần sân khấu"}, {"label": "GA", "color": "#1d3557"}]
SQUARE = [[100, 100], [300, 100], [300, 250], [100, 250]]


def block(**over):
    return {"x": 500, "y": 300, "rotation": 0, "rows": 3, "seatsPerRow": 4, "spacing": 20, "rowGap": 20, "curve": 0} | over


def spec(**over):
    return {"version": 3, "name": "Sân khấu thử", "height": 700, "groups": GROUPS,
            "decor": [{"kind": "stage", "label": "SÂN KHẤU", "points": [[400, 20], [600, 20], [600, 80], [400, 80]]},
                      {"kind": "label", "label": "LỐI VÀO", "x": 500, "y": 680, "size": 14}],
            "zones": [{"label": "GA Trái", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 500},
                      {"label": "VIP", "group": 0, "kind": "seated", "seating": block()}]} | over


def err(raw) -> str:
    with pytest.raises(HTTPException) as e:
        validate_spec(raw)
    assert e.value.status_code == 400
    return e.value.detail


def test_mixed_map_has_standing_zone_and_generated_seats():
    b = build(validate_spec(spec()))
    assert (b["kind"], b["view_box"], b["capacity"], b["image_url"]) == ("mixed", "0 0 1000 700", 512, None)
    ga, vip = b["zones"]
    assert (ga["id"], ga["kind"], ga["capacity"], ga["group_id"]) == ("ga-trai", "standing", 500, "ga")
    assert ga["shape"]["points"] == "100,100 300,100 300,250 100,250" and (ga["shape"]["lx"], ga["shape"]["ly"]) == (200, 175)
    # nhóm "VIP" và khu "VIP" dùng chung tập mã → khu thành "vip-2" (hạng vé lấy id từ cả hai, không được trùng)
    assert (vip["id"], vip["kind"], vip["capacity"], vip["group_id"]) == ("vip-2", "seated", 12, "vip")
    assert vip["shape"]["type"] == "poly" and vip["shape"]["seatR"] == 8
    assert [s["id"] for s in b["seats"][:5]] == ["vip-2-A1", "vip-2-A2", "vip-2-A3", "vip-2-A4", "vip-2-B1"]
    first = b["seats"][0]
    assert (first["x"], first["y"], first["section"], first["row_label"], first["num"], first["seat_type"]) == \
        (470, 300, "vip-2", "A", 1, "standard")
    assert first["label"] == "VIP · Hàng A · Ghế 1"
    assert b["decor"]["format"] == "vector"
    stage, label = b["decor"]["decor"]
    assert stage["kind"] == "stage" and stage["text"] == ["SÂN KHẤU"] and (stage["lx"], stage["ly"]) == (500, 50)
    assert label == {"kind": "label", "text": ["LỐI VÀO"], "lx": 500, "ly": 680, "fs": 14}
    assert [r["text"] for r in b["decor"]["rowLabels"]] == ["A", "B", "C"] and b["decor"]["rowLabels"][0]["zone"] == "vip-2"


def test_kind_follows_zones():
    only_seats = spec(zones=[{"label": "VIP", "group": 0, "kind": "seated", "seating": block()},
                             {"label": "Ngồi GA", "group": 1, "kind": "seated", "seating": block(y=500)}])
    assert build(validate_spec(only_seats))["kind"] == "seats"
    only_stand = spec(zones=[{"label": "A", "group": 0, "kind": "standing", "points": SQUARE, "capacity": 10},
                             {"label": "B", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 20}])
    assert build(validate_spec(only_stand))["kind"] == "zones"


def test_removed_and_accessible_seats():
    s = spec(zones=[{"label": "VIP", "group": 0, "kind": "seated",
                     "seating": block(removed=["A2", "b3", "Z9", "nope"], accessible=["C4"])},
                    {"label": "GA", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 5}])
    v = validate_spec(s)
    assert v["zones"][0]["seating"]["removed"] == ["A2", "B3", "Z9"]  # chữ hoa, khoá sai dạng bị bỏ
    b = build(v)
    ids = [q["id"] for q in b["seats"]]
    assert "vip-2-A2" not in ids and "vip-2-B3" not in ids and len(ids) == 10
    acc = next(q for q in b["seats"] if q["id"] == "vip-2-C4")
    assert acc["seat_type"] == "accessible" and acc["label"].endswith("· Xe lăn")
    assert b["zones"][0]["capacity"] == 10


def test_long_zone_names_keep_seat_ids_short_and_unique():
    zones = [{"label": "Khán đài tầng hai bên trái " + str(i), "group": 0, "kind": "seated",
              "seating": block(y=100 + i * 90, rows=2, seatsPerRow=3, numberStart=995, numberStep=2)} for i in range(2)]
    b = build(validate_spec(spec(groups=GROUPS[:1], zones=zones)))
    ids = [z["id"] for z in b["zones"]]
    assert len(set(ids)) == 2 and all(len(i) <= 16 for i in ids)
    assert all(len(q["id"]) <= 30 and len(q["section"]) <= 20 for q in b["seats"])
    assert [q["num"] for q in b["seats"][:3]] == [995, 997, 999]


@pytest.mark.parametrize("raw, msg", [
    ("x", "Sơ đồ không hợp lệ"),
    (spec(name="A"), "Vui lòng nhập tên sơ đồ (2–60 ký tự)"),
    (spec(imageUrl="http://x/y.png"), "Ảnh nền sơ đồ không hợp lệ"),
    (spec(height=200), "Chiều cao khung sơ đồ từ 300 đến 1600"),
    (spec(groups=[]), "Cần từ 1 đến 16 hạng giá"),
    (spec(groups=GROUPS + [{"label": "vip"}]), "Tên hạng giá bị trùng: vip"),
    (spec(groups=[GROUPS[0] | {"color": "red"}, GROUPS[1]]), "Hạng giá “VIP”: màu không hợp lệ"),
    (spec(zones=[]), "Cần từ 1 đến 150 khu"),
    (spec(zones=[{"label": "A", "group": 1, "kind": "standing", "points": SQUARE[:2], "capacity": 5}]),
     "Khu “A”: cần vẽ hình có từ 3 đến 80 đỉnh"),
    (spec(zones=[{"label": "A", "group": 1, "kind": "standing", "points": [[0, 0], [5000, 0], [0, 10]], "capacity": 5}]),
     "Khu “A”: hình nằm ngoài khung sơ đồ"),
    (spec(zones=[{"label": "A", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 0}]),
     "Khu “A”: sức chứa từ 1 đến 50.000"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(rows=0)}]), "Khu “A”: số hàng từ 1 đến 60"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(seatsPerRow=81)}]),
     "Khu “A”: số ghế mỗi hàng từ 1 đến 80"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(curve=10)}]),
     "Khu “A”: độ cong 0 (hàng thẳng) hoặc từ 20 trở lên"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(rowStart="AB")}]),
     "Khu “A”: hàng đầu là một chữ cái A–Z"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(numberStep=3)}]),
     "Khu “A”: bước đánh số là 1 hoặc 2"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(rows=1, seatsPerRow=1, removed=["A1"])}]),
     "Khu “A”: chưa có ghế nào"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "box", "points": SQUARE}]), "Khu “A”: loại khu không hợp lệ"),
    (spec(zones=[{"label": "A", "group": 0, "kind": "standing", "points": SQUARE, "capacity": 5}]),
     "Hạng giá “GA” chưa có khu nào"),
    (spec(decor=[{"kind": "label", "label": ""}]), "Nhãn 1: nhập nội dung"),
    (spec(decor=[{"kind": "tree"}]), "Vật trang trí 1: loại không hợp lệ"),
])
def test_validation_messages(raw, msg):
    assert err(raw) == msg


def test_seat_limit_per_map():
    zones = [{"label": f"K{i}", "group": 0, "kind": "seated", "seating": block(rows=60, seatsPerRow=80)} for i in range(2)]
    assert err(spec(groups=GROUPS[:1], zones=zones)) == "Sơ đồ tối đa 8.000 ghế (đang có 9.600)"


# ------------------------------------------------------------------ hình học khối ghế
def test_straight_block_and_rotation():
    s = validate_spec(spec())["zones"][1]["seating"]
    seats = geo.seats(s)
    assert [(q["key"], q["x"], q["y"]) for q in seats[:2]] == [("A1", 470, 300), ("A2", 490, 300)]
    assert (seats[-1]["key"], seats[-1]["x"], seats[-1]["y"]) == ("C4", 530, 340)  # hàng sau xa sân khấu hơn (y tăng)
    turned = geo.seats(s | {"rotation": 90})  # khối bên trái nhìn sang phải: hàng sau lùi sang trái
    assert (turned[0]["x"], turned[0]["y"]) == (500, 270) and (turned[-1]["x"], turned[-1]["y"]) == (460, 330)


def test_curved_rows_share_one_centre():
    s = validate_spec(spec(zones=[{"label": "A", "group": 0, "kind": "seated",
                                   "seating": block(curve=200, rows=4, seatsPerRow=9)},
                                  {"label": "GA", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 5}]))
    seating = s["zones"][0]["seating"]
    cx, cy = 500, 300 - 200  # tâm cung nằm về phía sân khấu, cách hàng đầu đúng bằng độ cong
    for q in geo.seats(seating):
        r = ord(q["row"]) - ord("A")
        assert math.hypot(q["x"] - cx, q["y"] - cy) == pytest.approx(200 + r * 20, abs=0.2)


def test_numbering_options_and_row_labels():
    base = block(rows=2, seatsPerRow=3, rowStart="K", numberStart=2, numberStep=2, reverse=True)
    s = validate_spec(spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": base},
                                  {"label": "GA", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 5}]))
    seats = geo.seats(s["zones"][0]["seating"])
    row_k = [q for q in seats if q["row"] == "K"]
    assert [q["num"] for q in row_k] == [2, 4, 6]
    assert [q["x"] for q in row_k] == [520, 500, 480]  # đánh số từ phải sang trái: ghế 2 ở sát lối giữa bên phải
    assert {q["row"] for q in seats} == {"K", "L"}
    assert geo.row_label("Y", 3) == "AB" and geo.row_label("A", 26) == "AA"


def test_outline_encloses_every_seat():
    def inside(pt, poly):
        x, y = pt
        hit = False
        for i in range(len(poly)):
            (x0, y0), (x1, y1) = poly[i], poly[i - 1]
            if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
                hit = not hit
        return hit

    for over in ({}, {"curve": 150, "rotation": 30}, {"rowCounts": [4, 6, 8, 10]}):
        s = validate_spec(spec(zones=[{"label": "A", "group": 0, "kind": "seated", "seating": block(**over)},
                                      {"label": "GA", "group": 1, "kind": "standing", "points": SQUARE, "capacity": 5}]))
        seating = s["zones"][0]["seating"]
        poly = geo.outline(seating)
        assert all(inside((q["x"], q["y"]), poly) for q in geo.seats(seating)), over


def test_background_image_shown_to_buyers_only_when_asked():
    img = "/api/uploads/" + "e" * 32 + ".png"
    hidden = build(validate_spec(spec(imageUrl=img)))
    assert "background" not in hidden["decor"] and hidden["image_url"] == img
    shown = build(validate_spec(spec(imageUrl=img, showImage=True, imageOpacity=0.5)))
    assert shown["decor"]["background"] == {"url": img, "opacity": 0.5}
    assert "background" not in build(validate_spec(spec(showImage=True)))["decor"]  # không có ảnh → bỏ qua
    assert err(spec(imageUrl=img, imageOpacity=2)) == "Độ rõ ảnh nền từ 5% đến 100%"


def test_group_age_and_policy():
    g = [GROUPS[0] | {"minAge": "18", "policy": "  Không hoàn vé.  "}, GROUPS[1] | {"minAge": ""}]
    b = build(validate_spec(spec(groups=g)))
    assert [(x["min_age"], x["policy"]) for x in b["groups"]] == [(18, "Không hoàn vé."), (None, "")]
    assert err(spec(groups=[GROUPS[0] | {"minAge": 120}, GROUPS[1]])) == "Hạng giá “VIP”: độ tuổi tối thiểu từ 0 đến 99"
    assert err(spec(groups=[GROUPS[0] | {"policy": "x" * 1001}, GROUPS[1]])).endswith("chính sách tối đa 1.000 ký tự")
