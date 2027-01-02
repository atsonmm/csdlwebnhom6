"""Chuyển khoản VietQR + tự xác nhận bằng webhook SePay (migration 0029).

Luồng: khách bấm "Tiếp tục thanh toán" → start() ghi mã giảm giá vào đơn đang giữ và trả mã QR (nội dung CK = mã đơn)
→ khách chuyển khoản → SePay gọi webhook → receive() ghi sổ bank_transactions và xác nhận đơn (sinh vé).

Ba chế độ theo cấu hình:
- chưa có BANK_CODE / BANK_ACCOUNT: thanh toán mô phỏng như trước;
- có tài khoản, chưa có SEPAY_WEBHOOK_KEY: hiện QR thật nhưng khách tự bấm "Tôi đã chuyển khoản" (không kiểm tra được);
- có đủ: vé CHỈ được sinh khi tiền về, mọi đường xác nhận khác bị chặn (guard_unpaid)."""
import logging
import re
import secrets
import unicodedata
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.payments import BankTransaction
from app.models.sales import Order
from app.models.users import User
from app.services import booking

log = logging.getLogger("ticketnhip.payments")

# Mã BIN của Napas cho các ngân hàng thường gặp: BANK_CODE → (BIN, tên hiển thị)
BANKS = {
    "VCB": ("970436", "Vietcombank"), "BIDV": ("970418", "BIDV"), "CTG": ("970415", "VietinBank"),
    "AGRIBANK": ("970405", "Agribank"), "MB": ("970422", "MB Bank"), "TCB": ("970407", "Techcombank"),
    "ACB": ("970416", "ACB"), "VPB": ("970432", "VPBank"), "TPB": ("970423", "TPBank"),
    "STB": ("970403", "Sacombank"), "VIB": ("970441", "VIB"), "MSB": ("970426", "MSB"), "OCB": ("970448", "OCB"),
}
# Mã đơn trong nội dung CK (ngân hàng hay chèn thêm chữ trước / sau). Lookahead: bắt được cả các đoạn chồng nhau
ORDER_CODE = re.compile(rf"(?=(TN[{booking.ALPHABET}]{{8}}))")


def bank() -> tuple[str, str] | None:
    """(BIN, tên ngân hàng) nếu đã cấu hình đủ tài khoản nhận tiền, không thì None"""
    if not settings.bank_account:
        return None
    found = BANKS.get(settings.bank_code.strip().upper())
    if found is None:
        log.error("BANK_CODE=%r không hợp lệ, chọn một trong: %s", settings.bank_code, ", ".join(BANKS))
    return found


def auto_confirm() -> bool:
    return bank() is not None and bool(settings.sepay_webhook_key.get_secret_value())


def public_config() -> dict | None:
    """Phần giao diện cần biết trước khi tạo mã QR; None = thanh toán mô phỏng"""
    return {"auto": auto_confirm(), "maxAmount": settings.pay_amount} if bank() else None


def amount_due(total: int) -> int:
    """Số tiền thật phải chuyển. PAY_AMOUNT > 0: bản demo chỉ thu tối đa chừng đó, dù giá vé cao hơn"""
    return min(total, settings.pay_amount) if settings.pay_amount > 0 else total


# ---------------------------------------------------------------- mã VietQR (EMVCo + Napas 247)
def _tlv(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def crc16(data: str) -> str:
    """CRC-16/CCITT-FALSE, 4 chữ số hex in hoa"""
    crc = 0xFFFF
    for byte in data.encode("ascii"):
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return f"{crc:04X}"


def vietqr(bin_code: str, account: str, amount: int, memo: str) -> str:
    receiver = _tlv("00", bin_code) + _tlv("01", account)
    merchant = _tlv("00", "A000000727") + _tlv("01", receiver) + _tlv("02", "QRIBFTTA")
    body = (_tlv("00", "01") + _tlv("01", "12") + _tlv("38", merchant) + _tlv("53", "704") + _tlv("54", str(amount))
            + _tlv("58", "VN") + _tlv("62", _tlv("08", memo)) + "6304")
    return body + crc16(body)


# ---------------------------------------------------------------- phía khách
def start(db: Session, user: User, order_id: str, coupon: Any) -> dict:
    """Chốt mã giảm giá vào đơn đang giữ rồi trả thông tin chuyển khoản. Kiểm tra đủ người nhận + câu trả lời TRƯỚC khi
    khách chuyển tiền, để tiền về là xác nhận được ngay."""
    receiver = bank()
    if receiver is None:
        raise HTTPException(409, "Chưa cấu hình tài khoản nhận chuyển khoản")
    if coupon:
        booking.lock_coupon_use(db, user.id)  # trước khoá dòng đơn, cùng thứ tự với confirm_order
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id).with_for_update())
    if order is None:
        raise HTTPException(404, "Không tìm thấy đơn giữ chỗ")
    if order.status != "pending" or order.expires_at <= db.scalar(select(func.clock_timestamp())):
        raise HTTPException(409, booking.HOLD_GONE)
    booking.check_ready(db, order)
    discount, code = booking.order_discount(db, order, coupon)
    order.discount, order.coupon_code, order.total = discount, code, order.subtotal - discount
    db.flush()
    amount = amount_due(order.total)
    if amount == 0:
        raise HTTPException(400, "Đơn 0 ₫ không cần chuyển khoản")
    return {"bank": receiver[1], "account": settings.bank_account, "holder": settings.bank_holder, "amount": amount,
            "total": order.total, "memo": order.id, "qr": vietqr(receiver[0], settings.bank_account, amount, order.id),
            "auto": auto_confirm()}


def guard_unpaid(db: Session, user: User, order_id: str, coupon: Any) -> None:
    """Đang bật tự xác nhận: khách không tự xác nhận được đơn còn phải trả tiền (kể cả gọi thẳng API)"""
    if not auto_confirm():
        return
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    if order is None or order.status != "pending":
        return  # confirm_order tự trả 404 / 409 / đơn đã trả
    discount, _ = booking.order_discount(db, order, coupon)
    if amount_due(order.subtotal - discount) > 0:
        raise HTTPException(402, "Chưa nhận được tiền chuyển khoản cho đơn này")


# ---------------------------------------------------------------- phía SePay
def check_key(header: str | None) -> None:
    """SePay gửi "Authorization: Apikey <khoá>". Chưa cấu hình khoá → từ chối tất cả"""
    expected = f"Apikey {settings.sepay_webhook_key.get_secret_value()}"
    if not auto_confirm() or not secrets.compare_digest((header or "").encode(), expected.encode()):
        raise HTTPException(401, "Khoá webhook không hợp lệ")


def _find_order(db: Session, content: str) -> Order | None:
    text = unicodedata.normalize("NFKD", content).upper()
    codes = list(dict.fromkeys(ORDER_CODE.findall(text)))
    return db.scalar(select(Order).where(Order.id.in_(codes)).limit(1)) if codes else None


def receive(db: Session, *, provider_id: int, amount: int, content: str, reference: str | None) -> Order | None:
    """Ghi một khoản tiền vào và xác nhận đơn tương ứng. Trả về đơn VỪA được xác nhận (để gửi email vé), không thì None.
    SePay có thể gửi lại cùng giao dịch: provider_id là duy nhất nên lần sau không làm gì.
    Tiền không khớp đơn nào vẫn được ghi sổ (status khác 'matched') để đối soát và hoàn tay."""
    tx_id = db.scalar(insert(BankTransaction)
                      .values(provider_id=provider_id, amount=amount, content=content[:500], reference=reference,
                              status="unknown")
                      .on_conflict_do_nothing(index_elements=["provider_id"]).returning(BankTransaction.id))
    if tx_id is None:
        return None
    tx = db.get(BankTransaction, tx_id)
    order = _find_order(db, content)
    paid = None
    if order is not None:
        tx.order_id = order.id
        if order.status == "paid":
            tx.status = "duplicate"
        elif amount < amount_due(order.total):
            tx.status = "short"
        else:
            try:
                with db.begin_nested():  # xác nhận lỗi thì chỉ huỷ phần xác nhận, dòng sổ tiền vẫn được lưu
                    done = booking.confirm_order(db, db.get(User, order.user_id), order.id, buyer=None, method="qr",
                                                 coupon=order.coupon_code)
                if getattr(done, "just_paid", False):
                    tx.status, paid = "matched", done
                else:
                    tx.status = "duplicate"
            except HTTPException as e:
                tx.status = "late"
                log.warning("Tiền về nhưng không xác nhận được đơn %s: %s", order.id, e.detail)
    db.flush()
    if tx.status != "matched":
        log.warning("Giao dịch SePay %s cần đối soát: %s", provider_id, tx.status)
    return paid
