"""Body request của nhóm API thanh toán"""
from typing import Any

from pydantic import BaseModel, Field


class PaymentStartIn(BaseModel):
    coupon: Any = ""


class SepayIn(BaseModel):
    """Các trường SePay gửi mà mình dùng (các trường khác bị bỏ qua)"""

    id: int = Field(ge=1, le=2**63 - 1)
    transferType: str
    transferAmount: int = Field(ge=0, le=2**63 - 1)
    content: str | None = ""
    referenceCode: str | None = Field(default=None, max_length=100)
