"""Body request (Pydantic) của nhóm API auth — tách từ routers/auth.py"""
from typing import Any
from pydantic import BaseModel


class RegisterIn(BaseModel):
    """Nhận mọi kiểu rồi tự kiểm tra, để câu báo lỗi giống hệt bản Node"""

    name: Any = ""
    identifier: Any = ""
    password: Any = ""
    code: Any = ""  # mã 6 số gửi tới email; để trống = xin mã

class LoginIn(BaseModel):
    identifier: Any = ""
    password: Any = ""
    otp: Any = ""  # mã 6 số khi tài khoản bật xác thực 2 lớp; thiếu → 202 {otpRequired: true}

class GoogleIn(BaseModel):
    credential: Any = ""  # ID token từ nút Google
    password: Any = ""  # chỉ cần khi liên kết với tài khoản đã đăng ký bằng mật khẩu
    otp: Any = ""  # như LoginIn.otp

class ForgotIn(BaseModel):
    identifier: Any = ""

class ResetIn(BaseModel):
    token: Any = ""
    password: Any = ""
