"""Thay địa điểm / địa chỉ / ban tổ chức còn dạng [ĐỊA ĐIỂM]… của sự kiện mẫu ĐÃ nằm trong CSDL, lấy từ seed/catalog.json;
đổi luôn tên sàn cũ còn sót trong phần chữ của các sự kiện đó.

    python -m app.fill_venues            # xem trước
    python -m app.fill_venues --apply    # ghi

Chỉ đụng sự kiện mẫu (theo slug) và chỉ thay ô còn chỗ trống trong ngoặc vuông: nội dung người dùng đã sửa, ngày diễn, vé,
đơn hàng giữ nguyên. Chạy lại bao nhiêu lần cũng an toàn."""
import argparse
import json
import re
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config.database import make_engine
from app.config.settings import settings
from app.models.catalog import Event
from app.seed import CATALOG_FILE
from app.seed_ha_an_huy import DEMO

BLANK = re.compile(r"\[[A-ZĐÀ-Ỹ ]{3,}\]")


def fill(db: Session, catalog: dict, *, dry_run: bool = False) -> list[str]:
    """Thay trong transaction hiện tại (người gọi commit) → slug các sự kiện được thay"""
    sample = {e["slug"]: e for e in catalog["events"]}
    done = []
    for ev in db.scalars(select(Event).where(Event.slug.in_(sample)).order_by(Event.id)):
        src = sample[ev.slug]
        new = {}
        if BLANK.search(ev.venue):
            new |= {"venue": src["venue"], "search_text": src["searchText"]}
        if BLANK.search(ev.address):
            new["address"] = src["address"]
        if BLANK.search(ev.street or ""):  # migration 0011 chép địa chỉ cũ sang ô số nhà, tên đường
            new["street"] = src["address"]
        if BLANK.search(ev.host_name or ""):
            new["host_name"] = src["hostName"]
        lead = [p for p in ev.description[:1] if p == DEMO]  # câu "Sự kiện mô phỏng" thêm sau, không có trong catalog.json
        body = ev.description[len(lead):]
        if len(body) == len(src["description"]) and any(BLANK.search(p) for p in body):
            new["description"] = lead + [s if BLANK.search(p) else p for p, s in zip(body, src["description"])]
        if not new:
            continue
        done.append(ev.slug)
        if not dry_run:
            for field, value in new.items():
                setattr(ev, field, value)
    db.flush()
    return done


OLD_NAME, NAME = "TicketNhịp", "TicketNow"


def rename(db: Session, catalog: dict, *, dry_run: bool = False) -> list[str]:
    """Đổi tên sàn cũ còn nằm trong chữ của sự kiện mẫu → slug các sự kiện được đổi"""
    done = []
    for ev in db.scalars(select(Event).where(Event.slug.in_([e["slug"] for e in catalog["events"]])).order_by(Event.id)):
        new = {}
        for field in ("host_bio", "terms_and_conditions", "description", "notes"):
            old = getattr(ev, field)  # chữ, danh sách đoạn hoặc None
            value = [p.replace(OLD_NAME, NAME) for p in old] if isinstance(old, list) else old and old.replace(OLD_NAME, NAME)
            if value != old:
                new[field] = value
        if new:
            done.append(ev.slug)
            if not dry_run:
                for field, value in new.items():
                    setattr(ev, field, value)
    db.flush()
    return done


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Điền địa điểm, địa chỉ, ban tổ chức cho sự kiện mẫu")
    ap.add_argument("--apply", action="store_true", help="ghi vào CSDL (mặc định chỉ xem trước)")
    args = ap.parse_args()
    engine = make_engine(settings.database_url)
    engine.echo = False
    with Session(engine) as db:
        catalog = json.loads(CATALOG_FILE.read_text(encoding="utf-8"))
        done = fill(db, catalog, dry_run=not args.apply)
        renamed = rename(db, catalog, dry_run=not args.apply)
        if args.apply:
            db.commit()
    print(f"{'Đã thay' if args.apply else 'Sẽ thay'} {len(done)} sự kiện: {', '.join(done) or '(không có)'}")
    print(f"Đổi tên sàn {OLD_NAME} → {NAME}: {len(renamed)} sự kiện")


if __name__ == "__main__":
    main()
