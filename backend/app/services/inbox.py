"""Trung tâm thông báo: thông báo lưu trên web cho từng tài khoản (chuông ở đầu trang).

Nội dung dựng ở đây, services/notify.py gọi lưu cùng lúc với email, kể cả khi máy chủ chưa cấu hình email.
Mỗi hàm dựng trả về [(user_id, tiêu đề, nội dung, đường dẫn)]; user_id None (không có tài khoản) thì bỏ qua."""
from datetime import timedelta

from sqlalchemy import delete, func, literal, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.applications import OrganizerApplication
from app.models.catalog import Event
from app.models.notifications import Notification
from app.models.payouts import ResaleWithdrawal, Withdrawal
from app.models.refunds import RefundRequest
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.sales import Order
from app.models.users import User
from app.utils.timefmt import iso_vn

PAGE = 20
KEEP = timedelta(days=90)
Row = tuple[int | None, str, str, str]


# ---------------------------------------------------------------- đọc, đánh dấu, dọn
def overview(db: Session, user: User) -> dict:
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.id.desc()).limit(PAGE))
    items = [{"id": n.id, "title": n.title, "body": n.body, "link": n.link, "createdAt": iso_vn(n.created_at), "read": n.read_at is not None}
             for n in rows]
    return {"items": items, "unread": _unread(db, user)}


def _unread(db: Session, user: User) -> int:
    return db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None)))


def mark_read(db: Session, user: User, one: int | None, up_to: int | None) -> dict:
    """Đánh dấu một thông báo, hoặc mọi thông báo tới up_to (thông báo vừa tới sau lúc mở danh sách thì vẫn còn mới)"""
    which = or_(Notification.id == (one or 0), Notification.id <= (up_to or 0))  # id bắt đầu từ 1: 0 là không khớp dòng nào
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None), which).values(read_at=func.now()))
    return {"unread": _unread(db, user)}


def add(db: Session, rows: list[Row]) -> None:
    values = [{"user_id": uid, "title": title, "body": body, "link": link} for uid, title, body, link in rows if uid is not None]
    if values:
        db.execute(insert(Notification), values)


def purge(db: Session) -> None:
    db.execute(delete(Notification).where(Notification.created_at < func.now() - KEEP))


# ---------------------------------------------------------------- dựng nội dung (tên hàm trùng tên trong notify.py)
def _money(n: int) -> str:
    return f"{n:,} ₫".replace(",", ".")


def _because(text: str | None) -> str:
    return f" Lý do: {text}" if text else ""


def _owner(db: Session, order_id: str) -> int | None:
    return db.scalar(select(Order.user_id).where(Order.id == order_id))


def order_paid(db: Session, order: dict) -> list[Row]:
    out: list[Row] = [(_owner(db, order["id"]), "Đặt vé thành công", f"{order['title']} · {len(order['tickets'])} vé. Vé đã có trong tài khoản của bạn.",
                       f"/ve-cua-toi/{order['id']}")]
    if order["kind"] == "resale":
        for seller, n in db.execute(
            select(ResaleListing.seller_id, func.count()).join(ResaleListingTicket, ResaleListingTicket.listing_id == ResaleListing.id)
            .where(ResaleListingTicket.buyer_order_id == order["id"]).group_by(ResaleListing.seller_id)
        ):
            out.append((seller, f"Đã bán lại {n} vé", f"{order['title']}. Tiền được giữ tới khi sự kiện diễn ra xong.", "/ban-lai-ve"))
    return out


def ticket_given(db: Session, gift: dict, _giver_email: str | None) -> list[Row]:
    return [(_owner(db, gift["id"]), "Bạn được tặng một vé", f"{gift['title']}. Vé đã có trong tài khoản của bạn.", f"/ve-cua-toi/{gift['id']}")]


def event_cancelled(db: Session, event_id: int) -> list[Row]:
    ev = db.get(Event, event_id)
    out: list[Row] = []
    for o in db.scalars(select(Order).where(Order.event_id == event_id, Order.status == "refunded").order_by(Order.id)):
        money = "" if o.kind == "gift" else f" Số tiền hoàn: {_money(o.total if o.refund_amount is None else o.refund_amount)}."
        out.append((o.user_id, "Sự kiện đã huỷ", f"{ev.title}. Vé không còn hiệu lực.{money}{_because(ev.cancel_reason)}", f"/ve-cua-toi/{o.id}"))
    if ev.cancelled_by == "admin":
        out.append((ev.organizer_id, "Sự kiện bị gỡ khỏi sàn", ev.title + "." + _because(ev.cancel_reason), "/ban-to-chuc?muc=events"))
    return out


def refund_requested(db: Session, r: RefundRequest, _email: str | None) -> list[Row]:
    return [(_owner(db, r.order_id), "Đã nhận yêu cầu hoàn tiền", f"Đơn {r.order_id} · {_money(r.amount)}. Trong lúc chờ duyệt, vé của đơn tạm khoá.",
             f"/ve-cua-toi/{r.order_id}")]


def refund_decided(db: Session, r: RefundRequest) -> list[Row]:
    title, body = ("Đã hoàn tiền", f"Đơn {r.order_id} · {_money(r.amount)} đã được chuyển khoản. Vé của đơn không còn hiệu lực.") if r.status == "paid" \
        else ("Yêu cầu hoàn tiền bị từ chối", f"Đơn {r.order_id}. Vé của bạn dùng lại bình thường.{_because(r.note)}")
    return [(_owner(db, r.order_id), title, body, f"/ve-cua-toi/{r.order_id}")]


def application_decided(db: Session, application_id: int) -> list[Row]:
    a = db.get(OrganizerApplication, application_id)
    if a.status == "approved":
        return [(a.user_id, "Hồ sơ Ban tổ chức đã được duyệt", f"{a.org_name}. Bạn đã có thể tạo sự kiện và bán vé.", "/ban-to-chuc")]
    return [(a.user_id, "Hồ sơ Ban tổ chức cần bổ sung", f"{a.org_name}. Bạn có thể sửa và gửi lại.{_because(a.reject_reason)}", "/ban-to-chuc")]


def event_reviewed(db: Session, event_id: int) -> list[Row]:
    ev = db.get(Event, event_id)
    if ev.status == "approved":
        return [(ev.organizer_id, "Sự kiện đã được duyệt", f"{ev.title} đã hiển thị trên TicketNow.", "/ban-to-chuc?muc=events")]
    return [(ev.organizer_id, "Sự kiện cần chỉnh sửa", f"{ev.title} chưa được duyệt.{_because(ev.reject_reason)}", "/ban-to-chuc?muc=events")]


def withdrawal_decided(db: Session, w: dict, resale: bool) -> list[Row]:
    model, owner = (ResaleWithdrawal, ResaleWithdrawal.user_id) if resale else (Withdrawal, Withdrawal.organizer_id)
    title, body = ("Tiền đã được chuyển", f"{_money(w['amount'])} đã chuyển về {w['bankName']} •••• {w['accountNo'][-4:]}.") if w["status"] == "paid" \
        else ("Yêu cầu rút tiền bị từ chối", f"{_money(w['amount'])} đã trở lại số dư.{_because(w['note'])}")
    return [(db.scalar(select(owner).where(model.id == w["id"])), title, body, "/ban-lai-ve" if resale else "/ban-to-chuc?muc=withdrawals")]


BUILDERS = {f.__name__: f for f in (order_paid, ticket_given, event_cancelled, refund_requested, refund_decided, application_decided,
                                    event_reviewed, withdrawal_decided)}


# ---------------------------------------------------------------- nhắc mở bán (vòng nền)
def sale_key(event_id):
    """Khoá chống trùng của lời nhắc mở bán; event_id là số hoặc cột SQL"""
    return func.concat("sale:", event_id)


def add_sale_opened(db: Session, due) -> None:
    """due: câu SELECT (user_id, event_id) các lời nhắc tới giờ. Chạy lại bao nhiêu lần cũng chỉ báo một lần"""
    d = due.subquery()
    db.execute(insert(Notification).from_select(
        ["user_id", "title", "body", "link", "dedup_key"],
        select(d.c.user_id, literal("Sự kiện đã mở bán"), func.concat(Event.title, ". Bạn có thể mua vé ngay."),
               func.concat("/su-kien/", Event.slug), sale_key(Event.id))
        .join(Event, Event.id == d.c.event_id)
        .where(~select(Notification.id).where(Notification.user_id == d.c.user_id, Notification.dedup_key == sale_key(Event.id)).exists()),
    ).on_conflict_do_nothing(constraint="uq_notifications_dedup"))


def forget_sale_opened(db: Session, user_id: int, event_id: int) -> None:
    """Khách đặt nhắc lại sau khi Ban tổ chức dời ngày mở bán: lần mở bán mới được báo lại"""
    db.execute(update(Notification).where(Notification.user_id == user_id, Notification.dedup_key == sale_key(event_id)).values(dedup_key=None))
