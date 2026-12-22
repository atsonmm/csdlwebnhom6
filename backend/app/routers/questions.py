"""API bảng câu hỏi khi đặt vé: BTC dựng (organizer) và khách đọc (công khai)
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/questions_controller.py"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.controllers import questions_controller as ctrl
from app.middlewares.auth import require_role
from app.models.users import User
from app.schemas.questions import QuestionsIn

router = APIRouter(tags=["Bảng câu hỏi khi đặt vé"])


@router.get("/organizer/events/{event_id}/questions")
def organizer_questions(event_id: int, user: User = Depends(require_role("organizer")), db: Session = Depends(get_db)) -> dict:
    """Câu hỏi của sự kiện (của chính BTC); sự kiện nào cũng có sẵn câu Điều khoản và điều kiện"""
    return ctrl.organizer_list(event_id, user, db)


@router.put("/organizer/events/{event_id}/questions")
def organizer_replace_questions(event_id: int, body: QuestionsIn, user: User = Depends(require_role("organizer")),
                                db: Session = Depends(get_db)) -> dict:
    """Lưu toàn bộ danh sách theo thứ tự gửi. 400 sai dữ liệu · 409 xoá / đổi loại câu đã có người trả lời"""
    return ctrl.organizer_replace(event_id, body, user, db)


@router.get("/events/{slug}/questions")
def public_questions(slug: str, db: Session = Depends(get_db)) -> dict:
    """Câu hỏi hiển thị ở bước Bảng câu hỏi (sự kiện công khai)"""
    return ctrl.public_list(slug, db)
