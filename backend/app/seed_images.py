"""Gắn ảnh có sẵn cho sự kiện CHƯA có ảnh: seed/images/<slug>.jpg (ngang) và <slug>.poster.jpg (dọc, nếu có).

    python -m app.seed_images            # xem trước
    python -m app.seed_images --apply    # ghi
    python -m app.seed_images --refresh [--apply]   # thêm: đổi ảnh mẫu bản cũ sang bản mới

Chỉ điền poster_url / banner_url đang trống: ảnh Ban tổ chức tự tải lên không bao giờ bị thay. Chạy lại bao nhiêu lần cũng an toàn.
--refresh nhận ra ảnh mẫu cũ bằng SHA-256 của file (seed/images/replaced.json); file cũ được giữ lại trong upload_dir.
Ảnh lấy từ nguồn giấy phép mở; tác giả + giấy phép ghi ở frontend/src/constants/imageCredits.json (trang /nguon-anh).
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.config.database import make_engine
from app.config.settings import settings
from app.models.catalog import Event
from app.services.uploads import path_for, save_image

IMAGES = Path(__file__).resolve().parent.parent / "seed" / "images"


def _set_images(ev: Event, folder: Path, fields: list[str]) -> None:
    """poster_url ← <slug>.poster.jpg (thẻ dọc 3:4), banner_url ← <slug>.jpg; chưa có ảnh dọc riêng thì hai ô dùng chung một tệp"""
    urls: dict[Path, str] = {}
    for f in fields:
        tall = folder / f"{ev.slug}.poster.jpg"
        src = tall if f == "poster_url" and tall.is_file() else folder / f"{ev.slug}.jpg"
        if src not in urls:
            urls[src] = save_image(src.read_bytes())
        setattr(ev, f, urls[src])


def is_old_sample(url: str | None, hashes: list[str]) -> bool:
    p = path_for((url or "").rsplit("/", 1)[-1])
    return p is not None and hashlib.sha256(p.read_bytes()).hexdigest() in hashes


def attach(db: Session, folder: Path = IMAGES, *, dry_run: bool = False) -> list[str]:
    """Gắn ảnh trong transaction hiện tại (người gọi commit) → slug các sự kiện được gắn"""
    files = [p.stem for p in folder.glob("*.jpg")]
    done = []
    missing = select(Event).where(Event.slug.in_(files), or_(Event.poster_url.is_(None), Event.banner_url.is_(None)))
    for ev in db.scalars(missing.order_by(Event.id)):
        if not dry_run:
            _set_images(ev, folder, [f for f in ("poster_url", "banner_url") if not getattr(ev, f)])
        done.append(ev.slug)
    db.flush()
    return done


def refresh(db: Session, folder: Path = IMAGES, *, dry_run: bool = False) -> list[str]:
    """Đổi ảnh mẫu bản cũ sang bản mới, trong transaction hiện tại → slug các sự kiện được đổi. Ảnh khác bản mẫu cũ thì giữ nguyên"""
    old = json.loads((folder / "replaced.json").read_text(encoding="utf-8"))

    done = []
    for ev in db.scalars(select(Event).where(Event.slug.in_(old)).order_by(Event.id)):
        fields = [f for f in ("poster_url", "banner_url") if is_old_sample(getattr(ev, f), old[ev.slug])]
        if not fields:
            continue
        if not dry_run:
            _set_images(ev, folder, fields)
        done.append(ev.slug)
    db.flush()
    return done


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Gắn ảnh mẫu cho sự kiện chưa có ảnh")
    ap.add_argument("--apply", action="store_true", help="ghi vào CSDL (mặc định chỉ xem trước)")
    ap.add_argument("--refresh", action="store_true", help="đổi cả ảnh mẫu bản cũ sang bản mới")
    args = ap.parse_args()
    engine = make_engine(settings.database_url)
    engine.echo = False
    with Session(engine) as db:
        done = attach(db, dry_run=not args.apply)
        if args.refresh:
            done += refresh(db, dry_run=not args.apply)
        if args.apply:
            db.commit()
    print("\n".join(done))
    print(f"{'Đã gắn' if args.apply else 'Sẽ gắn (thêm --apply để ghi)'}: {len(done)} sự kiện")


if __name__ == "__main__":
    main()
