"""Mã xác nhận 6 số gửi tới email trước khi tạo tài khoản: chứng minh người đăng ký thật sự đọc được hộp thư đó.

Cùng đường dẫn /auth/register, gọi hai lần: không kèm `code` → send(); kèm `code` → claim() rồi use() trong transaction tạo tài khoản."""
import hashlib
import hmac
import logging
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.middlewares.ratelimit import signup_code_quota
from app.models.signup_codes import SignupCode
from app.services import mailer, notify
from app.services.money_codes import DEAD, MAX_TRIES, RESEND, SEND_FAILED, TTL, new_code

log = logging.getLogger(__name__)


def _sha(email: str, code: str) -> str:
    return hashlib.sha256(f"{email}\x1f{code}".encode()).hexdigest()


def send(db: Session, email: str) -> dict:
    """Lưu mã mới rồi gửi email NGAY trong yêu cầu, để báo được lỗi gửi"""
    ready = mailer.configured()
    if not ready and settings.env != "dev":
        log.error("[MÃ ĐĂNG KÝ] Chưa cấu hình SMTP_HOST: không gửi được email")
        raise HTTPException(503, SEND_FAILED)
    now = datetime.now(timezone.utc)
    last = db.scalar(select(SignupCode.created_at).where(SignupCode.email == email))
    if last is not None and last > now - RESEND:
        wait = int((last + RESEND - now).total_seconds()) + 1
        raise HTTPException(429, f"Vui lòng chờ {wait} giây rồi lấy mã mới")
    signup_code_quota.hit(email)
    db.execute(delete(SignupCode).where(SignupCode.expires_at < now))  # người bỏ dở đăng ký không để lại rác
    code = new_code()
    values = {"code_hash": _sha(email, code), "attempts": 0, "created_at": now, "expires_at": now + TTL}
    db.execute(insert(SignupCode).values(email=email, **values).on_conflict_do_update(index_elements=["email"], set_=values))
    db.commit()  # trả kết nối CSDL trước khi gửi email
    if ready and not mailer.send_all(notify.signup_code(email, code, int(TTL.total_seconds() // 60))):
        db.execute(delete(SignupCode).where(SignupCode.email == email, SignupCode.code_hash == values["code_hash"]))
        db.commit()
        raise HTTPException(503, SEND_FAILED)
    out = {"email": email, "expiresIn": int(TTL.total_seconds()), "resendIn": int(RESEND.total_seconds())}
    return out if ready else out | {"devCode": code}


def claim(db: Session, email: str, code: str) -> str:
    """Trừ một lượt thử rồi mới so mã. Lượt thử được commit NGAY nên gọi song song cũng không được thử thêm → bản băm của mã đúng"""
    row = db.execute(
        update(SignupCode)
        .where(SignupCode.email == email, SignupCode.expires_at > func.now(), SignupCode.attempts < MAX_TRIES)
        .values(attempts=SignupCode.attempts + 1).returning(SignupCode.code_hash, SignupCode.attempts)).first()
    db.commit()
    if row is None:
        raise HTTPException(400, DEAD)
    given = _sha(email, code)
    if not hmac.compare_digest(row.code_hash, given):
        left = MAX_TRIES - row.attempts
        raise HTTPException(400, f"Mã xác nhận không đúng, còn {left} lần thử" if left else DEAD)
    return given


def use(db: Session, email: str, code_hash: str) -> None:
    """Xoá mã trong CÙNG transaction tạo tài khoản: hai yêu cầu cùng một mã thì chỉ một bên xoá được"""
    if db.scalar(delete(SignupCode).where(SignupCode.email == email, SignupCode.code_hash == code_hash).returning(SignupCode.email)) is None:
        raise HTTPException(400, DEAD)
