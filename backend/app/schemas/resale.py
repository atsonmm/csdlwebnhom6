"""Body request (Pydantic) của chợ vé bán lại — kiểm tra chi tiết ở services/resale.py"""
from typing import Any

from pydantic import BaseModel


class ListingIn(BaseModel):
    ticketCodes: Any = None  # mã vé của chính người bán (cùng suất, cùng hạng)
    price: Any = None  # giá mỗi vé, ≤ giá gốc
    allowPartial: Any = True  # cho người mua mua lẻ


class PriceIn(BaseModel):
    price: Any = None  # giá mới mỗi vé, ≤ giá gốc


class BuyIn(BaseModel):
    qty: Any = None  # mua lẻ vé khu đứng / loại vé: số vé
    seatIds: Any = None  # mua lẻ vé ghế: mã ghế (KHÔNG dùng mã vé — mã vé là mã check-in)
    method: Any = None
    buyer: Any = None


class HoldIn(BaseModel):
    price: Any = None  # giá mỗi vé người mua đang thấy; khác giá hiện tại của tin → 409 (không gửi = không kiểm)
    qty: Any = None  # mua lẻ vé khu đứng / loại vé: số vé
    seatIds: Any = None  # mua lẻ vé ghế: mã ghế


class ResaleWithdrawalIn(BaseModel):
    amount: Any = None
    bankName: Any = None
    accountNo: Any = None
    accountName: Any = None
    code: Any = None  # mã xác nhận gửi qua email; không có = xin mã
