"""Email thông báo cho khách, người bán lại và Ban tổ chức.

Controller gọi các hàm ở đây SAU khi commit. Nội dung được dựng ngay, còn việc gửi chạy nền sau khi đã trả lời người dùng.
Chưa cấu hình SMTP → không làm gì. Dựng nội dung lỗi → chỉ ghi log: email không bao giờ làm hỏng giao dịch đã lưu.
Không đưa tên người dùng tự nhập vào email gửi tới địa chỉ chưa xác minh (tránh bị lợi dụng để phát tán nội dung)."""
import io
import logging
from collections.abc import Callable
from datetime import datetime
from email.message import EmailMessage
from functools import wraps
from html import escape

import segno
from fastapi import BackgroundTasks
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.catalog import Event, Show
from app.models.payouts import ResaleWithdrawal, Withdrawal
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.sales import Order
from app.models.users import User
from app.services import mailer
from app.utils.timefmt import VN

log = logging.getLogger("ticketnhip.mail")


def _notice(build: Callable[..., list[EmailMessage]]) -> Callable[..., None]:
    """build(db, ...) → danh sách email; hàm trả về nhận thêm tasks ở đầu và xếp việc gửi vào hàng chạy nền"""

    @wraps(build)
    def run(tasks: BackgroundTasks, db: Session, *args) -> None:
        if not mailer.configured():
            return
        try:
            messages = build(db, *args)
            db.commit()  # chỉ đọc: trả kết nối CSDL về pool trước khi gửi email (có thể lâu)
        except Exception as e:
            db.rollback()
            log.error("Không dựng được email %s: %s", build.__name__, type(e).__name__)
            return
        if messages:
            tasks.add_task(mailer.send_all, messages)

    return run


# ---------------------------------------------------------------- dựng nội dung
def _money(n: int) -> str:
    return f"{n:,} ₫".replace(",", ".")


def _when(dt: datetime) -> str:
    return dt.astimezone(VN).strftime("%H:%M · %d/%m/%Y")


def _qr_png(code: str) -> bytes:
    """QR chứa đúng mã vé, giống QR trên web (components/booking/ETicket.jsx) nên cổng soát vé quét được"""
    out = io.BytesIO()
    segno.make(code, error="m", micro=False).save(out, kind="png", scale=6, border=4)
    return out.getvalue()


def _mail(to: str | None, subject: str, intro: str, rows: list[tuple[str, str]] = (), *, link: tuple[str, str] | None = None,
          tickets: list[dict] = (), note: str = "") -> list[EmailMessage]:
    """Một email gồm lời dẫn, bảng thông tin, vé kèm QR và nút mở web. Không có địa chỉ nhận → []"""
    if not to:
        return []
    subject = " ".join(subject.split())  # tiêu đề email không được có ký tự xuống dòng
    text = [intro, ""] + [f"{k}: {v}" for k, v in rows]
    table = "".join(f'<tr><td style="padding:6px 16px 6px 0;color:#6b6b60;vertical-align:top">{escape(k)}</td>'
                    f'<td style="padding:6px 0;font-weight:600">{escape(v)}</td></tr>' for k, v in rows)
    images, cards = {}, ""
    for i, t in enumerate(tickets):
        cid = f"ve{i}@ticketnow"
        images[cid] = _qr_png(t["code"])
        label = t["name"] + (f" · Ghế {t['seat']}" if t["seat"] else "")
        text.append(f"Vé {i + 1}: {t['code']} ({label})")
        cards += (f'<div style="border:1px solid #d9d4c3;padding:16px;margin:12px 0;text-align:center;background:#fff">'
                  f'<img src="cid:{cid}" width="180" height="180" alt="Mã QR {escape(t["code"])}">'
                  f'<div style="font-size:20px;font-weight:700;letter-spacing:2px">{escape(t["code"])}</div>'
                  f'<div style="color:#6b6b60">{escape(label)}</div></div>')
    button = ""
    if link and settings.public_url:  # không đoán địa chỉ web theo header Host (giả mạo được)
        url = settings.public_url.rstrip("/") + link[1]
        text += ["", f"{link[0]}: {url}"]
        button = (f'<p style="margin:24px 0"><a href="{escape(url)}" style="background:#1f4d3a;color:#fff;padding:12px 20px;'
                  f'text-decoration:none;font-weight:600">{escape(link[0])}</a></p>')
    if note:
        text += ["", note]
    html = (f'<!doctype html><html lang="vi"><body style="margin:0;background:#f1ede1;font-family:Arial,sans-serif;color:#1c1c18">'
            f'<div style="max-width:560px;margin:0 auto;padding:24px"><h1 style="font-size:22px;color:#1f4d3a">TicketNow</h1>'
            f'<h2 style="font-size:18px">{escape(subject)}</h2><p>{escape(intro)}</p><table>{table}</table>{cards}{button}'
            f'<p style="color:#6b6b60;font-size:13px">{escape(note)}</p></div></body></html>')
    return [mailer.compose(to, subject, "\n".join(text) + "\n", html, images)]


def _email_of(db: Session, user_id: int | None) -> str | None:
    return db.scalar(select(User.email).where(User.id == user_id)) if user_id is not None else None


# ---------------------------------------------------------------- tài khoản
@_notice
def welcome(db: Session, email: str | None) -> list[EmailMessage]:
    return _mail(email, "Chào mừng bạn đến với TicketNow", "Tài khoản TicketNow của bạn đã được tạo. Chúc bạn săn được vé ưng ý!",
                 link=("Khám phá sự kiện", "/"), note="Nếu bạn không đăng ký tài khoản này, hãy bỏ qua email.")


@_notice
def password_changed(db: Session, email: str | None) -> list[EmailMessage]:
    return _mail(email, "Mật khẩu TicketNow đã được thay đổi", "Mật khẩu tài khoản TicketNow của bạn vừa được thay đổi.",
                 link=("Mở TicketNow", "/"),
                 note="Nếu không phải bạn thực hiện, hãy dùng “Quên mật khẩu” để đặt lại ngay và liên hệ hỗ trợ.")


# ---------------------------------------------------------------- đơn vé
@_notice
def order_paid(db: Session, order: dict) -> list[EmailMessage]:
    """order: JSON của booking.orders_json. Vé kèm QR cho người mua; vé bán lại thì báo thêm cho người bán"""
    rows = [("Sự kiện", order["title"]), ("Thời gian", _when(datetime.fromisoformat(order["start"]))),
            ("Địa điểm", ", ".join(x for x in (order["venue"], order["address"]) if x)), ("Mã đơn", order["id"]),
            ("Tổng tiền", _money(order["total"]))]
    out = _mail(order["buyer"]["email"], f"Vé của bạn: {order['title']}", "Đặt vé thành công. Đưa mã QR dưới đây cho nhân viên soát vé tại cổng.",
                rows, tickets=order["tickets"], link=("Xem vé của tôi", "/ve-cua-toi"),
                note="Mỗi mã chỉ vào cổng được một lần. Không chia sẻ email này cho người khác.")
    if order["kind"] == "resale":
        sold = db.execute(select(ResaleListing.seller_id, func.count())
                          .join(ResaleListingTicket, ResaleListingTicket.listing_id == ResaleListing.id)
                          .where(ResaleListingTicket.buyer_order_id == order["id"]).group_by(ResaleListing.seller_id)).all()
        for seller_id, n in sold:
            out += _mail(_email_of(db, seller_id), f"Đã bán lại {n} vé: {order['title']}",
                         "Vé bạn đăng bán lại đã có người mua. Mã vé cũ không còn hiệu lực.",
                         [("Sự kiện", order["title"]), ("Số vé", str(n))], link=("Xem tin bán lại", "/ban-lai-ve"),
                         note="TicketNow giữ khoản tiền này và chuyển vào số dư của bạn sau khi sự kiện diễn ra.")
    return out


@_notice
def event_cancelled(db: Session, event_id: int) -> list[EmailMessage]:
    """Mỗi đơn được hoàn một email cho người mua; Quản trị gỡ sự kiện thì báo cả Ban tổ chức"""
    ev = db.get(Event, event_id)
    out: list[EmailMessage] = []
    for o, starts_at in db.execute(
        select(Order, Show.starts_at).join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
        .where(Order.event_id == event_id, Order.status == "refunded").order_by(Order.id)
    ):
        amount = o.total if o.refund_amount is None else o.refund_amount
        out += _mail(o.buyer_email, f"Sự kiện đã huỷ: {ev.title}", "Rất tiếc, sự kiện bạn đã mua vé đã bị huỷ. Vé không còn hiệu lực và đơn được hoàn tiền.",
                     [("Sự kiện", ev.title), ("Thời gian", _when(starts_at)), ("Lý do", ev.cancel_reason or ""), ("Mã đơn", o.id),
                      ("Số tiền hoàn", _money(amount))], link=("Xem đơn của tôi", "/ve-cua-toi"))
    if ev.cancelled_by == "admin":
        out += _mail(_email_of(db, ev.organizer_id), f"Sự kiện bị gỡ khỏi sàn: {ev.title}", "Quản trị sàn đã gỡ sự kiện của bạn.",
                     [("Sự kiện", ev.title), ("Lý do", ev.cancel_reason or "")], link=("Mở trang Ban tổ chức", "/ban-to-chuc"))
    return out


# ---------------------------------------------------------------- Ban tổ chức, rút tiền
@_notice
def event_reviewed(db: Session, event_id: int) -> list[EmailMessage]:
    ev = db.get(Event, event_id)
    to, link = _email_of(db, ev.organizer_id), ("Mở trang Ban tổ chức", "/ban-to-chuc")
    if ev.status == "approved":
        return _mail(to, f"Sự kiện đã được duyệt: {ev.title}", "Sự kiện của bạn đã được duyệt và hiển thị trên TicketNow.",
                     [("Sự kiện", ev.title)], link=link)
    return _mail(to, f"Sự kiện cần chỉnh sửa: {ev.title}", "Hồ sơ sự kiện của bạn chưa được duyệt.",
                 [("Sự kiện", ev.title), ("Lý do", ev.reject_reason or "")], link=link)


@_notice
def withdrawal_decided(db: Session, w: dict, resale: bool) -> list[EmailMessage]:
    """w: JSON của yêu cầu rút; resale: của người bán lại (không thì của Ban tổ chức). Số tài khoản chỉ hiện 4 số cuối"""
    owner = select(ResaleWithdrawal.user_id).where(ResaleWithdrawal.id == w["id"]) if resale \
        else select(Withdrawal.organizer_id).where(Withdrawal.id == w["id"])
    paid = w["status"] == "paid"
    rows = [("Số tiền", _money(w["amount"])), ("Ngân hàng", w["bankName"]), ("Tài khoản", f"•••• {w['accountNo'][-4:]}")]
    if w["note"]:
        rows.append(("Ghi chú" if paid else "Lý do", w["note"]))
    return _mail(_email_of(db, db.scalar(owner)), "Yêu cầu rút tiền đã được chuyển" if paid else "Yêu cầu rút tiền bị từ chối",
                 "TicketNow đã chuyển khoản cho yêu cầu rút tiền của bạn." if paid
                 else "Yêu cầu rút tiền của bạn bị từ chối. Số tiền đã trở lại số dư khả dụng.", rows, link=("Xem số dư", "/ban-lai-ve" if resale else "/ban-to-chuc"))
