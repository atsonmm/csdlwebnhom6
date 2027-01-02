"""Kiểm tra dữ liệu tài khoản — cùng quy tắc và câu báo lỗi với server/auth.js của bản Node"""
import re
import unicodedata
from typing import Any

from fastapi import HTTPException

from app.utils.common_passwords import is_common
from app.utils.textnorm import clean_text, one_line

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
# Dùng khi NHẬN email mới (đăng ký, đổi email). EMAIL_RE lỏng hơn, giữ cho đăng nhập để tài khoản cũ vẫn vào được
NEW_EMAIL_RE = re.compile(r"(?=.{1,64}@)[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}")
PHONE_RE = re.compile(r"^0(3|5|7|8|9)[0-9]{8}$")
EMAIL_MAX = 254
PASSWORD_MIN, PASSWORD_MAX = 8, 128


def as_str(v: Any) -> str:
    """Mọi ô chữ người dùng nhập đi qua đây: không phải chuỗi → rỗng; bỏ ký tự tàng hình / hỏng (textnorm.clean_text)"""
    return clean_text(v) if isinstance(v, str) else ""


def raw_str(v: Any) -> str:
    """Mật khẩu, token: giữ NGUYÊN từng ký tự (lọc đi thì mật khẩu cũ có ký tự lạ sẽ không đăng nhập được)"""
    return v if isinstance(v, str) else ""


def normalize_phone(v: Any) -> str:
    """"+84 912.345.678" → "0912345678" """
    return re.sub(r"^\+84", "0", re.sub(r"[\s.-]", "", as_str(v)))


def is_email(v: Any) -> bool:
    return bool(EMAIL_RE.match(as_str(v).strip()))


def new_email(v: Any) -> str | None:
    """Email mới, chữ thường; sai dạng (dấu chấm liền nhau, ký tự lạ, tên miền hỏng…) → None"""
    s = as_str(v).strip().lower()
    return s if len(s) <= EMAIL_MAX and NEW_EMAIL_RE.fullmatch(s) else None


BAD_NAME = "Vui lòng nhập họ và tên (2–80 ký tự)"
BAD_PERSON = "Họ và tên chỉ gồm chữ cái, không có số hay ký hiệu"


def person_name(v: Any) -> str | None:
    """Tên người: chữ cái mọi ngôn ngữ, dấu cách và . ' ’ -; có ít nhất 2 chữ cái. Số, emoji, ký hiệu → None"""
    s = one_line(as_str(v))
    letters = sum(ch.isalpha() for ch in s)
    ok = 2 <= len(s) <= 80 and letters >= 2 and all(ch in " .'’-" or unicodedata.category(ch)[0] in "LM" for ch in s)
    return s if ok else None


def person_error(v: Any, blank: str = BAD_NAME) -> str:
    """Câu báo khi person_name trả None: thiếu / quá dài khác với nhập ký tự lạ"""
    return BAD_PERSON if 2 <= len(one_line(as_str(v))) <= 80 else blank


def is_phone(v: Any) -> bool:
    return bool(PHONE_RE.match(normalize_phone(v)))


def parse_identifier(v: Any) -> dict | None:
    """Email (chữ thường) hoặc số điện thoại (chuẩn hoá về 0xxxxxxxxx); sai định dạng → None"""
    s = as_str(v).strip()
    if "@" in s:
        email = s.lower()
        return {"email": email} if EMAIL_RE.match(email) and len(email) <= EMAIL_MAX else None
    phone = normalize_phone(s)
    return {"phone": phone} if PHONE_RE.match(phone) else None


def check_password(pw: str) -> None:
    if len(pw) < PASSWORD_MIN:
        raise HTTPException(400, f"Mật khẩu tối thiểu {PASSWORD_MIN} ký tự")
    if len(pw) > PASSWORD_MAX:
        raise HTTPException(400, f"Mật khẩu tối đa {PASSWORD_MAX} ký tự")
    if is_common(pw):
        raise HTTPException(400, "Mật khẩu này quá phổ biến, dễ bị đoán. Hãy chọn mật khẩu khác")


def check_new_password(pw: str) -> None:
    """Đổi mật khẩu: thêm chữ hoa, số, ký tự đặc biệt. Cùng quy tắc với PASSWORD_RULES ở frontend/src/components/auth/fields.jsx"""
    if len(pw) >= PASSWORD_MIN:
        missing = [name for name, ok in (
            ("1 chữ in hoa", any(c.isupper() for c in pw)),
            ("1 chữ số", any(c in "0123456789" for c in pw)),
            ("1 ký tự đặc biệt", any(not c.isalnum() and not c.isspace() for c in pw)),
        ) if not ok]
        if missing:
            raise HTTPException(400, f"Mật khẩu mới cần có ít nhất {', '.join(missing)}")
    check_password(pw)
