"""Controller — chuyển khoản VietQR và webhook SePay (routers/payments.py, routers/orders.py)"""
from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.sales import Order
from app.models.users import User
from app.schemas.payments import PaymentStartIn, SepayIn
from app.services import booking, notify, payments


def start(order_id: str, body: PaymentStartIn, user: User, db: Session) -> dict:
    try:
        result = {"payment": payments.start(db, user, order_id, body.coupon)}
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def status(order_id: str, user: User, db: Session) -> dict:
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    if order is None:
        raise HTTPException(404, "Không tìm thấy đơn giữ chỗ")
    return {"status": order.status, "order": booking.orders_json(db, [order])[0] if order.status == "paid" else None}


def sepay(body: SepayIn, db: Session, tasks: BackgroundTasks) -> dict:
    if body.transferType != "in" or body.transferAmount == 0:
        return {"success": True}  # tiền ra: không liên quan tới đơn vé
    try:
        order = payments.receive(db, provider_id=body.id, amount=body.transferAmount, content=body.content or "",
                                 reference=body.referenceCode)
        paid = booking.orders_json(db, [order])[0] if order is not None else None
        db.commit()
    except Exception:
        db.rollback()  # trả 5xx → SePay gửi lại sau
        raise
    if paid is not None:
        notify.order_paid(tasks, db, paid)
    return {"success": True}
