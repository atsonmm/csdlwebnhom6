"""Ảnh poster / banner của sự kiện (wizard tạo sự kiện, migration 0009).

- Chỉ nhận JPEG / PNG / WebP, xác định bằng CHỮ KÝ BYTE ĐẦU FILE (không tin đuôi tên file hay Content-Type do
  trình duyệt gửi) → file HTML / SVG giả đuôi .jpg bị từ chối, sàn không phục vụ nội dung do người dùng điều khiển.
- Rồi GIẢI MÃ thử cả ảnh: file chỉ có vài byte đầu đúng, ảnh hỏng / bị cắt, ảnh quá nhiều điểm ảnh đều bị từ chối.
- Tên file do máy chủ sinh: 32 ký tự hex ngẫu nhiên + đuôi theo chữ ký → không đoán được, không đè file khác,
  không có ký tự đường dẫn.
- Lưu ở settings.upload_dir (ngoài mã nguồn; Docker gắn volume) — URL công khai /api/uploads/<tên>.
"""
import io
import re
import secrets
from pathlib import Path

from fastapi import HTTPException
from PIL import Image
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.security import UploadedFile
from app.models.users import User

MAX_BYTES = 2 * 1024 * 1024
USER_MAX_BYTES = 200 * 1024 * 1024  # tổng ảnh của một tài khoản; ảnh không còn dùng: python -m app.clean_uploads
KINDS = ("poster", "banner", "logo", "map", "intro")  # logo Ban tổ chức 275×275 (migration 0010)
NAME_RE = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")
URL_RE = re.compile(r"^/api/uploads/[0-9a-f]{32}\.(jpg|png|webp)$")
MEDIA_TYPE = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}

BAD_TYPE = "Chỉ nhận ảnh JPG, PNG hoặc WebP"
TOO_BIG = "Ảnh tối đa 2 MB"
FULL = f"Tài khoản đã dùng hết {USER_MAX_BYTES // 1024 // 1024} MB dung lượng ảnh. Vui lòng liên hệ quản trị sàn"
BROKEN = "Không đọc được ảnh này, tệp có thể bị hỏng. Hãy chọn ảnh khác"
MIN_SIDE, MAX_PIXELS = 32, 25_000_000  # giải mã 25 triệu điểm ảnh tốn khoảng 100 MB bộ nhớ
TOO_SMALL = f"Ảnh quá nhỏ, mỗi cạnh cần ít nhất {MIN_SIDE} điểm ảnh"
TOO_MANY_PIXELS = "Ảnh có kích thước quá lớn, tối đa 25 triệu điểm ảnh"
FORMATS = {"jpg": "JPEG", "png": "PNG", "webp": "WEBP"}


def detect(data: bytes) -> str | None:
    """Đuôi theo chữ ký đầu file, hoặc None nếu không phải ảnh được nhận"""
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def check_image(data: bytes, ext: str) -> None:
    """Mở ảnh thật sự; kích thước đọc từ đầu file nên chặn được "bom giải nén" trước khi tốn bộ nhớ"""
    try:
        with Image.open(io.BytesIO(data), formats=(FORMATS[ext],)) as im:
            width, height = im.size
            if width * height <= MAX_PIXELS and min(width, height) >= MIN_SIDE:
                im.load()
    except (OSError, SyntaxError, ValueError, EOFError, Image.DecompressionBombError):  # các kiểu lỗi Pillow ném khi file hỏng
        raise HTTPException(400, BROKEN) from None
    if min(width, height) < MIN_SIDE:
        raise HTTPException(400, TOO_SMALL)
    if width * height > MAX_PIXELS:
        raise HTTPException(400, TOO_MANY_PIXELS)


def save_image(data: bytes) -> str:
    """Kiểm tra + lưu ảnh → URL công khai; sai loại → 400, quá lớn → 413"""
    if len(data) > MAX_BYTES:
        raise HTTPException(413, TOO_BIG)
    ext = detect(data)
    if ext is None:
        raise HTTPException(400, BAD_TYPE)
    check_image(data, ext)
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}.{ext}"
    (folder / name).write_bytes(data)
    return f"/api/uploads/{name}"


def save_for_user(db: Session, user_id: int, data: bytes) -> str:
    """save_image + tính vào dung lượng của tài khoản (người gọi commit). Khoá dòng users: hai lần tải song song không cùng lọt qua hạn mức"""
    db.execute(select(User.id).where(User.id == user_id).with_for_update())
    used = db.scalar(select(func.coalesce(func.sum(UploadedFile.bytes), 0)).where(UploadedFile.user_id == user_id))
    if used + len(data) > USER_MAX_BYTES:
        raise HTTPException(413, FULL)
    url = save_image(data)
    db.add(UploadedFile(name=url.rsplit("/", 1)[-1], user_id=user_id, bytes=len(data)))
    db.flush()
    return url


def forget(db: Session, url: str | None) -> None:
    """Trả lại dung lượng của ảnh sắp xoá"""
    db.execute(delete(UploadedFile).where(UploadedFile.name == (url or "").rsplit("/", 1)[-1]))


def delete_image(url: str | None) -> None:
    """Xoá ảnh do save_image sinh ra; URL lạ hoặc file không còn thì bỏ qua"""
    p = path_for((url or "").rsplit("/", 1)[-1])
    if p is not None:
        p.unlink(missing_ok=True)


def path_for(name: str) -> Path | None:
    """File đã upload theo tên (chỉ tên do save_image sinh ra), hoặc None"""
    if not NAME_RE.match(name):
        return None
    p = Path(settings.upload_dir) / name
    return p if p.is_file() else None
