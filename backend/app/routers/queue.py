"""API phòng chờ theo từng sự kiện
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/queue_controller.py"""
from typing import Any

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.controllers import queue_controller as ctrl
from app.middlewares.auth import require_role, require_user
from app.models.users import User

router = APIRouter(tags=["Phòng chờ"])


class QueueLimitIn(BaseModel):
    limit: Any = None  # kiểm trong controller để báo lỗi tiếng Việt


@router.post("/events/{slug}/queue")
def join(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Vào hàng, hoặc trả lại chỗ đang có. Còn chỗ thì state = active ngay, kèm pickUntil (hạn chọn vé)."""
    return ctrl.join(slug, user, db)


@router.get("/events/{slug}/queue")
def status(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Trang chờ hỏi định kỳ (sau pollAfter giây): số người đứng trước, đã tới lượt chưa. none = không ở trong hàng."""
    return ctrl.status(slug, user, db)


@router.delete("/events/{slug}/queue", status_code=204, response_class=Response)
def leave(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> Response:
    """Rời hàng chờ hoặc thôi chọn vé: trả chỗ ngay (đang giữ vé thì chỗ còn tới khi hủy đơn hoặc hết giờ)"""
    ctrl.leave(slug, user, db)
    return Response(status_code=204)


@router.get("/organizer/events/{event_id}/queue")
def organizer_queue(event_id: str, user: User = Depends(require_role("organizer")), db: Session = Depends(get_db)) -> dict:
    """Mức số người mua cùng lúc, số đang mua, số đang chờ"""
    return ctrl.organizer_queue(event_id, user, db)


@router.put("/organizer/events/{event_id}/queue")
def organizer_set_limit(event_id: str, body: QueueLimitIn, user: User = Depends(require_role("organizer")),
                        db: Session = Depends(get_db)) -> dict:
    """Đổi mức số người mua cùng lúc (1–1000); không phải duyệt lại sự kiện"""
    return ctrl.organizer_set_limit(event_id, body.limit, user, db)
