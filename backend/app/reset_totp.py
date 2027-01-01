"""Tắt xác thực 2 lớp khi Quản trị mất điện thoại. Chạy trên máy chủ: python -m app.reset_totp <email>"""
import sys

from sqlalchemy import delete, select

from app.config.database import SessionLocal
from app.models.users import User, UserSession
from app.services import admin_tools


def main(email: str) -> int:
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email.strip().lower()))
        if user is None or user.totp_secret is None:
            print("Không có tài khoản này hoặc tài khoản chưa cài xác thực 2 lớp")
            return 1
        user.totp_secret = user.totp_enabled_at = user.totp_last_step = None
        db.execute(delete(UserSession).where(UserSession.user_id == user.id))
        admin_tools.log(db, user, "totp_disable", "user", user.id, "Tắt xác thực 2 lớp bằng lệnh trên máy chủ")
        db.commit()
    print("Đã tắt xác thực 2 lớp và đăng xuất mọi thiết bị. Hãy đăng nhập rồi bật lại")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Cách dùng: python -m app.reset_totp <email>")
    sys.exit(main(sys.argv[1]))
