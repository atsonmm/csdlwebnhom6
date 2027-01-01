"""Khách xin hoàn tiền MỘT đơn; Admin chuyển khoản bằng tay rồi duyệt, hoặc từ chối kèm lý do.

Trong lúc chờ, vé của đơn bị khoá (không soát, tặng, bán lại). Duyệt → đơn 'refunded', vé hết hiệu lực, kho và ghế mở bán lại.
Thứ tự khoá: sự kiện → vé → yêu cầu → đơn → kho. Soát vé, tặng, đăng bán đều khoá dòng vé trước khi gọi waiting(),
nên không thể vừa gửi yêu cầu vừa dùng vé."""
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import refund_quota
from app.models.catalog import Event, Show
from app.models.refunds import REASONS, RefundRequest
from app.models.sales import Order, SeatHold, Ticket
from app.models.users import User
from app.services import booking, manage, withdrawals
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str

ORDER_NOT_FOUND = "Không tìm thấy đơn hàng"
NOT_FOUND = "Không tìm thấy yêu cầu hoàn tiền"
ALREADY_DONE = "Yêu cầu này đã được xử lý hoặc khách đã rút lại"
ALREADY_ASKED = "Đơn này đã có yêu cầu hoàn tiền đang chờ duyệt"
WAITING = "Đơn đang chờ duyệt hoàn tiền. Hãy rút yêu cầu hoàn tiền trước."
EVENT_CANCELLED = "Sự kiện đã huỷ: đơn được hoàn theo sự kiện"
DETAIL_MIN, DETAIL_MAX = 10, 1000
STATUSES = ("pending", "paid", "rejected", "cancelled")


def _after_lock() -> None:
    """Móc cho test tranh chấp: gọi ngay sau khi khoá các dòng vé"""


def waiting(db: Session, order_id: str) -> bool:
    """Vé của đơn có bị khoá vì hoàn tiền không. Tính cả 'paid': lượt duyệt vừa xong khi người gọi còn cầm trạng thái đơn cũ"""
    return db.scalar(select(RefundRequest.id).where(RefundRequest.order_id == order_id,
                                                    RefundRequest.status.in_(("pending", "paid"))).limit(1)) is not None


def latest(db: Session, order_ids: list[str]) -> dict[str, dict]:
    """{mã đơn: yêu cầu mới nhất} cho trang của khách; số tài khoản chỉ còn bốn số cuối. Yêu cầu đã rút lại thì bỏ qua"""
    rows = db.scalars(select(RefundRequest).where(RefundRequest.order_id.in_(order_ids)).order_by(RefundRequest.id))
    newest = {r.order_id: r for r in rows}
    return {r.order_id: {"status": r.status, "reason": r.reason, "amount": r.amount, "bankName": r.bank_name, "last4": r.account_no[-4:],
                         "note": r.note, "createdAt": iso_vn(r.created_at), "processedAt": iso_vn(r.processed_at)}
            for r in newest.values() if r.status != "cancelled"}


def create(db: Session, user: User, order_id: str, body: Any) -> RefundRequest:
    """Gửi yêu cầu hoàn CẢ đơn (chưa commit). Chỉ đơn mua từ Ban tổ chức, suất chưa diễn, mọi vé còn nguyên trong tay người mua"""
    if as_str(body.reason) not in REASONS:
        raise HTTPException(400, "Hãy chọn lý do hoàn tiền")
    detail = as_str(body.detail).strip()
    if len(detail) > DETAIL_MAX:
        raise HTTPException(400, f"Mô tả tối đa {DETAIL_MAX} ký tự")
    if len(detail) < DETAIL_MIN:
        raise HTTPException(400, f"Hãy mô tả lý do (ít nhất {DETAIL_MIN} ký tự)")
    bank = withdrawals.bank_account(body.model_dump())
    event_id = db.scalar(select(Order.event_id).where(Order.id == order_id, Order.user_id == user.id,
                                                      Order.status.notin_(booking.HOLD_STATUSES)))
    if event_id is None:
        raise HTTPException(404, ORDER_NOT_FOUND)
    refund_quota.hit(f"user:{user.id}")
    # Khoá sự kiện: xếp hàng với việc huỷ sự kiện (không để lại yêu cầu chờ của đơn vừa được hoàn)
    ev = db.scalar(select(Event).where(Event.id == event_id).with_for_update(read=True).execution_options(populate_existing=True))
    tickets = db.scalars(select(Ticket).where(Ticket.order_id == order_id).order_by(Ticket.code).with_for_update()
                         .execution_options(populate_existing=True)).all()
    _after_lock()
    order = db.scalar(select(Order).where(Order.id == order_id).execution_options(populate_existing=True))
    if order.status != "paid" or ev.status == "cancelled":
        raise HTTPException(409, "Đơn đã hoàn tiền hoặc sự kiện đã huỷ")
    if order.kind != "primary":
        raise HTTPException(409, "Vé mua lại hoặc được tặng không yêu cầu hoàn tiền được")
    if order.total <= 0:
        raise HTTPException(409, "Đơn 0 đồng không có tiền để hoàn")
    if db.get(Show, (event_id, order.show_id)).starts_at <= manage.now_utc():
        raise HTTPException(409, "Suất diễn đã bắt đầu, không gửi yêu cầu được nữa")
    if any(t.checked_in_at is not None for t in tickets):
        raise HTTPException(409, "Đơn có vé đã soát vào cổng, không hoàn được")
    if any(t.transferred_at is not None for t in tickets):
        raise HTTPException(409, "Đơn có vé đã tặng hoặc đã bán lại, không hoàn được")
    from app.services.resale import locked_codes  # import muộn: resale dùng refunds

    if locked_codes(db, [t.code for t in tickets]):
        raise HTTPException(409, "Đơn có vé đang đăng bán lại. Hãy gỡ tin trước.")
    if waiting(db, order_id):
        raise HTTPException(409, ALREADY_ASKED)
    r = RefundRequest(order_id=order_id, reason=body.reason, detail=detail, amount=order.total, **bank)
    db.add(r)
    db.flush()
    db.refresh(r)
    return r


def withdraw(db: Session, user: User, order_id: str) -> None:
    """Khách rút yêu cầu đang chờ: vé dùng lại được ngay"""
    mine = select(Order.id).where(Order.id == order_id, Order.user_id == user.id)
    done = db.scalar(update(RefundRequest).where(RefundRequest.order_id.in_(mine), RefundRequest.status == "pending")
                     .values(status="cancelled", processed_at=func.now()).returning(RefundRequest.id))
    if done is None:
        raise HTTPException(409, "Đơn này không còn yêu cầu nào đang chờ duyệt")


def close_event(db: Session, event_id: int) -> None:
    """Sự kiện bị huỷ: mọi đơn đã được hoàn theo sự kiện, yêu cầu riêng không còn phải xử lý"""
    db.execute(update(RefundRequest).where(RefundRequest.order_id.in_(select(Order.id).where(Order.event_id == event_id)),
                                           RefundRequest.status == "pending")
               .values(status="cancelled", processed_at=func.now(), note=EVENT_CANCELLED))


# ---------------------------------------------------------------- Admin
def admin_list(db: Session, status: str) -> list[dict]:
    """Yêu cầu hoàn tiền toàn sàn; đang chờ thì cũ trước, còn lại mới trước"""
    if status not in (*STATUSES, "all"):
        raise HTTPException(400, "Trạng thái không hợp lệ")
    q = (select(RefundRequest, Order.buyer_name, Event.title, Show.starts_at).join(Order, Order.id == RefundRequest.order_id)
         .join(Event, Event.id == Order.event_id).join(Show, (Show.event_id == Order.event_id) & (Show.id == Order.show_id)))
    if status != "all":
        q = q.where(RefundRequest.status == status)
    q = q.order_by(RefundRequest.id if status == "pending" else RefundRequest.id.desc())
    return [{"id": r.id, "orderId": r.order_id, "userName": name, "eventTitle": title, "startsAt": iso_vn(starts_at),
             "reason": r.reason, "detail": r.detail, "amount": r.amount, "bankName": r.bank_name, "accountNo": r.account_no,
             "accountName": r.account_name, "status": r.status, "note": r.note, "createdAt": iso_vn(r.created_at),
             "processedAt": iso_vn(r.processed_at)} for r, name, title, starts_at in db.execute(q)]


def decide(db: Session, admin: User, request_id: int, decision: Any, note: Any) -> RefundRequest:
    """Duyệt (Admin đã chuyển khoản) hoặc từ chối. UPDATE có điều kiện 'pending': hai Admin bấm cùng lúc thì một bên nhận 409"""
    if decision not in ("paid", "rejected"):
        raise HTTPException(400, "Quyết định không hợp lệ")
    text = " ".join(as_str(note).split())
    if decision == "rejected" and len(text) < 3 or len(text) > 300:
        raise HTTPException(400, withdrawals.NOTE_MSG)
    order_id, event_id = db.execute(select(RefundRequest.order_id, Order.event_id).join(Order, Order.id == RefundRequest.order_id)
                                    .where(RefundRequest.id == request_id)).one_or_none() or (None, None)
    if order_id is None:
        raise HTTPException(404, NOT_FOUND)
    db.execute(select(Event.id).where(Event.id == event_id).with_for_update(read=True))  # xếp hàng với việc huỷ sự kiện
    r = db.scalar(update(RefundRequest).where(RefundRequest.id == request_id, RefundRequest.status == "pending")
                  .values(status=decision, note=text or None, processed_at=func.now(), processed_by=admin.id)
                  .returning(RefundRequest).execution_options(populate_existing=True))
    if r is None:
        raise HTTPException(409, ALREADY_DONE)
    if decision == "paid":
        hit = db.scalar(update(Order).where(Order.id == order_id, Order.status == "paid")
                        .values(status="refunded", refunded_at=func.now(), refund_amount=r.amount).returning(Order.id))
        if hit is None:
            raise HTTPException(409, ALREADY_DONE)
        booking._release_stock(db, [order_id])
        db.execute(delete(SeatHold).where(SeatHold.order_id == order_id))
    db.flush()
    return r
