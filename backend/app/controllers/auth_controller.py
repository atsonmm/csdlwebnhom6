"""Controller — xử lý request/response cho routers/auth.py: API tài khoản — giống /api/auth/* của server Node (đường dẫn, JSON, mã lỗi, câu báo lỗi)"""
import logging
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import BackgroundTasks, HTTPException, Request, Response
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.middlewares.auth import create_session, destroy_session, new_token, public_user, sha256_hex
from app.config.settings import settings
from app.middlewares.errors import BAD_INPUT
from app.models.users import PasswordReset, User, UserSession
from app.middlewares.ratelimit import LoginLimiter
from app.services import google_auth, mailer, notify, signup_codes, totp
from app.utils.security import NO_PASSWORD, hash_password, verify_password
from app.utils.validators import as_str, check_new_password, is_phone, new_email, parse_identifier, person_error, person_name, raw_str
from app.schemas.auth import RegisterIn, LoginIn, GoogleIn, ForgotIn, ResetIn


BAD_IDENTIFIER = "Email hoặc số điện thoại không hợp lệ"

BAD_EMAIL = "Email không hợp lệ"

NEED_EMAIL = "Vui lòng đăng ký bằng email. TicketNow chưa gửi được mã xác nhận tới số điện thoại"

DUP_EMAIL = "Email này đã được đăng ký"

def find_user(db: Session, ident: dict) -> User | None:
    if "email" in ident:
        return db.scalar(select(User).where(User.email == ident["email"]))
    return db.scalar(select(User).where(User.phone == ident["phone"]))

MISSING_LOGIN = "Vui lòng nhập email/số điện thoại và mật khẩu"

LOCKED = "Tài khoản của bạn đã bị khoá. Vui lòng liên hệ quản trị sàn."
BAD_CREDENTIALS = "Email/số điện thoại hoặc mật khẩu không đúng"

DUMMY_HASH = hash_password(secrets.token_hex(12))

RESET_TTL = timedelta(minutes=15)

RESET_INVALID = "Liên kết đặt lại mật khẩu đã hết hạn hoặc không hợp lệ"

log = logging.getLogger("ticketnhip.auth")


def me(user: User | None) -> dict:
    # GET /me
    return {"user": public_user(user)}


def register(body: RegisterIn, response: Response, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /register
    if "\0" in as_str(body.name):
        raise HTTPException(400, BAD_INPUT)
    name = person_name(body.name)
    if name is None:
        raise HTTPException(400, person_error(body.name))
    email = new_email(body.identifier)
    if email is None:
        raise HTTPException(400, NEED_EMAIL if is_phone(body.identifier) else BAD_EMAIL)
    password = raw_str(body.password)
    check_new_password(password)
    if find_user(db, {"email": email}):
        raise HTTPException(409, DUP_EMAIL)
    code = "".join(as_str(body.code).split())
    if not code:
        response.status_code = 202
        return {"codeSent": signup_codes.send(db, email)}

    code_hash = signup_codes.claim(db, email, code)
    signup_codes.use(db, email, code_hash)
    user = User(name=name, email=email, password_hash=hash_password(password),
                email_verified_at=datetime.now(timezone.utc))  # vừa nhập đúng mã gửi tới hộp thư này
    db.add(user)
    try:
        db.flush()
    except IntegrityError:  # hai yêu cầu đăng ký cùng lúc
        db.rollback()
        raise HTTPException(409, DUP_EMAIL) from None
    create_session(db, response, user.id)
    db.commit()
    result = {"user": public_user(user), "mailed": mailer.configured()}
    notify.welcome(tasks, db, user.email)
    return result


def logout(request: Request, response: Response, db: Session) -> dict:
    # POST /logout
    destroy_session(db, request, response)
    db.commit()
    return {"ok": True}


def login(body: LoginIn, request: Request, response: Response, db: Session, limiter: LoginLimiter) -> dict:
    # POST /login
    ident = parse_identifier(body.identifier)
    password = raw_str(body.password)
    if ident is None or not password:
        raise HTTPException(400, MISSING_LOGIN)

    client_ip = request.client.host if request.client else "?"
    key = f"{client_ip}|{ident.get('email') or ident.get('phone')}"
    limiter.check(key)

    user = find_user(db, ident)
    # chưa có mật khẩu (tạo bằng Google) cũng băm thử, để thời gian trả lời không lộ loại tài khoản
    ok = verify_password(password, (user.password_hash if user else None) or DUMMY_HASH)
    if user is None or not ok:
        limiter.fail(key)
        raise HTTPException(401, BAD_CREDENTIALS)
    if user.locked_at is not None:
        limiter.clear(key)
        raise HTTPException(403, LOCKED)
    if _need_otp(db, user, body.otp, key, limiter):
        response.status_code = 202
        return OTP_REQUIRED
    limiter.clear(key)
    create_session(db, response, user.id)
    db.commit()
    return {"user": public_user(user)}


OTP_REQUIRED = {"otpRequired": True}


def _need_otp(db: Session, user: User, raw_otp: object, key: str, limiter: LoginLimiter) -> bool:
    """Tài khoản bật xác thực 2 lớp: chưa gửi mã → True (hỏi mã); mã sai → 401, tính vào số lần đăng nhập sai"""
    if user.totp_enabled_at is None:
        return False
    otp = totp.clean_otp(raw_otp)
    if not otp:
        return True
    if not totp.use_code(db, user, otp):
        limiter.fail(key)
        raise HTTPException(401, totp.BAD_OTP)
    return False


NEED_LINK = "Email này đã có tài khoản. Nhập mật khẩu của tài khoản để liên kết với Google."
WRONG_PASSWORD = "Mật khẩu không đúng"
OTHER_GOOGLE = "Email này đã liên kết với một tài khoản Google khác"
TRY_AGAIN = "Hệ thống đang bận, vui lòng thử lại"


def config() -> dict:
    # GET /config
    return {"googleClientId": settings.google_client_id or None}


def google(body: GoogleIn, request: Request, response: Response, db: Session, limiter: LoginLimiter,
           tasks: BackgroundTasks) -> dict:
    # POST /google
    info = google_auth.verify(raw_str(body.credential))
    user = db.scalar(select(User).where(User.google_sub == info["sub"]))
    created = False
    if user is None:
        ident = parse_identifier(info["email"])
        if ident is None or "email" not in ident:
            raise HTTPException(400, BAD_IDENTIFIER)
        user = find_user(db, ident)
        if user is not None:
            _link_google(user, info["sub"], raw_str(body.password), request, limiter)
        else:
            name = " ".join(info["name"].split())[:80]
            user = User(name=name if len(name) >= 2 else ident["email"].split("@")[0][:80].ljust(2, "_"), email=ident["email"],
                        google_sub=info["sub"], password_hash=NO_PASSWORD,
                        email_verified_at=datetime.now(timezone.utc))  # muốn có mật khẩu thì dùng "Quên mật khẩu"
            db.add(user)
            created = True
    if user.locked_at is not None:
        raise HTTPException(403, LOCKED)
    try:
        db.flush()
    except IntegrityError:  # hai yêu cầu đầu tiên của cùng một người chạy song song
        db.rollback()
        raise HTTPException(503, TRY_AGAIN) from None
    if user.totp_enabled_at is not None:
        key = f"{request.client.host if request.client else '?'}|{user.email or user.phone}"
        limiter.check(key)
        if _need_otp(db, user, body.otp, key, limiter):
            db.rollback()  # chưa qua lớp thứ hai thì chưa lưu gì, kể cả việc liên kết Google
            response.status_code = 202
            return OTP_REQUIRED
        limiter.clear(key)
    create_session(db, response, user.id)
    db.commit()
    result = {"user": public_user(user), "mailed": created and mailer.configured()}
    if created:
        notify.welcome(tasks, db, user.email)
    return result


def _link_google(user: User, sub: str, password: str, request: Request, limiter: LoginLimiter) -> None:
    """Email đã có tài khoản: phải nhập đúng mật khẩu mới liên kết. Tài khoản tạo trước migration 0035 chưa được xác minh email, nên nếu tự liên kết thì
    kẻ đăng ký trước bằng email của người khác sẽ dùng chung được tài khoản với chủ email thật."""
    if user.google_sub is not None:
        raise HTTPException(403, OTHER_GOOGLE)
    if not password:
        raise HTTPException(409, NEED_LINK)
    key = f"{request.client.host if request.client else '?'}|{user.email}"  # chung bộ đếm với đăng nhập mật khẩu
    limiter.check(key)
    if not verify_password(password, user.password_hash):
        limiter.fail(key)
        raise HTTPException(401, WRONG_PASSWORD)
    if user.totp_enabled_at is None:  # có lớp thứ hai: chỉ xoá bộ đếm sau khi mã cũng đúng
        limiter.clear(key)
    user.google_sub = sub
    user.email_verified_at = user.email_verified_at or datetime.now(timezone.utc)


def forgot(body: ForgotIn, request: Request, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /forgot
    ident = parse_identifier(body.identifier)
    if ident is None:
        raise HTTPException(400, BAD_IDENTIFIER)
    out: dict = {"ok": True}
    user = find_user(db, ident)
    if user is not None:
        token = new_token()
        db.add(PasswordReset(token_hash=sha256_hex(token), user_id=user.id,
                             expires_at=datetime.now(timezone.utc) + RESET_TTL))
        db.commit()
        url = f"{(settings.public_url or str(request.base_url)).rstrip('/')}/?reset={token}"
        # KHÔNG ghi liên kết ra log: ai đọc được log sẽ chiếm được tài khoản
        if mailer.configured():
            if settings.env == "prod" and not settings.public_url:
                log.error("[ĐẶT LẠI MẬT KHẨU] Chưa đặt PUBLIC_URL: không gửi email, vì liên kết sẽ lấy theo header Host giả mạo được")
            elif user.email:  # gửi nền: khách không phải chờ, thời gian trả lời cũng không lộ tài khoản có tồn tại
                tasks.add_task(mailer.send_password_reset, user.email, user.name, url, int(RESET_TTL.total_seconds() // 60))
            else:
                log.warning("[ĐẶT LẠI MẬT KHẨU] Tài khoản %s chỉ có số điện thoại, chưa có dịch vụ SMS", user.id)
        elif settings.env == "dev":
            out["devResetUrl"] = url
        else:
            log.error("[ĐẶT LẠI MẬT KHẨU] Chưa cấu hình SMTP_HOST: không gửi được email")
    # Luôn trả cùng một dạng để không lộ tài khoản nào tồn tại
    return out


def reset(body: ResetIn, response: Response, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /reset
    token = raw_str(body.token)
    token_hash = sha256_hex(token) if token else None
    now = datetime.now(timezone.utc)
    row = db.get(PasswordReset, token_hash) if token_hash else None
    if row is None or row.used or row.expires_at <= now:
        raise HTTPException(400, RESET_INVALID)
    password = raw_str(body.password)
    check_new_password(password)  # mật khẩu sai quy tắc → token vẫn còn dùng được

    # Giành token NGUYÊN TỬ: chỉ một yêu cầu đổi được used false → true,
    # các yêu cầu song song khác nhận None → 400 (liên kết chỉ dùng 1 lần)
    user_id = db.scalar(
        update(PasswordReset)
        .where(PasswordReset.token_hash == token_hash, PasswordReset.used.is_(False), PasswordReset.expires_at > now)
        .values(used=True)
        .returning(PasswordReset.user_id)
    )
    if user_id is None:
        db.rollback()
        raise HTTPException(400, RESET_INVALID)

    # Cùng giao dịch: đổi mật khẩu, đăng xuất mọi thiết bị, tạo phiên mới
    user = db.get(User, user_id)
    user.password_hash = hash_password(password)
    if user.email:  # liên kết chỉ gửi tới email của tài khoản, mở được tức là đọc được hộp thư
        user.email_verified_at = user.email_verified_at or now
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))
    if user.totp_enabled_at is None:
        create_session(db, response, user.id)
        result = {"user": public_user(user)}
    else:  # ai chiếm được hộp thư cũng không vượt qua được lớp thứ hai: phải đăng nhập lại kèm mã
        result = {"user": None} | OTP_REQUIRED
    db.commit()
    notify.password_changed(tasks, db, user.email)
    return result
