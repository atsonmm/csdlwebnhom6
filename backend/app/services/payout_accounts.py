"""Tài khoản nhận tiền của Ban tổ chức: MỘT nơi duy nhất để lưu / đổi (PUT /organizer/payout): cần mật khẩu (nếu có) + mã gửi qua email.

Yêu cầu rút tiền luôn chuyển về tài khoản này (withdrawals.request chụp lại lúc gửi). Form tạo / sửa sự kiện không ghi vào đây.
"""
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.middlewares.ratelimit import LoginLimiter
from app.models.payouts import ResaleWithdrawal, SellerPayoutAccount, Withdrawal
from app.models.users import Organizer, User
from app.services import payments
from app.utils.security import NO_PASSWORD, verify_password
from app.utils.textnorm import normalize_vi
from app.utils.validators import as_str, raw_str

# Ngân hàng nhận chuyển khoản nhanh qua VietQR (api.vietqr.io/v2/banks, transferSupported = 1, bỏ ví điện tử): tên → mã BIN.
# Tên phải trùng frontend/src/constants/banks.js (tests/test_payout_account.py kiểm). Tách khỏi payments.BANKS (BANK_CODE của sàn).
BANKS = {
    "Vietcombank": "970436", "VietinBank": "970415", "BIDV": "970418", "Agribank": "970405", "MB Bank": "970422",
    "Techcombank": "970407", "ACB": "970416", "VPBank": "970432", "TPBank": "970423", "Sacombank": "970403",
    "HDBank": "970437", "VIB": "970441", "SHB": "970443", "OCB": "970448", "MSB": "970426", "SeABank": "970440",
    "Eximbank": "970431", "LPBank": "970449", "Nam A Bank": "970428", "ABBANK": "970425", "Bac A Bank": "970409",
    "PVcomBank": "970412", "VietABank": "970427", "NCB": "970419", "KienlongBank": "970452", "BVBank": "970454",
    "Saigonbank": "970400", "PGBank": "970430", "BaoViet Bank": "970438", "VietBank": "970433", "SCB": "970429",
    "MBV": "970414", "CBBank": "970444", "Co-opBank": "970446", "Shinhan Bank": "970424", "Woori Bank": "970457",
    "Indovina Bank": "970434", "CIMB": "422589", "Cake": "546034", "Ubank": "546035", "Timo": "963388",
}
PENDING_MSG = "Đang có yêu cầu rút tiền chờ xử lý, chưa thể đổi tài khoản nhận tiền"


def _key(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", normalize_vi(name))


_BY_KEY = {_key(n): b for n, b in BANKS.items()} | {_key(code): b for code, (b, _n) in payments.BANKS.items()}


def bin_of(bank_name: str) -> str | None:
    """Mã BIN theo tên đã lưu (hồ sơ cũ gõ tay: chịu khác hoa thường, dấu cách); lạ → None"""
    return _BY_KEY.get(_key(bank_name))


def clean_holder(raw: Any) -> str:
    """Tên chủ tài khoản như ngân hàng in: HOA, không dấu"""
    return " ".join(normalize_vi(as_str(raw)).upper().split())


def view(db: Session, user: User) -> dict:
    """Phần hiện trên trang Rút tiền: chỉ 4 số cuối"""
    org = db.get(Organizer, user.id)
    saved = org is not None and bool(org.bank_account_number)
    return {"hasPassword": user.password_hash != NO_PASSWORD,
            "account": {"bankName": org.bank_name, "last4": org.bank_account_number[-4:],
                        "accountHolder": org.bank_account_holder} if saved else None}


def checked(user: User, body: Any, limiter: LoginLimiter) -> tuple[str, str, str]:
    """(ngân hàng, số tài khoản, chủ tài khoản) đã kiểm + đúng mật khẩu. Dùng chung cho Ban tổ chức và người bán lại vé"""
    bank = as_str(body.bankName).strip()
    if bank not in BANKS:
        raise HTTPException(400, "Vui lòng chọn ngân hàng trong danh sách")
    number = re.sub(r"[ .\-]", "", as_str(body.accountNumber))
    if not re.fullmatch(r"[0-9]{6,20}", number):
        raise HTTPException(400, "Số tài khoản chỉ gồm 6–20 chữ số")
    holder = clean_holder(body.accountHolder)
    if not re.fullmatch(r"[A-Z0-9 .,&()/\-]{2,60}", holder):
        raise HTTPException(400, "Vui lòng nhập tên chủ tài khoản")
    if user.password_hash != NO_PASSWORD:  # tài khoản Google không có mật khẩu: chỉ dựa vào mã gửi tới email Google
        key = f"payout|{user.id}"
        limiter.check(key)
        if not verify_password(raw_str(body.password), user.password_hash):
            limiter.fail(key)
            raise HTTPException(400, "Mật khẩu không đúng")
        limiter.clear(key)
    return bank, number, holder


def save(db: Session, user: User, body: Any, limiter: LoginLimiter) -> dict:
    """Lưu / đổi tài khoản nhận tiền. Khoá dòng organizers (như withdrawals.request) rồi mới xem còn yêu cầu chờ: đổi tài khoản
    và gửi yêu cầu rút cùng lúc thì xếp hàng. Người gọi commit."""
    bank, number, holder = checked(user, body, limiter)
    org = db.scalar(select(Organizer).where(Organizer.user_id == user.id).with_for_update()
                    .execution_options(populate_existing=True))
    if org is None:
        raise HTTPException(404, "Không tìm thấy Ban tổ chức")
    if db.scalar(select(Withdrawal.id).where(Withdrawal.organizer_id == user.id, Withdrawal.status == "pending").limit(1)):
        raise HTTPException(409, PENDING_MSG)
    org.bank_name, org.bank_account_number, org.bank_account_holder, org.bank_branch = bank, number, holder, None
    db.flush()
    return view(db, user)


# ---------------------------------------------------------------- người bán lại vé (PUT /resale/payout)
def seller_view(db: Session, user: User) -> dict:
    """Như view() nhưng cho tài khoản nhận tiền bán lại vé"""
    acc = db.get(SellerPayoutAccount, user.id)
    return {"hasPassword": user.password_hash != NO_PASSWORD,
            "account": {"bankName": acc.bank_name, "last4": acc.bank_account_number[-4:],
                        "accountHolder": acc.bank_account_holder} if acc else None}


def save_seller(db: Session, user: User, body: Any, limiter: LoginLimiter) -> SellerPayoutAccount:
    """Lưu / đổi tài khoản nhận tiền bán lại. Khoá dòng users (như resale_payouts.request) rồi mới xem còn yêu cầu chờ"""
    bank, number, holder = checked(user, body, limiter)
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    if db.scalar(select(ResaleWithdrawal.id).where(ResaleWithdrawal.user_id == user.id, ResaleWithdrawal.status == "pending").limit(1)):
        raise HTTPException(409, PENDING_MSG)
    acc = db.get(SellerPayoutAccount, user.id, populate_existing=True) or SellerPayoutAccount(user_id=user.id)
    acc.bank_name, acc.bank_account_number, acc.bank_account_holder = bank, number, holder
    db.add(acc)
    db.flush()
    return acc
