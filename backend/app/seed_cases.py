"""Nạp bộ sự kiện mẫu đủ mọi tình trạng bán: mới mở, sắp hết, hết vé, sắp mở, đã đóng bán, đã diễn ra.

    python -m app.seed_cases            # xem trước, không ghi
    python -m app.seed_cases --apply    # ghi (nên sao lưu trước)

Địa điểm và ban tổ chức là hư cấu, chỉ tên phường là thật. Chạy riêng, không đụng các sự kiện khác: chỉ thêm / cập nhật đúng các slug trong CASES và xếp chúng vào hai tab
"Sắp mở bán" / "Mới mở bán" của trang chủ. Ngày tính theo lúc chạy, nên chạy lại là các tình trạng đúng trở lại.
Số vé đã bán thật được giữ nguyên. `python -m app.seed` gỡ bộ này ra → muốn có lại thì chạy lại lệnh này."""
import argparse
import sys
from dataclasses import dataclass
from datetime import datetime, time, timedelta

from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from app.config.database import make_engine
from app.config.settings import settings
from app.models.catalog import Event, HomeSlot
from app.seed import SeedReport, _load_event
from app.seed_images import IMAGES
from app.services.uploads import save_image
from app.utils.textnorm import normalize_vi
from app.utils.timefmt import VN


@dataclass(frozen=True)
class Case:
    slug: str
    title: str
    state: str                    # nhãn phải hiện (app.services.catalog.sale_state)
    category: str
    city: str
    venue: str
    address: str
    host: str
    show_in: int                  # diễn sau bao nhiêu ngày (âm = đã diễn)
    left: tuple[int, int, int]    # số vé còn lại của ba hạng Phổ thông / VIP / SVIP
    image: str                    # tên tệp trong seed/images
    opened: int | None = None     # mở bán sau bao nhiêu ngày (âm = đã mở)
    closes: int | None = None     # đóng bán sau bao nhiêu ngày (âm = đã đóng)
    section: str = "featured-new"
    last: bool = False            # xếp cuối tab thay vì đầu tab


TIERS = (("pho-thong", "Phổ thông", 450_000, 120, 6, "Khu vực phổ thông, vào cửa theo thứ tự check-in."),
         ("vip", "VIP", 850_000, 40, 4, "Khu vực gần sân khấu, lối vào riêng."),
         ("svip", "SVIP", 1_500_000, 10, 2, "Hàng ghế đầu, check-in sớm 60 phút."))
FULL = tuple(t[3] for t in TIERS)

CASES = (
    Case("dem-nhac-pho-len-den", "Đêm nhạc Phố Lên Đèn", "new", "nhac-song", "Hà Nội",
         "Nhà hát Trăng Khuyết", "Phường Cửa Nam, Hà Nội", "Phố Lên Đèn Live",
         40, FULL, "dem-nhac-mua-he", opened=-1),
    Case("live-show-sai-gon-mua-cu", "Live show Sài Gòn Mùa Cũ", "sold-out", "nhac-song", "TP.HCM",
         "Nhà hát Hoa Mộc", "Phường Sài Gòn, TP.HCM", "Mùa Cũ Production",
         33, (0, 0, 0), "dem-nhac-sai-gon-mua-cu", opened=-20),
    Case("acoustic-ben-hien-nha", "Acoustic Bên Hiên Nhà", "low", "nhac-song", "Đà Lạt",
         "Sân khấu Đồi Sao Rơi", "Phường Lâm Viên - Đà Lạt, Lâm Đồng", "Bên Hiên Acoustic",
         26, (7, 2, 0), "e2e-dem-nhac-da-dien", opened=-15),
    Case("dai-nhac-hoi-chao-he", "Đại nhạc hội Chào Hè", "coming", "nhac-song", "TP.HCM",
         "Sân vận động Nắng Mới", "Phường Thủ Đức, TP.HCM", "Chào Hè Festival",
         60, FULL, "le-hoi-am-nhac-thanh-pho", opened=21, section="featured-upcoming"),
    Case("kich-chuyen-xom-cu", "Kịch Chuyện Xóm Cũ", "closed", "san-khau", "Hà Nội",
         "Nhà hát Đèn Lồng", "Phường Hoàn Kiếm, Hà Nội", "Kịch Xóm Cũ",
         14, (38, 11, 3), "kich-ngoi-nha-tren-doi", opened=-30, closes=-1, last=True),
    Case("dem-nhac-chia-tay-nam-cu", "Đêm nhạc Chia Tay Năm Cũ", "ended", "nhac-song", "Hà Nội",
         "Sân khấu Bờ Sông", "Phường Hồng Hà, Hà Nội", "Năm Cũ Live",
         -2, (15, 4, 0), "da-quang", opened=-45, last=True),
)


def _catalog_row(c: Case, now: datetime) -> dict:
    """Case → đúng dạng một sự kiện trong seed/catalog.json"""
    show = datetime.combine((now.astimezone(VN) + timedelta(days=c.show_in)).date(), time(19, 30), tzinfo=VN)
    return dict(
        slug=c.slug, title=c.title, searchText=normalize_vi(f"{c.title} {c.city} {c.venue}"), categoryId=c.category,
        city=c.city, venue=c.venue, address=c.address, layout="list", mapId=None,
        hostName=c.host, hostBio="Đơn vị tổ chức sự kiện đối tác của sàn.",
        description=[f"{c.title} diễn ra tại {c.venue}, {c.city}.", "Vé điện tử kèm mã QR được gửi ngay sau khi thanh toán."],
        notes=["Vé đã mua không hỗ trợ đổi, trả (trừ trường hợp sự kiện bị huỷ).", "Vui lòng mang theo mã QR khi check-in."],
        saleStart=(now + timedelta(days=c.opened)).isoformat() if c.opened is not None else None,
        shows=[dict(id="suat-1", startsAt=show.isoformat(), endTime="22:00")],
        tiers=[dict(id=i, name=n, price=p, capacity=cap, maxPerOrder=m, perks=perks, groupId=None, sortOrder=k)
               for k, (i, n, p, cap, m, perks) in enumerate(TIERS, 1)],
        presold=[], presoldSeats=[],
    )


def _presold(db: Session, event_id: int, c: Case) -> None:
    """Bán sẵn cho tới khi còn đúng số vé của Case; vé khách đã mua thật được trừ vào phần bán sẵn"""
    from app.models.sales import TierStock

    left = {t[0]: n for t, n in zip(TIERS, c.left)}
    for s in db.scalars(select(TierStock).where(TierStock.event_id == event_id).with_for_update()
                        .execution_options(populate_existing=True)):
        s.presold = max(0, s.capacity - left[s.tier_id] - s.sold)


def _place(db: Session, section: str, ids: dict[str, int]) -> None:
    """Xếp lại một tab: mẫu đầu tab, rồi các sự kiện đang có, rồi mẫu cuối tab"""
    mine = [c for c in CASES if c.section == section]
    old = db.execute(select(HomeSlot.event_id, HomeSlot.meta).where(HomeSlot.section == section, HomeSlot.event_id.not_in(ids.values()))
                     .order_by(HomeSlot.position)).all()
    rows = ([(ids[c.slug], {}) for c in mine if not c.last] + [(e, m) for e, m in old]
            + [(ids[c.slug], {}) for c in mine if c.last])
    db.execute(delete(HomeSlot).where(HomeSlot.section == section))
    db.execute(insert(HomeSlot).values([dict(section=section, position=i, event_id=e, meta=m) for i, (e, m) in enumerate(rows, 1)]))


def load_cases(db: Session, *, now: datetime | None = None, images: bool = False) -> list[str]:
    """Nạp trong transaction hiện tại (người gọi commit) → slug các sự kiện mẫu"""
    now = now or datetime.now(VN)
    ids: dict[str, int] = {}
    for c in CASES:
        _load_event(db, _catalog_row(c, now), SeedReport())
        ev = db.scalar(select(Event).where(Event.slug == c.slug))
        ev.ticket_sale_end_at = now + timedelta(days=c.closes) if c.closes is not None else None
        ids[c.slug] = ev.id
        _presold(db, ev.id, c)
        if images and not ev.poster_url:
            ev.poster_url = ev.banner_url = save_image((IMAGES / f"{c.image}.jpg").read_bytes())
    db.flush()
    for section in sorted({c.section for c in CASES}):
        _place(db, section, ids)
    db.flush()
    db.expire_all()
    return list(ids)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Nạp sự kiện mẫu đủ mọi tình trạng bán")
    ap.add_argument("--apply", action="store_true", help="ghi vào CSDL (mặc định chỉ xem trước)")
    args = ap.parse_args()
    engine = make_engine(settings.database_url)
    engine.echo = False
    with Session(engine) as db:
        done = load_cases(db, images=args.apply)
        db.commit() if args.apply else db.rollback()
    for c in CASES:
        print(f"{c.state:9} {c.slug}")
    print(f"{'Đã nạp' if args.apply else 'XEM TRƯỚC, chưa ghi (thêm --apply để ghi)'}: {len(done)} sự kiện")


if __name__ == "__main__":
    main()
