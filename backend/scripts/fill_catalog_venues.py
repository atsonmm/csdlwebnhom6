"""Thay [ĐỊA ĐIỂM], [ĐỊA CHỈ], [BAN TỔ CHỨC]… trong dữ liệu mẫu bằng tên hư cấu. Chạy lại bao nhiêu lần cũng được:

    python scripts/fill_catalog_venues.py

Sửa cùng lúc seed/catalog.json và tests/fixtures/legacy_events.json (test so hai file này với nhau).
Địa điểm, ban tổ chức, nghệ sĩ là HƯ CẤU; chỉ tên phường là thật (theo locations_2025.json), nên địa chỉ không ghi số nhà.
CSDL đang chạy: dùng `python -m app.fill_venues`, KHÔNG chạy lại `app.seed` (seed ghi đè ngày diễn)."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.utils.textnorm import normalize_vi  # noqa: E402

PLACEHOLDER = re.compile(r"\[(ĐỊA ĐIỂM|ĐỊA CHỈ|BAN TỔ CHỨC|TÊN|DANH SÁCH NGHỆ SĨ)\]")
DL = "Đà Lạt, Lâm Đồng"
# slug: (địa điểm, địa chỉ, ban tổ chức)
VENUES = {
    "concert-dem-4-hen-giua-tinh-ha": ("Trung tâm Triển lãm Thiên Hà", "Phường Từ Liêm, Hà Nội", "Tinh Hà Live"),
    "concert-anh-em-vuot-nui": ("Sân vận động Bắc Thành", "Phường Từ Liêm, Hà Nội", "Vượt Núi Concert"),
    "fanmeeting-ve-nha": ("Nhà hát Hoa Mộc", "Phường Sài Gòn, TP.HCM", "Mái Nhà Entertainment"),
    "live-concert-xv-15-nam": ("Nhà thi đấu Nam Phong", "Phường Tân Hưng, TP.HCM", "Mười Lăm Production"),
    "birthday-show-bach-khanh": ("Phòng trà Khói Lam", "Phường Hoàn Kiếm, Hà Nội", "Phòng trà Khói Lam"),
    "da-quang-live-show": ("Sân khấu Đồi Sao Rơi", f"Phường Lâm Viên - {DL}", "Dạ Quang Live"),
    "khi-di-san-hoa-vu-dieu": ("Nhà hát Vân Vũ", "Phường Bến Thành, TP.HCM", "Đoàn múa Vân Vũ"),
    "anh-kim-reunion": ("Nhà hát Trăng Khuyết", "Phường Cửa Nam, Hà Nội", "Ánh Kim Production"),
    "nhac-kich-pho-den-long": ("Nhà hát Đèn Lồng", "Phường Hoàn Kiếm, Hà Nội", "Đoàn nhạc kịch Đèn Lồng"),
    "vo-dien-xom-tro-lam-tro": ("Sân khấu Dốc Thông", f"Phường Xuân Hương - {DL}", "Kịch Dốc Thông"),
    "kich-tam-cam-dai-chien": ("Sân khấu Cười Giòn", "Phường Xuân Hòa, TP.HCM", "Kịch Cười Giòn"),
    "kich-hen-anh-o-ben-song": ("Sân khấu kịch Bến Đợi", "Phường Bình Thạnh, TP.HCM", "Kịch Bến Đợi"),
    "le-hoi-bia-thu-cong": ("Sân ngoài trời Kho Gạch Đỏ", "Phường Thủ Đức, TP.HCM", "Hội Bia Thủ Công Gạch Đỏ"),
    "live-show-ba-giong-ca": ("Nhà văn hóa Đồi Trà", "Phường 1 Bảo Lộc, Lâm Đồng", "Đồi Trà Production"),
    "show-thuc-canh-co-lau": ("Khu du lịch Thung Cờ Lau", "Xã Ba Vì, Hà Nội", "Thung Cờ Lau"),
    "art-workshop-banh-mousse": ("Xưởng bánh Mây Kem", "Phường Tân Hưng, TP.HCM", "Xưởng bánh Mây Kem"),
    "art-workshop-tart-chanh": ("Xưởng bánh Mây Kem", "Phường Tân Hưng, TP.HCM", "Xưởng bánh Mây Kem"),
    "giai-chay-dem-ho-tay": ("Đường ven Hồ Tây", "Phường Tây Hồ, Hà Nội", "CLB Chạy Đêm Ven Hồ"),
    "futsal-cup-sai-gon": ("Nhà thi đấu Bóng Lăn", "Phường Thủ Đức, TP.HCM", "Liên đoàn Futsal Bóng Lăn"),
    "hoi-thao-am-thanh-san-khau": ("Trung tâm Hội nghị Thanh Âm", "Phường Sài Gòn, TP.HCM", "Viện Thanh Âm"),
    "workshop-lam-nen-thom": ("Xưởng nến Sáp Ong", f"Phường Cam Ly - {DL}", "Xưởng nến Sáp Ong"),
    "tour-dem-pho-co": ("Điểm hẹn Ngõ Đèn Dầu", "Phường Hoàn Kiếm, Hà Nội", "Tour đêm Đèn Dầu"),
    "san-may-cau-dat": ("Đồi chè Cầu Đất", f"Phường Xuân Trường - {DL}", "Săn Mây Sớm"),
    "kich-ngoi-nha-tren-doi": ("Sân khấu Dốc Thông", f"Phường Xuân Hương - {DL}", "Kịch Dốc Thông"),
    "hoi-cho-do-cu-cuoi-tuan": ("Sân chợ Phiên Xưa", "Phường Thuận Hóa, Huế", "Chợ Phiên Xưa"),
    "liveshow-pho-bien": ("Sân khấu Sóng Đêm", "Phường Sơn Trà, Đà Nẵng", "Sóng Đêm Live"),
    "dem-don-ca-tai-tu": ("Nhà cổ Vườn Cau", "Phường Ninh Kiều, Cần Thơ", "CLB Đờn ca Vườn Cau"),
    "le-hoi-am-nhac-thanh-pho": ("Công viên Nắng Mới", "Phường Thủ Đức, TP.HCM", "Nắng Mới Festival"),
    "dem-nhac-muoi-nam-nhin-lai": ("Nhà hát Hoa Mộc", "Phường Sài Gòn, TP.HCM", "Mười Năm Production"),
    "song-phung-live-in-saigon": ("Sân khấu Đồi Sao Rơi", f"Phường Lâm Viên - {DL}", "Song Phụng Live"),
    "countdown-bo-song-2027": ("Quảng trường Bờ Sông", "Phường Hồng Hà, Hà Nội", "Đón Năm Mới Bờ Sông"),
    "trien-lam-di-san-phat-giao": ("Bảo tàng Mây Ngàn", f"Phường Lâm Viên - {DL}", "Bảo tàng Mây Ngàn"),
    "ai-chong-ai": ("Rạp Gương Soi", "Phường Ba Đình, Hà Nội", "Kịch Gương Soi"),
    "hung-dong": ("Nhà hát Trăng Khuyết", "Phường Cửa Nam, Hà Nội", "Hừng Đông Live"),
    "da-quang": ("Sân khấu Đồi Sao Rơi", f"Phường Lâm Viên - {DL}", "Dạ Quang Live"),
    "thanh-pho-mo-mang": ("Sân khấu Đồi Sao Rơi", f"Phường Lâm Viên - {DL}", "Mở Màng Live"),
    "anh-kim": ("Nhà hát Vân Vũ", "Phường Bến Thành, TP.HCM", "Ánh Kim Production"),
    "ganh-hat-rong": ("Rạp Gánh Rong", "Phường Bình Thạnh, TP.HCM", "Đoàn Gánh Rong"),
    "mua-thang-sau": ("Phòng trà Mái Hiên", "Phường Xuân Hòa, TP.HCM", "Phòng trà Mái Hiên"),
    "live-concert-vu-tru-do-2026": ("Sân vận động Bắc Thành", "Phường Từ Liêm, Hà Nội", "Vũ Trụ Đỏ Concert"),
    "kich-mot-ngay-lam-vua": ("Sân khấu Cười Giòn", "Phường Xuân Hòa, TP.HCM", "Kịch Cười Giòn"),
}
PEOPLE = {"[TÊN]": "Lâm Hoài Thu", "[DANH SÁCH NGHỆ SĨ]": "Trúc Miên, Đăng Khoa Nguyên, Bảo Hạ Vy"}


def fill(ev: dict) -> None:
    old = ev["venue"]
    venue, address, host = VENUES[ev["slug"]]
    if PLACEHOLDER.search(old):
        ev["venue"] = venue
        if "searchText" in ev:  # công thức của export_catalog.mjs: "<tên> <thành phố> <địa điểm> <thể loại>"
            head = normalize_vi(f"{ev['title']} {ev['city']} {old}")
            assert ev["searchText"].startswith(head), ev["slug"]
            ev["searchText"] = normalize_vi(f"{ev['title']} {ev['city']} {venue}") + ev["searchText"][len(head):]
    if PLACEHOLDER.search(ev["address"]):
        ev["address"] = address
    if "hostName" in ev:
        ev["hostName"] = host if PLACEHOLDER.search(ev["hostName"]) else ev["hostName"]
    elif PLACEHOLDER.search(ev["organizer"]["name"]):
        ev["organizer"]["name"] = host
    paras = []
    for p in ev["description"]:
        p = p.replace(old, venue) if PLACEHOLDER.search(old) else p
        for k, v in PEOPLE.items():
            p = p.replace(k, v)
        paras.append(p)
    ev["description"] = paras


def main() -> None:
    for rel in ("seed/catalog.json", "tests/fixtures/legacy_events.json"):
        path = ROOT / rel
        raw = path.read_bytes().decode("utf-8")
        data = json.loads(raw)
        events = data["events"] if isinstance(data, dict) else data
        for ev in events:
            fill(ev)
        indent = len(m.group(1)) if (m := re.match(r"[\[{]\r?\n( +)", raw)) else None
        out = json.dumps(data, ensure_ascii=False, indent=indent, separators=None if indent else (",", ":"))
        assert not PLACEHOLDER.search(out), rel
        out += "\n" if raw.endswith("\n") else ""
        path.write_bytes((out.replace("\n", "\r\n") if "\r\n" in raw else out).encode("utf-8"))
        print(f"{rel}: {len(events)} sự kiện")


if __name__ == "__main__":
    main()
