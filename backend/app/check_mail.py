"""Gửi một email thử để kiểm tra cấu hình SMTP_* và PUBLIC_URL (chức năng "Quên mật khẩu").

    python -m app.check_mail --to ban@gmail.com

Không bao giờ in SMTP_PASSWORD. Mã thoát: 0 = đã gửi, 1 = thiếu cấu hình hoặc gửi lỗi.
"""
import argparse
import smtplib
import sys

from app.config.settings import settings
from app.services import mail_layout, mailer


def problems() -> list[str]:
    """Các biến còn thiếu khiến "Quên mật khẩu" không gửi được email"""
    out = []
    if not settings.smtp_host:
        out.append("SMTP_HOST đang trống (Gmail: smtp.gmail.com)")
    if not (settings.smtp_from or settings.smtp_user):
        out.append("SMTP_USER đang trống (địa chỉ email dùng để gửi)")
    if settings.smtp_user and not settings.smtp_password.get_secret_value():
        out.append("SMTP_PASSWORD đang trống (Gmail: mật khẩu ứng dụng 16 ký tự)")
    if settings.env == "prod" and not settings.public_url:
        out.append("PUBLIC_URL đang trống (địa chỉ web, vd. https://ten.duckdns.org)")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Gửi email thử để kiểm tra cấu hình SMTP")
    ap.add_argument("--to", required=True, help="địa chỉ nhận email thử")
    args = ap.parse_args(argv)

    missing = problems()
    if missing:
        print("Chưa đủ cấu hình trong .env:\n- " + "\n- ".join(missing))
        return 1
    title, text = "Email thử từ TicketNow", "Cấu hình gửi email của TicketNow đã hoạt động."
    try:
        mailer.deliver(args.to, title, text + "\n", mail_layout.render(title, text), {mail_layout.LOGO_CID: mail_layout.logo_png()})
    except smtplib.SMTPAuthenticationError:
        print("Máy chủ email từ chối đăng nhập: kiểm tra SMTP_USER và SMTP_PASSWORD (Gmail phải dùng mật khẩu ứng dụng).")
        return 1
    except (OSError, smtplib.SMTPException, ValueError) as e:
        print(f"Không gửi được ({type(e).__name__}): kiểm tra SMTP_HOST, SMTP_PORT, địa chỉ nhận và kết nối mạng của máy chủ.")
        return 1
    print(f"Đã gửi email thử tới {args.to}. Không thấy thì xem mục Thư rác.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
