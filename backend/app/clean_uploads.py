"""Dọn ảnh đã tải lên nhưng không còn nơi nào dùng. Mặc định chỉ liệt kê; thêm --apply mới xoá.
Chạy trên máy chủ: python -m app.clean_uploads [--apply]

Ảnh được coi là đang dùng nếu tên file xuất hiện ở BẤT KỲ cột nào của bất kỳ bảng nào (kể cả trong JSON), trừ sổ uploaded_files.
Ảnh mới hơn 8 ngày luôn được giữ: bản nháp tạo sự kiện nằm trong trình duyệt tới 7 ngày và có thể đang trỏ tới ảnh đó."""
import sys
import time
from pathlib import Path

from sqlalchemy import delete, text
from sqlalchemy.orm import Session

from app.config.database import Base, SessionLocal
from app.config.settings import settings
from app.models.security import UploadedFile
from app.services.uploads import NAME_RE

KEEP_SECONDS = 8 * 86400
PATTERN = r"[0-9a-f]{32}\.(?:jpg|png|webp)"


def used_names(db: Session) -> set[str]:
    names: set[str] = set()
    for t in Base.metadata.sorted_tables:
        if t.name != UploadedFile.__tablename__:  # tên bảng lấy từ mã, không từ người dùng
            names.update(db.scalars(text(f"SELECT DISTINCT (regexp_matches(t::text, :pattern, 'g'))[1] FROM {t.name} t"), {"pattern": PATTERN}))
    return names


def clean(db: Session, apply: bool, now: float | None = None) -> tuple[int, int]:
    """→ (số ảnh thừa, tổng byte)"""
    folder = Path(settings.upload_dir)
    old = (now or time.time()) - KEEP_SECONDS
    files = [p for p in folder.iterdir() if p.is_file() and NAME_RE.match(p.name) and p.stat().st_mtime < old] if folder.is_dir() else []
    used = used_names(db)
    extra = [p for p in files if p.name not in used]
    size = sum(p.stat().st_size for p in extra)
    if apply and extra:
        db.execute(delete(UploadedFile).where(UploadedFile.name.in_([p.name for p in extra])))
        db.commit()
        for p in extra:
            p.unlink(missing_ok=True)
    return len(extra), size


if __name__ == "__main__":
    do = "--apply" in sys.argv[1:]
    with SessionLocal() as session:
        count, total = clean(session, do)
    print(f"{'Đã xoá' if do else 'Tìm thấy'} {count} ảnh không dùng ({total / 1e6:.1f} MB)" + ("" if do or not count else ". Thêm --apply để xoá"))
