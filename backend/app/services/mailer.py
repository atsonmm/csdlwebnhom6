"""Gửi email qua SMTP (Gmail, Brevo, Mailtrap…). Thông tin đăng nhập chỉ đọc từ biến môi trường SMTP_*, không ghi vào mã hay log."""
import logging
import smtplib
import ssl
from collections.abc import Iterator
from contextlib import contextmanager
from email.message import EmailMessage

from app.config.settings import settings
from app.services import mail_layout

log = logging.getLogger("ticketnhip.mail")
TIMEOUT = 15  # giây


def configured() -> bool:
    return bool(settings.smtp_host and (settings.smtp_from or settings.smtp_user))


def compose(to: str, subject: str, body: str, html: str | None = None, images: dict[str, bytes] | None = None) -> EmailMessage:
    """Dựng một email: bản chữ thường, kèm bản HTML nếu có. images: {cid: PNG} — ảnh nhúng, HTML gọi bằng src="cid:..." """
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = subject, settings.smtp_from or settings.smtp_user, to
    msg.set_content(body)
    if html is not None:
        msg.add_alternative(html, subtype="html")
        part = msg.get_payload()[1]
        for cid, png in (images or {}).items():
            part.add_related(png, "image", "png", cid=f"<{cid}>")
    return msg


@contextmanager
def _connect() -> Iterator[smtplib.SMTP]:
    """Kết nối đã bật TLS và đăng nhập"""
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
        yield server


def deliver(to: str, subject: str, body: str, html: str | None = None, images: dict[str, bytes] | None = None) -> None:
    """Gửi một email; lỗi thì ném ra (app/check_mail.py dùng để báo rõ nguyên nhân)"""
    msg = compose(to, subject, body, html, images)
    with _connect() as server:
        server.send_message(msg)


def send_all(messages: list[EmailMessage]) -> int:
    """Gửi nhiều email trong MỘT kết nối → số email đã gửi. Một địa chỉ bị từ chối không chặn các email còn lại. Không ném lỗi (chạy nền)."""
    sent = 0
    try:
        with _connect() as server:
            for msg in messages:
                try:
                    server.send_message(msg)
                    sent += 1
                except smtplib.SMTPServerDisconnected:
                    raise
                except (smtplib.SMTPException, ValueError) as e:
                    log.error("Không gửi được email: %s", type(e).__name__)
    except (OSError, smtplib.SMTPException) as e:
        log.error("Dừng gửi email (%s): đã gửi %d/%d", type(e).__name__, sent, len(messages))
    return sent


def send(to: str, subject: str, body: str, html: str | None = None, images: dict[str, bytes] | None = None) -> bool:
    """Như deliver, nhưng lỗi → ghi loại lỗi ra log, trả False (không ném: hàm chạy nền, sau khi đã trả lời khách)"""
    try:
        deliver(to, subject, body, html, images)
    except (OSError, smtplib.SMTPException, ValueError) as e:  # ValueError: địa chỉ có ký tự xuống dòng
        log.error("Không gửi được email: %s", type(e).__name__)  # không ghi nội dung: có liên kết đặt lại mật khẩu
        return False
    return True


def send_password_reset(to: str, name: str, url: str, minutes: int) -> bool:
    subject = "Đặt lại mật khẩu TicketNow"
    note = (f"Liên kết có hiệu lực {minutes} phút và chỉ dùng được một lần. "
            "Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu của bạn không thay đổi.")
    html = mail_layout.render(subject, f"Chào {name}, bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu TicketNow. Bấm nút dưới đây để đặt mật khẩu mới.",
                              button=("Đặt mật khẩu mới", url), note=note, home=settings.public_url.rstrip("/"))
    return send(to, subject, f"""Chào {name},

Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu TicketNow. Mở liên kết dưới đây để đặt mật khẩu mới:

{url}

{note}
""", html, {mail_layout.LOGO_CID: mail_layout.logo_png()})
