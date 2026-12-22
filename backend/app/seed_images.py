"""Gắn ảnh có sẵn (seed/images/<slug>.jpg) cho sự kiện CHƯA có ảnh.

    python -m app.seed_images            # xem trước
    python -m app.seed_images --apply    # ghi

Chỉ điền poster_url / banner_url đang trống: ảnh Ban tổ chức tự tải lên không bao giờ bị thay. Chạy lại bao nhiêu lần cũng an toàn.
Ảnh lấy từ nguồn giấy phép mở; tác giả + giấy phép ghi ở frontend/src/constants/imageCredits.json (trang /nguon-anh).
"""
import argparse
import sys
from pathlib import Path

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.config.database import make_engine
from app.config.settings import settings
from app.models.catalog import Event
from app.services.uploads import save_image

IMAGES = Path(__file__).resolve().parent.parent / "seed" / "images"


def attach(db: Session, folder: Path = IMAGES, *, dry_run: bool = False) -> list[str]:
    """Gắn ảnh trong transaction hiện tại (người gọi commit) → slug các sự kiện được gắn"""
    files = {p.stem: p for p in folder.glob("*.jpg")}
    done = []
    missing = select(Event).where(Event.slug.in_(files), or_(Event.poster_url.is_(None), Event.banner_url.is_(None)))
    for ev in db.scalars(missing.order_by(Event.id)):
        if not dry_run:
            url = save_image(files[ev.slug].read_bytes())
            ev.poster_url = ev.poster_url or url
            ev.banner_url = ev.banner_url or url
        done.append(ev.slug)
    db.flush()
    return done


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Gắn ảnh mẫu cho sự kiện chưa có ảnh")
    ap.add_argument("--apply", action="store_true", help="ghi vào CSDL (mặc định chỉ xem trước)")
    args = ap.parse_args()
    engine = make_engine(settings.database_url)
    engine.echo = False
    with Session(engine) as db:
        done = attach(db, dry_run=not args.apply)
        if args.apply:
            db.commit()
    print("\n".join(done))
    print(f"{'Đã gắn' if args.apply else 'Sẽ gắn (thêm --apply để ghi)'}: {len(done)} sự kiện")


if __name__ == "__main__":
    main()
