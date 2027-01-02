"""Email thông báo cho khách, người bán lại và Ban tổ chức; kèm thông báo trên web (services/inbox.py).

Controller gọi các hàm ở đây SAU khi commit. Nội dung được dựng ngay, còn việc gửi chạy nền sau khi đã trả lời người dùng.
Chưa cấu hình SMTP → chỉ lưu thông báo trên web. Dựng nội dung lỗi → chỉ ghi log: email không bao giờ làm hỏng giao dịch đã lưu.
Không đưa tên người dùng tự nhập vào email gửi tới địa chỉ chưa xác minh (tránh bị lợi dụng để phát tán nội dung)."""
import io
import logging
from collections.abc import Callable
from datetime import datetime
from email.message import EmailMessage
from functools import wraps

import segno
from fastapi import BackgroundTasks
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.applications import OrganizerApplication
from app.models.catalog import Event, Show
from app.models.payouts import ResaleWithdrawal, Withdrawal
from app.models.refunds import RefundRequest
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.sales import Order
from app.models.users import Organizer, User
from app.services import inbox, mail_layout, mailer
from app.utils.timefmt import VN

log = logging.getLogger("ticketnhip.mail")


def _notice(build: Callable[..., list[EmailMessage]]) -> Callable[..., None]:
    """build(db, ...) → danh sách email; hàm trả về nhận thêm tasks ở đầu và xếp việc gửi vào hàng chạy nền"""

    on_web = inbox.BUILDERS.get(build.__name__)  # cùng tên thì có thêm thông báo trên web

    @wraps(build)
    def run(tasks: BackgroundTasks, db: Session, *args) -> None:
        if on_web is not None:
            try:
                inbox.add(db, on_web(db, *args))
                db.commit()
            except Exception as e:
                db.rollback()
                log.error("Không lưu được thông báo %s: %s", build.__name__, type(e).__name__)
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
          tickets: list[dict] = (), note: str = "", alert: bool = False, code: str = "") -> list[EmailMessage]:
    """Một email gồm lời dẫn, bảng thông tin, vé kèm QR và nút mở web. Không có địa chỉ nhận → []"""
    if not to:
        return []
    subject = " ".join(subject.split())  # tiêu đề email không được có ký tự xuống dòng
    text = [intro, ""] + ([f"Mã xác nhận: {code}", ""] if code else []) + [f"{k}: {v}" for k, v in rows]
    images, cards = {mail_layout.LOGO_CID: mail_layout.logo_png()}, mail_layout.code_box(code) if code else ""
    for i, t in enumerate(tickets):
        cid = f"ve{i}@ticketnow"
        images[cid] = _qr_png(t["code"])
        label = t["name"] + (f" · Ghế {t['seat']}" if t["seat"] else "")
        text.append(f"Vé {i + 1}: {t['code']} ({label})")
        cards += mail_layout.ticket(cid, t["code"], label)
    home, button = settings.public_url.rstrip("/"), None
    if link and home:  # không đoán địa chỉ web theo header Host (giả mạo được)
        url = home + link[1]
        text += ["", f"{link[0]}: {url}"]
        button = (link[0], url)
    if note:
        text += ["", note]
    html = mail_layout.render(subject, intro, rows, cards=cards, button=button, note=note, home=home, alert=alert)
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


@_notice
def email_changed(db: Session, old: str | None, new: str | None) -> list[EmailMessage]:
    """Báo về địa chỉ CŨ: nếu người khác đổi thì chủ tài khoản còn biết"""
    return _mail(old, "Email TicketNow của bạn đã được thay đổi", "Từ giờ TicketNow gửi vé và mã xác nhận tới địa chỉ mới." if new else "Tài khoản của bạn không còn gắn với email này.",
                 [("Email mới", new)] if new else [], note="Nếu không phải bạn thực hiện, hãy liên hệ hỗ trợ ngay.")


def signup_code(email: str, code: str, minutes: int) -> list[EmailMessage]:
    """Email mã đăng ký. Không phải @_notice: signup_codes gửi ngay trong yêu cầu. Không ghi tên người đăng ký: địa chỉ chưa xác minh"""
    return _mail(email, "Mã xác nhận đăng ký TicketNow", f"Nhập mã này trên TicketNow để tạo tài khoản. Mã có hiệu lực {minutes} phút và chỉ dùng được một lần.",
                 code=code, note="Không đưa mã cho bất kỳ ai. Nếu bạn không đăng ký TicketNow, hãy bỏ qua email này.")


def verify_code(email: str, code: str, minutes: int) -> list[EmailMessage]:
    """Mã xác minh email. Địa chỉ này chưa chắc là của người yêu cầu nên không kèm tên hay thông tin nào của tài khoản"""
    return _mail(email, "Mã xác minh email TicketNow", f"Nhập mã này trên TicketNow để xác minh email của bạn. Mã có hiệu lực {minutes} phút.",
                 code=code, note="Nếu bạn không yêu cầu, hãy bỏ qua email này và không đưa mã cho ai.")


MONEY_STEPS = {"withdraw": "rút tiền bán vé", "resale_withdraw": "rút tiền bán lại vé", "payout": "đổi tài khoản nhận tiền"}


def money_code(email: str, purpose: str, code: str, minutes: int, bank: str, account_no: str, holder: str, amount: int | None) -> list[EmailMessage]:
    """Email mã xác nhận. Không phải @_notice: money_codes gửi ngay trong yêu cầu để báo được lỗi gửi"""
    what = MONEY_STEPS[purpose]
    rows = ([("Số tiền", _money(amount))] if amount else []) + [
        ("Ngân hàng", bank), ("Tài khoản nhận", f"•••• {account_no[-4:]}"), ("Chủ tài khoản", holder)]
    return _mail(email, f"Mã xác nhận {what}", f"Nhập mã này trên TicketNow để {what}. Mã có hiệu lực {minutes} phút và chỉ dùng được một lần.",
                 rows, code=code, note="Không đưa mã cho bất kỳ ai, kể cả người tự xưng là nhân viên TicketNow. "
                                       "Nếu không phải bạn yêu cầu, hãy đổi mật khẩu ngay.")


# ---------------------------------------------------------------- đơn vé
def ticket_mail(order: dict, to: str | None, tickets: list[dict], lead: str) -> list[EmailMessage]:
    """Email vé kèm QR của một đơn. order: JSON của booking.orders_json; lead: câu mở đầu"""
    rows = [("Sự kiện", order["title"]), ("Thời gian", _when(datetime.fromisoformat(order["start"]))),
            ("Địa điểm", ", ".join(x for x in (order["venue"], order["address"]) if x)),
            *([("Tham gia", order["joinInfo"])] if order["joinInfo"] else []), ("Mã đơn", order["id"]),
            *([] if order["kind"] == "gift" else [("Tổng tiền", _money(order["total"]))])]
    intro = lead + (" Link tham gia nằm trong vé của bạn trên TicketNow." if order["isOnline"]
             else " Đưa mã QR dưới đây cho nhân viên soát vé tại cổng.")
    return _mail(to, f"Vé của bạn: {order['title']}", intro, rows, tickets=tickets, link=("Xem vé của tôi", "/ve-cua-toi"),
                 note=("" if order["isOnline"] else "Mỗi mã chỉ vào cổng được một lần. ") + "Không chia sẻ email này cho người khác.")


@_notice
def order_paid(db: Session, order: dict) -> list[EmailMessage]:
    """Vé kèm QR cho người mua; vé bán lại thì báo thêm cho người bán"""
    out = ticket_mail(order, order["buyer"]["email"], order["tickets"], "Đặt vé thành công.")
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
def ticket_given(db: Session, gift: dict, giver_email: str | None) -> list[EmailMessage]:
    """gift: đơn 'gift' của người nhận. Người nhận có vé mới; người tặng có thư xác nhận (phòng khi người khác dùng tài khoản)"""
    return ticket_mail(gift, gift["buyer"]["email"], gift["tickets"], f"Bạn được {gift['giftFrom']} tặng một vé.") + _mail(
        giver_email, f"Đã tặng vé: {gift['title']}", "Vé của bạn đã chuyển cho người nhận. Mã vé cũ không còn hiệu lực.",
        [("Sự kiện", gift["title"]), ("Người nhận", gift["buyer"]["email"])], link=("Xem vé của tôi", "/ve-cua-toi"),
        note="Nếu không phải bạn thực hiện, hãy đổi mật khẩu và liên hệ hỗ trợ ngay.")


@_notice
def event_cancelled(db: Session, event_id: int) -> list[EmailMessage]:
    """Mỗi đơn được hoàn một email cho người mua; Quản trị gỡ sự kiện thì báo cả Ban tổ chức"""
    ev = db.get(Event, event_id)
    out: list[EmailMessage] = []
    for o, starts_at in db.execute(
        select(Order, Show.starts_at).join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id))
        .where(Order.event_id == event_id, Order.status == "refunded").order_by(Order.id)
    ):
        if o.kind == "gift":  # tiền hoàn về người đã mua, không về người được tặng
            out += _mail(o.buyer_email, f"Sự kiện đã huỷ: {ev.title}", "Rất tiếc, sự kiện bạn được tặng vé đã bị huỷ. Vé không còn hiệu lực.",
                         [("Sự kiện", ev.title), ("Thời gian", _when(starts_at)), ("Lý do", ev.cancel_reason or ""), ("Mã đơn", o.id)],
                         link=("Xem đơn của tôi", "/ve-cua-toi"), alert=True)
            continue
        amount = o.total if o.refund_amount is None else o.refund_amount
        out += _mail(o.buyer_email, f"Sự kiện đã huỷ: {ev.title}", "Rất tiếc, sự kiện bạn đã mua vé đã bị huỷ. Vé không còn hiệu lực và đơn được hoàn tiền.",
                     [("Sự kiện", ev.title), ("Thời gian", _when(starts_at)), ("Lý do", ev.cancel_reason or ""), ("Mã đơn", o.id),
                      ("Số tiền hoàn", _money(amount))], link=("Xem đơn của tôi", "/ve-cua-toi"), alert=True)
    if ev.cancelled_by == "admin":
        out += _mail(_email_of(db, ev.organizer_id), f"Sự kiện bị gỡ khỏi sàn: {ev.title}", "Quản trị sàn đã gỡ sự kiện của bạn.",
                     [("Sự kiện", ev.title), ("Lý do", ev.cancel_reason or "")], link=("Mở trang Ban tổ chức", "/ban-to-chuc"), alert=True)
    return out


def _refund_rows(r: RefundRequest, title: str) -> list[tuple[str, str]]:
    return [("Sự kiện", title), ("Mã đơn", r.order_id), ("Số tiền", _money(r.amount)), ("Ngân hàng", r.bank_name),
            ("Tài khoản", f"•••• {r.account_no[-4:]}")]


@_notice
def refund_requested(db: Session, r: RefundRequest, email: str | None) -> list[EmailMessage]:
    """Biên nhận cho chủ tài khoản, cũng là cảnh báo nếu người khác gửi; kèm một thư báo Quản trị có việc mới"""
    title = db.scalar(select(Event.title).join(Order, Order.event_id == Event.id).where(Order.id == r.order_id))
    return _mail(email, "TicketNow đã nhận yêu cầu hoàn tiền", "TicketNow đang xem xét yêu cầu của bạn. Trong lúc chờ, vé của đơn tạm khoá.",
                 _refund_rows(r, title), link=("Xem đơn", f"/ve-cua-toi/{r.order_id}"),
                 note="Nếu không phải bạn gửi yêu cầu này, hãy rút yêu cầu trong trang đơn hàng và đổi mật khẩu ngay.") + _mail(
        settings.smtp_user, f"Yêu cầu hoàn tiền đơn {r.order_id}", "Khách vừa gửi yêu cầu hoàn tiền cần duyệt.",
        _refund_rows(r, title), link=("Mở danh sách", "/quan-tri?muc=money&tab=refunds"))


@_notice
def refund_decided(db: Session, r: RefundRequest) -> list[EmailMessage]:
    """Báo kết quả tới email trên đơn và email tài khoản (nếu khác nhau)"""
    order = db.get(Order, r.order_id)
    title, paid = db.scalar(select(Event.title).where(Event.id == order.event_id)), r.status == "paid"
    rows = _refund_rows(r, title) + ([("Ghi chú" if paid else "Lý do", r.note)] if r.note else [])
    subject = f"Đã hoàn {_money(r.amount)} cho đơn {r.order_id}" if paid else f"Yêu cầu hoàn tiền đơn {r.order_id} bị từ chối"
    intro = "TicketNow đã chuyển khoản hoàn tiền. Vé của đơn không còn hiệu lực." if paid else "TicketNow chưa thể hoàn tiền đơn này. Vé của bạn dùng lại bình thường."
    out: list[EmailMessage] = []
    for to in sorted({e for e in (order.buyer_email, _email_of(db, order.user_id)) if e}):
        out += _mail(to, subject, intro, rows, link=("Xem đơn", f"/ve-cua-toi/{r.order_id}"), alert=not paid)
    return out


def sale_opened(db: Session, rows: list[tuple[int, int]]) -> list[EmailMessage]:
    """[(user_id, event_id)] → email "đã mở bán". Vòng nền gọi (services/saved.py) nên không qua @_notice."""
    out: list[EmailMessage] = []
    for user_id, event_id in rows:
        ev = db.get(Event, event_id)
        first = db.scalar(select(func.min(Show.starts_at)).where(Show.event_id == event_id, Show.active, Show.starts_at > func.now()))
        out += _mail(_email_of(db, user_id), f"Đã mở bán: {ev.title}", "Sự kiện bạn nhờ nhắc vừa mở bán vé.",
                     [("Sự kiện", ev.title), ("Thời gian", _when(first)), ("Địa điểm", ev.venue)],
                     link=("Mua vé ngay", f"/su-kien/{ev.slug}"), note="Bạn nhận thư này vì đã bấm Nhắc tôi khi mở bán trên TicketNow.")
    return out


# ---------------------------------------------------------------- Ban tổ chức, rút tiền
def organizer_question(to: str, sender: User, event: Event, message: str) -> list[EmailMessage]:
    """Câu hỏi của khách gửi Ban tổ chức; bấm Trả lời là thư về thẳng email người hỏi. Nội dung nằm trong bảng, không dựng thành liên kết"""
    out = _mail(to, f"Câu hỏi về sự kiện {event.title}", "Một khách trên TicketNow vừa gửi câu hỏi cho bạn.",
                [("Sự kiện", event.title), ("Người hỏi", sender.name), ("Email", sender.email), ("Câu hỏi", message)],
                link=("Xem sự kiện", f"/su-kien/{event.slug}"),
                note="Bấm Trả lời để gửi thư cho người hỏi. TicketNow không bao giờ hỏi mật khẩu hay mã xác nhận qua email này.")
    for msg in out:
        msg["Reply-To"] = sender.email
    return out


@_notice
def application_received(db: Session, application_id: int) -> list[EmailMessage]:
    a = db.get(OrganizerApplication, application_id)
    return _mail(_email_of(db, a.user_id) or a.email, "Đã nhận hồ sơ đăng ký Ban tổ chức",
                 "TicketNow đã nhận hồ sơ của bạn và sẽ báo kết quả qua email này.",
                 [("Đơn vị", a.org_name), ("Mã hồ sơ", f"HS-{a.id:05d}")], link=("Xem trạng thái hồ sơ", "/ban-to-chuc"))


@_notice
def application_decided(db: Session, application_id: int) -> list[EmailMessage]:
    a = db.get(OrganizerApplication, application_id)
    to = _email_of(db, a.user_id) or a.email
    if a.status == "approved":
        return _mail(to, "Hồ sơ Ban tổ chức đã được duyệt", "Chúc mừng! Bạn đã có thể tạo sự kiện và bán vé trên TicketNow.",
                     [("Đơn vị", a.org_name)], link=("Tạo sự kiện đầu tiên", "/ban-to-chuc"))
    return _mail(to, "Hồ sơ Ban tổ chức cần bổ sung", "Hồ sơ đăng ký của bạn chưa được duyệt. Bạn có thể sửa và gửi lại.",
                 [("Đơn vị", a.org_name), ("Lý do", a.reject_reason or "")], link=("Sửa hồ sơ", "/ban-to-chuc"), alert=True)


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
def payout_account_changed(db: Session, email: str | None, account: dict, resale: bool = False) -> list[EmailMessage]:
    return _mail(email, "Tài khoản nhận tiền của bạn vừa được thay đổi", f"Tiền {'bán lại vé' if resale else 'bán vé'} từ giờ sẽ được chuyển về tài khoản này khi bạn rút tiền.",
                 [("Ngân hàng", account["bankName"]), ("Tài khoản", f"•••• {account['last4']}"), ("Chủ tài khoản", account["accountHolder"])],
                 link=("Xem tài khoản nhận tiền", "/ban-lai-ve" if resale else "/ban-to-chuc?muc=withdrawals"),
                 note="Nếu không phải bạn thực hiện, hãy đổi mật khẩu ngay và liên hệ hỗ trợ.")


def _withdrawal_rows(w: dict) -> list[tuple[str, str]]:
    return [("Mã yêu cầu", w["code"]), ("Số tiền", _money(w["amount"])), ("Ngân hàng", w["bankName"]),
            ("Tài khoản", f"•••• {w['accountNo'][-4:]}"), ("Chủ tài khoản", w["accountName"])]


@_notice
def withdrawal_to_review(db: Session, w: dict, available: int) -> list[EmailMessage]:
    """Báo Quản trị có yêu cầu rút mới cần chuyển khoản: gửi về chính hộp thư của sàn (SMTP_USER), vì email đăng nhập
    của tài khoản Quản trị có thể không nhận được thư. available: số dư còn lại sau yêu cầu này"""
    org = db.scalar(select(Organizer.org_name).join(Withdrawal, Withdrawal.organizer_id == Organizer.user_id).where(Withdrawal.id == w["id"]))
    rows = [("Ban tổ chức", org or "")] + _withdrawal_rows(w) + [("Còn lại sau khi rút", _money(available)),
                                                                 ("Gửi lúc", _when(datetime.fromisoformat(w["createdAt"])))]
    return _mail(
        settings.smtp_user, f"Cần chuyển {_money(w['amount'])} cho {org}", "Ban tổ chức vừa gửi yêu cầu rút tiền. Mở phiếu chi để quét mã QR và chuyển khoản.",
        rows, link=("Mở phiếu chi", "/quan-tri?muc=money&tab=withdrawals"), note="Số tài khoản đầy đủ chỉ hiện trong trang quản trị.")


@_notice
def withdrawal_requested(db: Session, email: str | None, w: dict) -> list[EmailMessage]:
    """Ban tổ chức vừa gửi yêu cầu rút: biên nhận, cũng là cảnh báo nếu không phải chính chủ gửi"""
    return _mail(email, "TicketNow đã nhận yêu cầu rút tiền", "TicketNow đang kiểm tra và sẽ chuyển khoản về tài khoản đã lưu của bạn. Bạn sẽ nhận email ngay khi tiền được chuyển.",
                 _withdrawal_rows(w) + [("Gửi lúc", _when(datetime.fromisoformat(w["createdAt"]))), ("Trạng thái", "Chờ xử lý")],
                 link=("Theo dõi yêu cầu", "/ban-to-chuc?muc=withdrawals"),
                 note="Nếu không phải bạn gửi yêu cầu này, hãy đổi mật khẩu ngay và liên hệ hỗ trợ.")


@_notice
def withdrawal_decided(db: Session, w: dict, resale: bool) -> list[EmailMessage]:
    """w: JSON của yêu cầu rút; resale: của người bán lại (không thì của Ban tổ chức). Số tài khoản chỉ hiện 4 số cuối"""
    owner = select(ResaleWithdrawal.user_id).where(ResaleWithdrawal.id == w["id"]) if resale \
        else select(Withdrawal.organizer_id).where(Withdrawal.id == w["id"])
    paid = w["status"] == "paid"
    rows = [("Mã yêu cầu", w["code"]), ("Số tiền", _money(w["amount"])), ("Ngân hàng", w["bankName"]),
            ("Tài khoản", f"•••• {w['accountNo'][-4:]}")]
    if paid:  # tìm đúng dòng này trong sao kê để đối chiếu
        rows += [("Chủ tài khoản", w["accountName"]), ("Nội dung chuyển khoản", w["code"].replace("-", "")),
                 ("Chuyển lúc", _when(datetime.fromisoformat(w["processedAt"])))]
    if w["note"]:
        rows.append(("Lý do" if not paid else "Ghi chú" if resale else "Mã giao dịch", w["note"]))
    if not paid:
        subject, intro = "Yêu cầu rút tiền bị từ chối", "Yêu cầu rút tiền của bạn bị từ chối. Số tiền đã trở lại số dư khả dụng."
    elif resale:
        subject, intro = "Yêu cầu rút tiền đã được chuyển", "TicketNow đã chuyển khoản cho yêu cầu rút tiền của bạn."
    else:
        subject = f"TicketNow đã chuyển {_money(w['amount'])} cho bạn"
        intro = f"TicketNow đã chuyển khoản về tài khoản đã lưu của bạn. Để đối chiếu, tìm nội dung {w['code'].replace('-', '')} trong sao kê ngân hàng."
    return _mail(_email_of(db, db.scalar(owner)), subject, intro, rows, link=("Xem số dư", "/ban-lai-ve" if resale else "/ban-to-chuc?muc=withdrawals"), alert=not paid)
