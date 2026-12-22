"""Dời ngày các sự kiện demo đã qua về tương lai để thao tác / test thủ công được.

    python -m app.refresh_dates              # chỉ xem trước, không ghi
    python -m app.refresh_dates --apply      # ghi vào CSDL (nên sao lưu trước)
    python -m app.refresh_dates --apply --keep slug-a slug-b   # giữ nguyên vài sự kiện đã diễn

- Chọn sự kiện chưa huỷ có suất đã qua hoặc diễn trong vòng --within ngày tới (mặc định 7).
- Dời nguyên tuần nên giữ đúng thứ trong tuần, giờ diễn và khoảng cách giữa các suất. Mọi sự kiện dời cùng số tuần.
- Chỉ đổi ngày: mã suất, đơn, vé, ghế, kho vé giữ nguyên (mã suất là khoá, không suy ra ngày từ mã).
- Giờ đóng bán dời theo. Giờ mở bán của sự kiện sàn dời theo (có lại cảnh "Sắp mở bán"); của Ban tổ chức giữ nguyên nếu đã mở.
- `python -m app.seed` ghi lại ngày gốc trong catalog.json → chạy lại lệnh này sau khi seed."""
import argparse
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config.database import make_engine
from app.config.settings import settings
from app.models.catalog import Event, Show


def refresh(db: Session, *, weeks: int = 9, within_days: int = 7, keep: frozenset[str] = frozenset(),
            now: datetime | None = None) -> list[tuple[str, datetime, datetime]]:
    """Dời ngày trong transaction hiện tại (người gọi commit) → [(slug, suất đầu cũ, suất đầu mới)]"""
    now = now or datetime.now(timezone.utc)
    soon, delta = now + timedelta(days=within_days), timedelta(weeks=weeks)
    moved = []
    for ev in db.scalars(select(Event).where(Event.status != "cancelled", Event.slug.not_in(keep)).order_by(Event.id)):
        shows = db.scalars(select(Show).where(Show.event_id == ev.id).order_by(Show.starts_at)).all()
        if not shows or shows[0].starts_at >= soon:
            continue
        old = shows[0].starts_at
        for s in shows:
            s.starts_at += delta
        if ev.ticket_sale_end_at is not None:
            ev.ticket_sale_end_at += delta
        if ev.sale_start is not None and (ev.organizer_id is None or ev.sale_start > now):
            ev.sale_start += delta
        moved.append((ev.slug, old, shows[0].starts_at))
    db.flush()
    return moved


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Dời ngày sự kiện demo đã qua về tương lai")
    ap.add_argument("--apply", action="store_true", help="ghi vào CSDL (mặc định chỉ xem trước)")
    ap.add_argument("--weeks", type=int, default=9)
    ap.add_argument("--within", type=int, default=7, help="dời cả sự kiện diễn trong vòng số ngày này")
    ap.add_argument("--keep", nargs="*", default=[], metavar="SLUG", help="sự kiện giữ nguyên ngày")
    args = ap.parse_args()
    if args.weeks < 1:
        ap.error("--weeks phải từ 1 trở lên")

    engine = make_engine(settings.database_url)
    engine.echo = False
    with Session(engine) as db:
        moved = refresh(db, weeks=args.weeks, within_days=args.within, keep=frozenset(args.keep))
        for slug, old, new in moved:
            print(f"{old.astimezone():%d/%m/%Y %H:%M} → {new.astimezone():%d/%m/%Y %H:%M}  {slug}")
        if args.apply:
            db.commit()
        else:
            db.rollback()
    print(f"{'Đã dời' if args.apply else 'XEM TRƯỚC, chưa ghi:'} {len(moved)} sự kiện")


if __name__ == "__main__":
    main()
