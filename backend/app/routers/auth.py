"""API tài khoản — giống /api/auth/* của server Node (đường dẫn, JSON, mã lỗi, câu báo lỗi)
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/auth_controller.py"""
from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from sqlalchemy.orm import Session
from app.middlewares.auth import current_user
from app.config.database import get_db
from app.models.users import User
from app.middlewares.ratelimit import LoginLimiter, forgot_quota, get_login_limiter, login_quota, register_quota
from app.schemas.auth import RegisterIn, LoginIn, GoogleIn, ForgotIn, ResetIn
from app.controllers import auth_controller as ctrl

router = APIRouter(prefix="/auth", tags=["Tài khoản"])


@router.get("/me")
def me(user: User | None = Depends(current_user)) -> dict:
    return ctrl.me(user)


@router.post("/register", status_code=201, dependencies=[Depends(register_quota)])
def register(body: RegisterIn, response: Response, tasks: BackgroundTasks, db: Session = Depends(get_db)) -> dict:
    """Gọi hai lần: không kèm `code` → 202 {codeSent}, gửi mã tới email; kèm `code` đúng → 201, tạo tài khoản"""
    return ctrl.register(body, response, db, tasks)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> dict:
    return ctrl.logout(request, response, db)


@router.post("/login", dependencies=[Depends(login_quota)])
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db),
          limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    return ctrl.login(body, request, response, db, limiter)


@router.get("/config")
def config() -> dict:
    """Cấu hình công khai cho hộp đăng nhập: googleClientId = null → không hiện nút Google"""
    return ctrl.config()


@router.post("/google", dependencies=[Depends(login_quota)])
def google(body: GoogleIn, request: Request, response: Response, tasks: BackgroundTasks, db: Session = Depends(get_db),
           limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    """Đăng nhập / đăng ký bằng Google. 409 = email đã có tài khoản mật khẩu: gửi lại kèm `password` để liên kết"""
    return ctrl.google(body, request, response, db, limiter, tasks)


@router.post("/forgot", dependencies=[Depends(forgot_quota)])
def forgot(body: ForgotIn, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)) -> dict:
    return ctrl.forgot(body, request, db, tasks)


@router.post("/reset")
def reset(body: ResetIn, response: Response, tasks: BackgroundTasks, db: Session = Depends(get_db)) -> dict:
    return ctrl.reset(body, response, db, tasks)
