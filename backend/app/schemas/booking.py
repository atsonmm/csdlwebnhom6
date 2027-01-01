"""Body request (Pydantic) của nhóm API đặt vé"""
from typing import Any

from pydantic import BaseModel


class OrderIn(BaseModel):
    """Nhận mọi kiểu rồi tự kiểm tra, để câu báo lỗi giống hệt bản Node.
    Giá, tổng tiền, giảm giá client gửi lên đều bị bỏ qua — máy chủ tự tính."""

    slug: Any = ""
    showId: Any = ""
    items: Any = None
    seats: Any = None
    buyer: Any = None
    method: Any = ""
    coupon: Any = ""


class ConfirmIn(BaseModel):
    """Thanh toán đơn đang giữ chỗ: người mua (bỏ trống = dùng người mua đã lưu ở bước câu hỏi), phương thức, mã giảm giá"""

    buyer: Any = None
    method: Any = ""
    coupon: Any = ""


class RefundIn(BaseModel):
    """Xin hoàn cả đơn: reason = date_changed | event_changed | payment_error | other, mô tả và tài khoản nhận tiền"""

    reason: Any = ""
    detail: Any = ""
    bankName: Any = None
    accountNo: Any = None
    accountName: Any = None


class AnswersIn(BaseModel):
    """Bước Bảng câu hỏi: người nhận vé + {mã câu hỏi: câu trả lời}"""

    buyer: Any = None
    answers: Any = None
