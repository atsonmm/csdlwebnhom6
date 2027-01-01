"""Ảnh của sự kiện: BTC upload (multipart — đường dẫn duy nhất được miễn JSON-only, xem middlewares/request_guard.py)
và phục vụ công khai /api/uploads/<tên>"""
from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.middlewares.auth import FORBIDDEN, require_user
from app.middlewares.errors import not_found
from app.middlewares.ratelimit import upload_quota
from app.models.users import User
from app.services import uploads

router = APIRouter(tags=["Ảnh sự kiện"])


@router.post("/organizer/upload", status_code=201)
async def organizer_upload(request: Request, kind: str = "", user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Upload ảnh poster (720×958) / banner (1280×720): multipart, trường `file`, ≤ 2 MB, JPG / PNG / WebP"""
    from fastapi import HTTPException

    if user.role != "organizer" and not (user.role == "customer" and kind == "logo"):  # khách chỉ tải logo cho hồ sơ đăng ký
        raise HTTPException(403, FORBIDDEN)
    if kind not in uploads.KINDS:
        raise HTTPException(400, "Loại ảnh không hợp lệ")
    await run_in_threadpool(upload_quota.hit, str(user.id))
    form = await request.form(max_files=1, max_fields=2)
    file = form.get("file")
    if file is None or isinstance(file, str):
        raise HTTPException(400, "Thiếu tệp ảnh")
    data = await file.read(uploads.MAX_BYTES + 1)
    return {"url": await run_in_threadpool(_save, db, user.id, data)}


def _save(db: Session, user_id: int, data: bytes) -> str:
    url = uploads.save_for_user(db, user_id, data)
    db.commit()
    return url


@router.get("/uploads/{name}")
def uploaded_file(name: str) -> FileResponse:
    p = uploads.path_for(name)
    if p is None:
        raise not_found("Không tìm thấy ảnh")
    return FileResponse(p, media_type=uploads.MEDIA_TYPE[p.suffix[1:]],
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable"})
