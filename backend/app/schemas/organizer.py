"""Body request (Pydantic) của nhóm API organizer — tách từ routers/organizer.py"""
from typing import Any
from pydantic import BaseModel


class CheckinIn(BaseModel):
    code: Any = None

class CancelIn(BaseModel):
    reason: Any = None

class WithdrawalIn(BaseModel):
    """Chỉ số tiền: tiền luôn về tài khoản đã lưu (PUT /organizer/payout)"""
    amount: Any = None
    code: Any = None  # mã xác nhận gửi qua email; không có = xin mã


class PayoutAccountIn(BaseModel):
    bankName: Any = None
    accountNumber: Any = None
    accountHolder: Any = None
    password: Any = None
    code: Any = None


class ReasonIn(BaseModel):
    reason: Any = None


class LockIn(BaseModel):
    locked: Any = None
    reason: Any = None


class DecideWithdrawalIn(BaseModel):
    decision: Any = None
    note: Any = None


class ResolveMoneyIn(BaseModel):
    resolution: Any = None
    note: Any = None


class VenueMapSpecIn(BaseModel):
    """Spec v3 của trình dựng sơ đồ vector (0014); kiểm tra chi tiết ở services/map_builder.validate_spec"""
    version: Any = None
    name: Any = ""
    imageUrl: Any = None  # ảnh nền tham khảo (POST /organizer/upload?kind=map), không bắt buộc
    showImage: Any = None  # true → người mua cũng thấy ảnh nền (mờ) dưới sơ đồ
    imageOpacity: Any = None  # độ rõ ảnh nền 0.05–1
    height: Any = None  # khung rộng 1000 × cao height (300–1600)
    groups: Any = None  # [{label, color, maxPerOrder, perks}]
    decor: Any = None  # [{kind: stage|block, label, points} | {kind: label, label, x, y, size}]
    zones: Any = None  # [{label, group, kind: standing, points, capacity} | {label, group, kind: seated, points?, seating}]

    def spec(self) -> dict:
        return {k: v for k, v in self.model_dump().items() if v is not None}
