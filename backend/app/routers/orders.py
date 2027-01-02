"""API đơn hàng — giống /api/orders của server Node
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/orders_controller.py"""
from typing import Any, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.middlewares.auth import require_user
from app.config.database import get_db
from app.models.users import User
from app.schemas.booking import AnswersIn, ConfirmIn, RefundIn
from app.services import booking, ticket_mail
from app.controllers import orders_controller as ctrl
from app.controllers import payments_controller
from app.schemas.payments import PaymentStartIn

router = APIRouter(prefix="/orders", tags=["Đặt vé"])


@router.get("")
def my_orders(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Đơn của chính người dùng, mới nhất trước"""
    return ctrl.my_orders(user, db)


@router.post("", status_code=201)
def create(body: booking.OrderIn, tasks: BackgroundTasks, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Tạo đơn: bán theo loại vé / khu {slug, showId, items:[{tierId, qty}]} hoặc theo ghế {slug, showId, seats:[...]}.
    Giá, số vé còn lại, mã giảm giá đều do máy chủ kiểm tra; cả đơn trong một transaction."""
    return ctrl.create(body, user, db, tasks)


@router.post("/hold", status_code=201)
def hold(body: booking.OrderIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Giữ chỗ 15 phút: cùng thân với POST /orders nhưng chưa cần buyer / method. Trừ kho và giữ ghế ngay, chưa sinh vé."""
    return ctrl.hold(body, user, db)


@router.get("/hold/active")
def active_hold(slug: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Đơn đang giữ chỗ (còn hạn) mới nhất của tôi ở sự kiện `slug`: {"hold": {...}} hoặc {"hold": null}."""
    return ctrl.active_hold(slug, user, db)


@router.get("/holds")
def active_holds(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Mọi đơn đang giữ chỗ (còn hạn) của tôi ở tất cả sự kiện, đơn sắp hết giờ trước: {"holds": [...]}."""
    return ctrl.active_holds(user, db)


@router.get("/{order_id}/hold")
def get_hold(order_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Đọc lại đơn đang giữ (tải lại trang vẫn tiếp tục được). Hết hạn / không còn giữ → 410."""
    return ctrl.get_hold(order_id, user, db)


@router.delete("/{order_id}/hold", status_code=204, response_class=Response)
def cancel_hold(order_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> Response:
    """"Chọn lại vé" / "Hủy đơn": nhả kho và ghế ngay"""
    ctrl.cancel_hold(order_id, user, db)
    return Response(status_code=204)


@router.post("/{order_id}/confirm")
def confirm(order_id: str, body: ConfirmIn, tasks: BackgroundTasks, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Thanh toán đơn đang giữ: 409 nếu hết hạn. Thành công → đơn 'paid' kèm vé."""
    return ctrl.confirm(order_id, body, user, db, tasks)


@router.post("/{order_id}/payment")
def start_payment(order_id: str, body: PaymentStartIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Chốt mã giảm giá và lấy mã VietQR để chuyển khoản cho đơn đang giữ. 409 nếu hết hạn."""
    return payments_controller.start(order_id, body, user, db)


@router.get("/{order_id}/payment")
def payment_status(order_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Giao diện hỏi định kỳ: tiền đã về chưa. {"status": "pending" | "paid" | "expired"…, "order": đơn kèm vé nếu đã trả}"""
    return payments_controller.status(order_id, user, db)


@router.post("/{order_id}/answers")
def save_answers(order_id: str, body: AnswersIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Lưu người nhận vé + câu trả lời bảng câu hỏi vào đơn đang giữ (thay lần lưu trước). 409 nếu hết hạn."""
    return ctrl.save_answers(order_id, body, user, db)


class TicketMailIn(BaseModel):
    to: Literal["order", "account"] = "order"


@router.post("/{order_id}/email")
def resend_tickets(order_id: str, body: TicketMailIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Gửi lại các vé còn dùng được tới email trên đơn ("order") hoặc email tài khoản ("account"); tối đa 5 lần mỗi giờ"""
    return {"email": ticket_mail.resend(db, user, order_id, body.to)}


class GiftIn(BaseModel):
    email: Any = ""


@router.post("/{order_id}/tickets/{code}/gift")
def give_ticket(order_id: str, code: str, body: GiftIn, tasks: BackgroundTasks, user: User = Depends(require_user),
                db: Session = Depends(get_db)) -> dict:
    """Tặng một vé cho tài khoản có email này: mã cũ hết hiệu lực, người nhận có vé mã mới. Không tự lấy lại được."""
    return ctrl.give_ticket(order_id, code, body.email, user, db, tasks)


@router.post("/{order_id}/refund-request", status_code=201)
def request_refund(order_id: str, body: RefundIn, tasks: BackgroundTasks, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Xin hoàn tiền cả đơn, Admin xét duyệt. Trong lúc chờ, vé của đơn bị khoá; tối đa 5 lần mỗi giờ"""
    return ctrl.request_refund(order_id, body, user, db, tasks)


@router.delete("/{order_id}/refund-request")
def withdraw_refund(order_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Rút yêu cầu hoàn tiền đang chờ: vé dùng lại được ngay"""
    return ctrl.withdraw_refund(order_id, user, db)
