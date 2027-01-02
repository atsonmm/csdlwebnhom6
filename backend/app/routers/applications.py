"""API hồ sơ đăng ký Ban tổ chức: khách gửi / xem hồ sơ của mình, Admin duyệt
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/applications_controller.py"""
from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.controllers import applications_controller as ctrl
from app.middlewares.auth import require_role, require_user
from app.models.users import User
from app.schemas.applications import ApplicationIn, DecideApplicationIn

router = APIRouter(tags=["Đăng ký Ban tổ chức"])
ADMIN = require_role("admin")


@router.post("/organizer/register", status_code=201)
def organizer_register(body: ApplicationIn, tasks: BackgroundTasks, user: User = Depends(require_user),
                       db: Session = Depends(get_db)) -> dict:
    """Khách gửi hồ sơ đăng ký Ban tổ chức → chờ sàn duyệt (vai trò tài khoản CHƯA đổi)"""
    return ctrl.submit(body, user, db, tasks)


@router.get("/organizer/application")
def organizer_application(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Hồ sơ mới nhất của chính mình: pending / approved / rejected (kèm lý do); null = chưa gửi"""
    return ctrl.mine(user, db)


@router.put("/organizer/application")
def organizer_update_application(body: ApplicationIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Sửa hồ sơ của mình khi còn chờ duyệt (body như lúc gửi); 409 nếu sàn đã xử lý"""
    return ctrl.update(body, user, db)


@router.get("/admin/organizer-applications")
def admin_applications(status: str = "pending", q: str = "", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Hồ sơ đăng ký theo trạng thái, kèm tài khoản gửi, số lần gửi và các điểm cần xem kỹ"""
    return ctrl.admin_list(status, q, db)


@router.post("/admin/organizer-applications/{application_id}/decide")
def admin_decide_application(application_id: str, body: DecideApplicationIn, tasks: BackgroundTasks, admin: User = Depends(ADMIN),
                             db: Session = Depends(get_db)) -> dict:
    """Duyệt (approve) hoặc trả lại (reject, lý do 5–300 ký tự); chỉ xử lý được hồ sơ đang chờ. version: bản đang xem, 409 nếu khách vừa sửa"""
    return ctrl.decide(application_id, body, admin, db, tasks)
