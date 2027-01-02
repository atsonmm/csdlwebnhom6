"""Tặng vé cho tài khoản khác. Giống bán lại: vé cũ hết hiệu lực, người nhận có vé MỚI MÃ MỚI, giữ hạng và ghế.

Người nhận được một đơn 0 đồng loại 'gift' nên doanh thu không đổi; sự kiện huỷ thì tiền chỉ hoàn theo đơn của người đã mua.
Thứ tự khoá: người nhận → sự kiện → vé. Khoá sự kiện để không tặng xen giữa lúc đang huỷ (đơn mới sẽ sót, không bị hoàn)."""
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import gift_quota
from app.models.catalog import Event, Show, TicketTier
from app.models.gifts import TicketGift
from app.models.sales import Order, OrderItem, SeatHold, Ticket
from app.models.users import User
from app.services import booking, manage, refunds, resale
from app.utils.validators import EMAIL_MAX, as_str, is_email

NOT_FOUND = "Không tìm thấy vé"


def _contact(user: User) -> str:
    """Người nhận biết ai tặng: email, hoặc ba số cuối điện thoại"""
    return user.email or f"•••• {(user.phone or '')[-3:]}"


def give(db: Session, user: User, order_id: str, code: str, raw_email: Any) -> Order:
    """Chuyển một vé sang tài khoản có email này → đơn 'gift' của người nhận (chưa commit)"""
    email = as_str(raw_email).strip().lower()
    if not is_email(email) or len(email) > EMAIL_MAX:
        raise HTTPException(400, "Email người nhận không hợp lệ")
    if email == (user.email or "").lower():
        raise HTTPException(400, "Bạn không thể tặng vé cho chính mình")
    event_id = db.scalar(select(Ticket.event_id).join(Order, Order.id == Ticket.order_id)
                         .where(Ticket.code == code, Order.id == order_id, Order.user_id == user.id))
    if event_id is None:
        raise HTTPException(404, NOT_FOUND)
    gift_quota.hit(f"user:{user.id}")
    # NO KEY UPDATE: xếp hàng với việc đặt vé của người nhận (đếm hạn mức) mà không chặn khoá ngoại tới users
    to = db.scalar(select(User).where(User.email == email, User.locked_at.is_(None)).with_for_update(key_share=True))
    if to is None:
        raise HTTPException(404, "Email này chưa có tài khoản TicketNow. Hãy nhắc người nhận đăng ký trước.")
    ev = db.scalar(select(Event).where(Event.id == event_id).with_for_update(read=True).execution_options(populate_existing=True))
    old = db.scalar(select(Ticket).where(Ticket.code == code).with_for_update().execution_options(populate_existing=True))
    order = db.scalar(select(Order).where(Order.id == order_id).execution_options(populate_existing=True))
    show = db.get(Show, (event_id, order.show_id))
    if order.status != "paid" or ev.status == "cancelled":
        raise HTTPException(409, "Vé thuộc đơn đã hoàn tiền hoặc sự kiện đã huỷ")
    if old.transferred_at is not None:
        raise HTTPException(409, "Vé này đã chuyển cho người khác")
    if old.checked_in_at is not None:
        raise HTTPException(409, "Vé đã soát vào cổng, không tặng được")
    now = manage.now_utc()
    if show.starts_at <= now:
        raise HTTPException(409, "Suất diễn đã bắt đầu, không tặng được")
    if resale.locked_codes(db, [code]):
        raise HTTPException(409, "Vé đang đăng bán lại. Hãy gỡ tin trước khi tặng.")
    if refunds.waiting(db, order_id):
        raise HTTPException(409, refunds.WAITING)
    tier = db.get(TicketTier, (event_id, old.tier_id))
    cap = booking.tier_cap(tier)
    if booking.held_by_tier(db, to.id, event_id, order.show_id).get(old.tier_id, 0) >= cap:
        raise HTTPException(409, f"Người nhận đã có đủ {cap} vé {tier.name} cho suất này, không nhận thêm được")

    gift = Order(id=booking.new_order_id(db), user_id=to.id, event_id=event_id, show_id=order.show_id, subtotal=0, discount=0, total=0,
                 method="qr", status="paid", kind="gift", buyer_name=to.name, buyer_email=to.email, buyer_phone=to.phone or "")
    db.add(gift)
    db.flush()
    new_code = booking.new_ticket_code(db)
    db.add_all([OrderItem(order_id=gift.id, event_id=event_id, tier_id=old.tier_id, price=0, qty=1),
                Ticket(code=new_code, order_id=gift.id, event_id=event_id, tier_id=old.tier_id, price=0, seat_id=old.seat_id)])
    old.transferred_at = now
    db.flush()
    db.add(TicketGift(ticket_code=code, new_ticket_code=new_code, from_contact=_contact(user), to_email=email))
    if old.seat_id is not None:  # ghế vẫn tính là đã bán, chỉ đổi chủ
        db.execute(update(SeatHold).where(SeatHold.event_id == event_id, SeatHold.show_id == order.show_id,
                                          SeatHold.seat_id == old.seat_id).values(order_id=gift.id))
    db.flush()
    return gift
