"""Controller — xử lý request/response cho routers/orders.py: API đơn hàng — giống /api/orders của server Node"""
from fastapi import BackgroundTasks, HTTPException
from sqlalchemy.orm import Session
from app.models.users import User
from app.schemas.booking import AnswersIn, ConfirmIn, RefundIn
from app.services import booking, event_queue, gifts, notify, payments, refunds


def my_orders(user: User, db: Session) -> dict:
    # GET 
    return {"orders": booking.user_orders(db, user.id)}


def create(body: booking.OrderIn, user: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST 
    if payments.auto_confirm():  # đặt vé một bước không có chỗ chờ tiền về
        raise HTTPException(409, "Vui lòng giữ chỗ rồi chuyển khoản để nhận vé")
    try:
        event_queue.require_turn(db, user.id, booking.sellable_event(db, body.slug).id)
        order = booking.create_order(db, user, body)
        # Dựng JSON TRƯỚC khi commit: nếu bước này lỗi thì đơn bị huỷ luôn,
        # không có chuyện đơn đã lưu mà khách lại thấy báo lỗi rồi bấm mua lần nữa
        result = {"order": booking.orders_json(db, [order])[0]}
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.order_paid(tasks, db, result["order"])
    return result


def give_ticket(order_id: str, code: str, email, user: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /orders/{id}/tickets/{code}/gift — JSON dựng trước khi commit (cùng lý do với create)
    try:
        gift = booking.orders_json(db, [gifts.give(db, user, order_id, code, email)])[0]
        giver_email = user.email
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.ticket_given(tasks, db, gift, giver_email)
    return {"email": gift["buyer"]["email"]}


def request_refund(order_id: str, body: RefundIn, user: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /orders/{id}/refund-request
    email = user.email
    try:
        r = refunds.create(db, user, order_id, body)
        result = refunds.latest(db, [order_id])[order_id]
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.refund_requested(tasks, db, r, email)
    return {"refundRequest": result}


def withdraw_refund(order_id: str, user: User, db: Session) -> dict:
    # DELETE /orders/{id}/refund-request
    try:
        refunds.withdraw(db, user, order_id)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"ok": True}


def hold(body: booking.OrderIn, user: User, db: Session) -> dict:
    # POST /orders/hold — JSON dựng trước khi commit (cùng lý do với create)
    try:
        event_queue.require_turn(db, user.id, booking.sellable_event(db, body.slug).id)
        order = booking.hold_order(db, user, body)
        event_queue.mark_holding(db, user.id, order.event_id, order.expires_at)
        result = {"hold": booking.hold_json(db, order)}
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def get_hold(order_id: str, user: User, db: Session) -> dict:
    # GET /orders/{id}/hold — nhả lười đơn hết hạn rồi mới trả lời; việc nhả phải commit dù kết quả là 410
    try:
        order = booking.find_hold(db, user, order_id)
        db.commit()
        if order.status != "pending":
            raise HTTPException(410, booking.HOLD_EXPIRED)
        return {"hold": booking.hold_json(db, order)}
    except Exception:
        db.rollback()
        raise


def active_hold(slug: str, user: User, db: Session) -> dict:
    # GET /orders/hold/active?slug= — đơn đang giữ của tôi ở sự kiện này; không có thì {"hold": null} (200, không phải lỗi)
    try:
        order = booking.active_hold(db, user, slug)
        result = {"hold": booking.hold_json(db, order) if order else None}
        db.commit()  # việc nhả đơn hết hạn phải được lưu
        return result
    except Exception:
        db.rollback()
        raise


def active_holds(user: User, db: Session) -> dict:
    # GET /orders/holds — mọi đơn chờ thanh toán của tôi (khối "Chờ thanh toán" ở trang Vé của tôi)
    return {"holds": [booking.hold_json(db, o) for o in booking.active_holds(db, user)]}


def cancel_hold(order_id: str, user: User, db: Session) -> None:
    # DELETE /orders/{id}/hold
    try:
        booking.cancel_hold(db, user, order_id)
        db.commit()
    except Exception:
        db.rollback()
        raise


def confirm(order_id: str, body: ConfirmIn, user: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /orders/{id}/confirm
    try:
        payments.guard_unpaid(db, user, order_id, body.coupon)
        order = booking.confirm_order(db, user, order_id, buyer=body.buyer, method=body.method, coupon=body.coupon,
                                      require_answers=True)
        result = {"order": booking.orders_json(db, [order])[0]}
        db.commit()
    except Exception:
        db.rollback()
        raise
    if getattr(order, "just_paid", False):
        notify.order_paid(tasks, db, result["order"])
    return result


def save_answers(order_id: str, body: AnswersIn, user: User, db: Session) -> dict:
    # POST /orders/{id}/answers
    try:
        order = booking.save_answers(db, user, order_id, body.buyer, body.answers)
        result = {"hold": booking.hold_json(db, order)}
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result
