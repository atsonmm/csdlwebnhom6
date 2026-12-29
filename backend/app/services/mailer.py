"""Gửi email qua SMTP (Gmail, Brevo, Mailtrap…). Thông tin đăng nhập chỉ đọc từ biến môi trường SMTP_*, không ghi vào mã hay log."""
import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config.settings import settings

log = logging.getLogger("ticketnhip.mail")
TIMEOUT = 15  # giây


def configured() -> bool:
    return bool(settings.smtp_host and (settings.smtp_from or settings.smtp_user))


def deliver(to: str, subject: str, body: str) -> None:
    """Gửi một email chữ thường; lỗi thì ném ra (app/check_mail.py dùng để báo rõ nguyên nhân)"""
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = subject, settings.smtp_from or settings.smtp_user, to
    msg.set_content(body)
    tls = ssl.create_default_context()
    if settings.smtp_port == 465:
        server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT, context=tls)
    else:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT)
    with server:
        if settings.smtp_port != 465:
            server.starttls(context=tls)  # máy chủ không hỗ trợ TLS → lỗi, không gửi mật khẩu dạng chữ thường
        if settings.smtp_user:
            server.login(settings.smtp_user, settings.smtp_password.get_secret_value())
        server.send_message(msg)


def send(to: str, subject: str, body: str) -> bool:
    """Như deliver, nhưng lỗi → ghi loại lỗi ra log, trả False (không ném: hàm chạy nền, sau khi đã trả lời khách)"""
    try:
        deliver(to, subject, body)
    except (OSError, smtplib.SMTPException, ValueError) as e:  # ValueError: địa chỉ có ký tự xuống dòng
        log.error("Không gửi được email: %s", type(e).__name__)  # không ghi nội dung: có liên kết đặt lại mật khẩu
        return False
    return True


def send_password_reset(to: str, name: str, url: str, minutes: int) -> bool:
    return send(to, "Đặt lại mật khẩu TicketNow", f"""Chào {name},

Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu TicketNow. Mở liên kết dưới đây để đặt mật khẩu mới:

{url}

Liên kết có hiệu lực {minutes} phút và chỉ dùng được một lần.
Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu của bạn không thay đổi.
""")
