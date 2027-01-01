"""Mã xác nhận 6 số gửi qua email trước mỗi thao tác tiền: rút tiền (Ban tổ chức, người bán lại vé), đổi tài khoản nhận tiền.

Cùng một đường dẫn, gọi hai lần:
1. Không kèm `code`: chạy thử thao tác để kiểm mọi điều kiện, HUỶ kết quả, rồi gửi mã → 202 {codeSent}.
2. Kèm `code`: đúng mã mới chạy thật. Mã gắn với đúng số tiền + tài khoản nhận của lần 1, đổi một trong hai là phải lấy mã mới.
"""
import hashlib
import hmac
import logging
import secrets
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Any, NamedTuple

from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.middlewares.ratelimit import money_code_quota
from app.models.money_codes import MoneyCode
from app.models.users import User
from app.services import mailer, notify
from app.utils.validators import as_str

log = logging.getLogger(__name__)
TTL = timedelta(minutes=10)
RESEND = timedelta(seconds=30)
MAX_TRIES = 5
VERIFY = "verify_email"
NO_EMAIL = "Tài khoản chưa có email để nhận mã xác nhận. Hãy thêm email ở Trang cá nhân rồi quay lại"
SEND_FAILED = "Không gửi được email chứa mã xác nhận. Vui lòng thử lại sau ít phút"
DEAD = "Mã đã hết hạn hoặc bị nhập sai quá nhiều lần. Hãy bấm gửi lại mã"
CHANGED = "Số tiền hoặc tài khoản nhận đã khác lúc gửi mã. Hãy bấm gửi lại mã"


class Done(NamedTuple):
    """Kết quả thao tác (chưa commit): result trả cho web, bank + amount để gắn mã và ghi trong email"""

    result: dict
    bank_name: str
    account_no: str
    holder: str
    amount: int | None = None


def new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _sha(*parts: Any) -> str:
    return hashlib.sha256("\x1f".join(str(p) for p in parts).encode()).hexdigest()


def _masked(email: str) -> str:
    name, _, domain = email.partition("@")
    return f"{name[:2]}***@{domain}"


def _claim(db: Session, user_id: int, purpose: str, code: str) -> str:
    """Trừ một lượt thử rồi mới so mã. Lượt thử được commit NGAY nên thao tác lỗi / gọi song song cũng không được thử thêm"""
    row = db.execute(
        update(MoneyCode)
        .where(MoneyCode.user_id == user_id, MoneyCode.purpose == purpose, MoneyCode.expires_at > func.now(),
               MoneyCode.attempts < MAX_TRIES)
        .values(attempts=MoneyCode.attempts + 1).returning(MoneyCode.code_hash, MoneyCode.attempts)).first()
    db.commit()
    if row is None:
        raise HTTPException(400, DEAD)
    given = _sha(user_id, purpose, code)
    if not hmac.compare_digest(row.code_hash, given):
        left = MAX_TRIES - row.attempts
        raise HTTPException(400, f"Mã xác nhận không đúng, còn {left} lần thử" if left else DEAD)
    return given


def _use(db: Session, user_id: int, purpose: str, code_hash: str, payload: str) -> None:
    """Xoá mã trong CÙNG transaction với thao tác: hai yêu cầu cùng một mã thì chỉ một bên xoá được"""
    saved = db.scalar(delete(MoneyCode).where(MoneyCode.user_id == user_id, MoneyCode.purpose == purpose,
                                              MoneyCode.code_hash == code_hash).returning(MoneyCode.payload_hash))
    if saved is None:
        raise HTTPException(400, DEAD)
    if not hmac.compare_digest(saved, payload):
        raise HTTPException(400, CHANGED)


def _send(db: Session, user_id: int, email: str | None, purpose: str, payload: str, compose: Callable[[str, int], list[EmailMessage]]) -> dict:
    """compose(mã, số phút còn hạn) → email chứa mã"""
    if not email:
        raise HTTPException(409, NO_EMAIL)
    ready = mailer.configured()
    if not ready and settings.env != "dev":
        log.error("[MÃ XÁC NHẬN] Chưa cấu hình SMTP_HOST: không gửi được email")
        raise HTTPException(503, SEND_FAILED)
    now = datetime.now(timezone.utc)
    last = db.scalar(select(MoneyCode.created_at).where(MoneyCode.user_id == user_id, MoneyCode.purpose == purpose))
    if last is not None and last > now - RESEND:
        wait = int((last + RESEND - now).total_seconds()) + 1
        raise HTTPException(429, f"Vui lòng chờ {wait} giây rồi lấy mã mới")
    money_code_quota.hit(f"{purpose}|{user_id}" if purpose == VERIFY else str(user_id))  # xác minh email không ăn vào lượt rút tiền
    code = new_code()
    values = {"code_hash": _sha(user_id, purpose, code), "payload_hash": payload, "attempts": 0, "created_at": now, "expires_at": now + TTL}
    db.execute(insert(MoneyCode).values(user_id=user_id, purpose=purpose, **values)
               .on_conflict_do_update(index_elements=["user_id", "purpose"], set_=values))
    db.commit()  # trả kết nối CSDL trước khi gửi email
    minutes = int(TTL.total_seconds() // 60)
    if ready and not mailer.send_all(compose(code, minutes)):
        db.execute(delete(MoneyCode).where(MoneyCode.user_id == user_id, MoneyCode.purpose == purpose,
                                           MoneyCode.code_hash == values["code_hash"]))
        db.commit()
        raise HTTPException(503, SEND_FAILED)
    out = {"email": _masked(email), "expiresIn": int(TTL.total_seconds()), "resendIn": int(RESEND.total_seconds())}
    return out if ready else out | {"devCode": code}


def guard(db: Session, user: User, purpose: str, code: Any, action: Callable[[], Done]) -> tuple[dict, bool]:
    """→ (kết quả, True) khi đã làm thật và commit; ({"codeSent": …}, False) khi mới gửi mã"""
    user_id, email = user.id, user.email
    given = "".join(as_str(code).split())
    code_hash = _claim(db, user_id, purpose, given) if given else ""
    try:
        done = action()
        payload = _sha(done.bank_name, done.account_no, done.holder, done.amount)
        if code_hash:
            _use(db, user_id, purpose, code_hash, payload)
            db.commit()
            return done.result, True
        db.rollback()  # lần này chỉ kiểm điều kiện
        return {"codeSent": _send(
        db, user_id, email, purpose, payload,
        lambda c, minutes: notify.money_code(email, purpose, c, minutes, done.bank_name, done.account_no, done.holder, done.amount))}, False
    except Exception:
        db.rollback()
        raise


def verify_email(db: Session, user: User, code: Any) -> dict | None:
    """POST /auth/verify-email. Không kèm mã: gửi mã, trả {codeSent}. Kèm mã đúng: đánh dấu đã xác minh, trả None.
    Mã gắn với đúng địa chỉ đã gửi: đổi email giữa chừng thì mã cũ không xác minh được địa chỉ mới"""
    user_id, email = user.id, user.email
    if user.email_verified_at is not None:
        raise HTTPException(409, "Email của bạn đã được xác minh")
    given = "".join(as_str(code).split())
    if not given:
        return {"codeSent": _send(db, user_id, email, VERIFY, _sha(email), lambda c, minutes: notify.verify_code(email, c, minutes))}
    code_hash = _claim(db, user_id, VERIFY, given)
    now_email = db.scalar(select(User.email).where(User.id == user_id).with_for_update())
    try:
        _use(db, user_id, VERIFY, code_hash, _sha(now_email))
    except HTTPException:
        db.rollback()
        raise HTTPException(400, DEAD) from None
    db.execute(update(User).where(User.id == user_id).values(email_verified_at=func.now()))
    db.commit()
    return None
