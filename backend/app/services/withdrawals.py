"""Rút tiền của Ban tổ chức (Task E1) — số dư và yêu cầu rút; Admin duyệt ở Task E2.

Số dư (theo từng sự kiện của BTC, phí sàn tính riêng từng sự kiện bằng manage.fee_of):
- settledNet: thực nhận của các sự kiện ĐÃ DIỄN (phase 'ended') — chỉ phần này rút được;
- held: thực nhận của các sự kiện chưa diễn (còn có thể bị huỷ → hoàn tiền), đang tạm giữ;
- available = settledNet − pending − paid (sự kiện đã diễn không huỷ được nên không bao giờ âm).
"""
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.catalog import Event, Show
from app.models.payouts import Withdrawal
from app.models.sales import Order
from app.models.users import Organizer, User
from app.services import manage, sql_queries
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str

MIN_AMOUNT = 50_000
NOT_ENOUGH = "Số dư khả dụng không đủ"
AMOUNT_MSG = "Số tiền rút tối thiểu 50.000 ₫"
BANK_MSG = "Vui lòng nhập tên ngân hàng"
ACCOUNT_NO_MSG = "Số tài khoản chỉ gồm 6–20 chữ số"
ACCOUNT_NAME_MSG = "Vui lòng nhập tên chủ tài khoản"
NO_ACCOUNT_MSG = "Bạn chưa lưu tài khoản nhận tiền"
REF_MSG = "Mã giao dịch ngân hàng gồm 4–40 chữ và số"
REF_RE = re.compile(r"[A-Z0-9._/\-]{4,40}")
ACCOUNT_NO_RE = re.compile(r"[0-9]{6,20}")  # chỉ chữ số ASCII


def _after_lock() -> None:
    """Móc chạy ngay sau khi khoá dòng organizers — mặc định không làm gì; test đồng thời dùng để giữ khoá"""


def _zero() -> dict:
    return {"settledNet": 0, "held": 0, "pending": 0, "paid": 0, "available": 0}


def balances(db: Session, organizer_ids: list[int] | None = None) -> dict[int, dict]:
    """Số dư của nhiều BTC một lượt (None = mọi BTC) — MỘT truy vấn Q8 withdrawal_balance.sql (CTE + SUM FILTER)"""
    out: dict[int, dict] = {oid: _zero() for oid in (organizer_ids or [])}
    for r in sql_queries.run(db, "withdrawal_balance", orgs=list(organizer_ids) if organizer_ids is not None else None,
                             fee_rate=manage.FEE_RATE, now=manage.now_utc()):
        out[r["organizer_id"]] = {"settledNet": int(r["settled"]), "held": int(r["held"]), "pending": int(r["pending"]),
                                  "paid": int(r["paid"]), "available": 0}
    for b in out.values():
        b["available"] = max(b["settledNet"] - b["pending"] - b["paid"], 0)
    return out


def balance(db: Session, organizer_id: int) -> dict:
    return balances(db, [organizer_id])[organizer_id]


def events_of(db: Session, organizer_id: int) -> list[dict]:
    """Bảng kê số dư theo từng sự kiện (mới diễn trước): cộng net theo state = settledNet / held của balance()"""
    last = select(func.max(Show.starts_at)).where(Show.event_id == Event.id).correlate(Event).scalar_subquery()
    rows = db.execute(
        select(Event, last.label("last_start"), func.sum(Order.total).label("revenue"))
        .join(Order, Order.event_id == Event.id)
        .where(Event.organizer_id == organizer_id, Event.status == "approved", Order.status == "paid", Order.kind == "primary")
        .group_by(Event.id).order_by(last.desc(), Event.id.desc())).all()
    now, out = manage.now_utc(), []
    for ev, last_start, revenue in rows:
        revenue = int(revenue)
        fee = manage.fee_of(revenue)
        out.append({"eventId": ev.id, "title": ev.title, "lastShowAt": iso_vn(last_start), "revenue": revenue, "fee": fee,
                    "net": revenue - fee, "state": "settled" if manage.phase_of(ev, last_start, now) == "ended" else "held"})
    return out


def code_of(withdrawal_id: int) -> str:
    return f"RT-{withdrawal_id:06d}"


def memo_of(withdrawal_id: int) -> str:
    """Nội dung chuyển khoản: chỉ chữ và số (nhiều ngân hàng bỏ dấu gạch)"""
    return code_of(withdrawal_id).replace("-", "")


def to_json(w: Withdrawal, org_name: str | None = None) -> dict:
    out = {"id": w.id, "code": code_of(w.id), "amount": w.amount, "bankName": w.bank_name, "accountNo": w.account_no,
           "accountName": w.account_name, "status": w.status, "note": w.note,
           "createdAt": iso_vn(w.created_at), "processedAt": iso_vn(w.processed_at)}
    if org_name is not None:
        out["orgName"] = org_name
    return out


def list_for(db: Session, organizer_id: int) -> list[Withdrawal]:
    return list(db.scalars(select(Withdrawal).where(Withdrawal.organizer_id == organizer_id)
                           .order_by(Withdrawal.created_at.desc(), Withdrawal.id.desc())))


def _text(v: Any, lo: int, hi: int) -> str | None:
    if not isinstance(v, str):
        return None
    s = " ".join(as_str(v).split())
    return s if lo <= len(s) <= hi else None


def _amount(body: dict) -> int:
    amount = manage._int(body.get("amount"))
    if amount is None or amount < MIN_AMOUNT:
        raise HTTPException(400, AMOUNT_MSG)
    return amount


def _validate(body: dict) -> dict:
    """Số tiền + tài khoản gõ tay — chỉ còn dùng cho rút tiền BÁN LẠI VÉ (resale_payouts)"""
    return {"amount": _amount(body), **bank_account(body)}


def bank_account(body: dict) -> dict:
    """Tài khoản nhận tiền gõ tay: rút tiền bán lại và hoàn tiền đơn"""
    bank = _text(body.get("bankName"), 2, 60)
    if bank is None:
        raise HTTPException(400, BANK_MSG)
    acc_no = body.get("accountNo")
    if not isinstance(acc_no, str) or not ACCOUNT_NO_RE.fullmatch(acc_no.strip()):
        raise HTTPException(400, ACCOUNT_NO_MSG)
    acc_name = _text(body.get("accountName"), 2, 60)
    if acc_name is None:
        raise HTTPException(400, ACCOUNT_NAME_MSG)
    return {"bank_name": bank, "account_no": acc_no.strip(), "account_name": acc_name}


def request(db: Session, organizer_id: int, body: Any) -> Withdrawal:
    """Tạo yêu cầu rút về tài khoản ĐÃ LƯU của Ban tổ chức (chụp lại vào yêu cầu; số tài khoản gửi kèm bị bỏ qua). Khoá dòng organizers FOR UPDATE TRƯỚC khi tính số dư: hai yêu cầu của cùng BTC xếp hàng,
    bên sau thấy khoản 'pending' của bên trước → không rút quá số dư. Người gọi commit (lỗi → rollback)."""
    data = body if isinstance(body, dict) else body.model_dump()
    amount = _amount(data)
    org = db.scalar(select(Organizer).where(Organizer.user_id == organizer_id).with_for_update()
                    .execution_options(populate_existing=True))
    if org is None:
        raise HTTPException(404, "Không tìm thấy Ban tổ chức")
    _after_lock()
    if not org.bank_account_number:
        raise HTTPException(409, NO_ACCOUNT_MSG)
    if amount > balance(db, organizer_id)["available"]:
        raise HTTPException(409, NOT_ENOUGH)
    w = Withdrawal(organizer_id=organizer_id, amount=amount, bank_name=org.bank_name, account_no=org.bank_account_number,
                   account_name=org.bank_account_holder)
    db.add(w)
    db.flush()
    db.refresh(w)
    return w


# ---------------------------------------------------------------- Admin duyệt (Task E2)
STATUSES = ("pending", "paid", "rejected")
NOT_FOUND = "Không tìm thấy yêu cầu rút tiền"
ALREADY_DONE = "Yêu cầu này đã được xử lý"
NOTE_MSG = "Vui lòng nhập lý do từ chối (3–300 ký tự)"
ID_RE = re.compile(r"[0-9]{1,10}")


def admin_list(db: Session, status: str) -> list[dict]:
    """Yêu cầu rút tiền toàn sàn kèm tên BTC và số dư khả dụng hiện tại của BTC đó (để Admin đối chiếu).
    Chờ xử lý: cũ trước (hàng đợi); còn lại: mới trước."""
    if status not in (*STATUSES, "all"):
        raise HTTPException(400, "Trạng thái không hợp lệ")
    q = select(Withdrawal, Organizer.org_name, User.name).join(Organizer, Organizer.user_id == Withdrawal.organizer_id)\
        .outerjoin(User, User.id == Withdrawal.processed_by)
    if status != "all":
        q = q.where(Withdrawal.status == status)
    q = q.order_by(Withdrawal.created_at, Withdrawal.id) if status == "pending" else         q.order_by(Withdrawal.created_at.desc(), Withdrawal.id.desc())
    rows = db.execute(q).all()
    bal = balances(db, list({w.organizer_id for w, _, _ in rows})) if rows else {}
    return [to_json(w, name) | {"organizerId": w.organizer_id, "orgAvailable": bal[w.organizer_id]["available"],
                                   "covered": _covered(bal[w.organizer_id]), "orgBalance": bal[w.organizer_id], "processedBy": by}
            | ({"transfer": transfer(w, memo_of(w.id))} if w.status == "pending" else {}) for w, name, by in rows]


def _covered(b: dict) -> bool:
    """Tiền đã quyết toán còn đủ trả các yêu cầu đang chờ? (available bị chặn ở 0 nên không cho biết thiếu, vd đơn vừa hoàn tiền)"""
    return b["settledNet"] - b["paid"] >= b["pending"]


def transfer(w: Any, memo: str) -> dict:
    """Để Admin chuyển khoản không phải gõ tay: nội dung + mã VietQR theo tài khoản chụp trong yêu cầu (ngân hàng lạ → qr None).
    Dùng chung cho yêu cầu của Ban tổ chức và của người bán lại vé (resale_payouts)."""
    from app.services import payments, payout_accounts  # import muộn: payout_accounts → payments → booking

    bank_bin = payout_accounts.bin_of(w.bank_name)
    return {"memo": memo, "qr": payments.vietqr(bank_bin, w.account_no, w.amount, memo) if bank_bin else None}


def parse_id(raw: str) -> int:
    if not ID_RE.fullmatch(raw) or int(raw) > 2_147_483_647:
        raise HTTPException(404, NOT_FOUND)
    return int(raw)


def decide(db: Session, admin: Any, withdrawal_id: int, decision: Any, note: Any) -> dict:
    """Đánh dấu đã chuyển / từ chối — MỘT câu UPDATE có điều kiện status = 'pending' (khoá dòng tới khi commit):
    hai Admin bấm cùng lúc thì bên sau chờ khoá, đọc lại thấy không còn 'pending' → 409. Người gọi commit."""
    if decision not in ("paid", "rejected"):
        raise HTTPException(400, "Quyết định không hợp lệ")
    text = " ".join(as_str(note).split())
    if decision == "rejected" and not 3 <= len(text) <= 300:
        raise HTTPException(400, NOTE_MSG)
    # Đối chiếu bằng nội dung chuyển khoản memo_of(id) có sẵn trong mã QR; mã giao dịch ngân hàng (cột note) là tuỳ chọn
    if decision == "paid" and text:
        text = text.replace(" ", "").upper()
        if not REF_RE.fullmatch(text):
            raise HTTPException(400, REF_MSG)
        # hai admin nhập cùng một mã cho hai yêu cầu: xếp hàng theo mã tới khi bên trước commit
        db.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"rut-tien:{text}"))))
        _after_lock()
        used = db.scalar(select(Withdrawal.id).where(Withdrawal.status == "paid", Withdrawal.note == text,
                                                     Withdrawal.id != withdrawal_id).limit(1))
        if used:
            raise HTTPException(400, f"Mã giao dịch này đã dùng cho yêu cầu {code_of(used)}")
    w = db.scalar(update(Withdrawal).where(Withdrawal.id == withdrawal_id, Withdrawal.status == "pending")
                  .values(status=decision, note=text or None, processed_at=func.now(), processed_by=admin.id)
                  .returning(Withdrawal).execution_options(populate_existing=True))
    if w is None:
        exists = db.scalar(select(Withdrawal.id).where(Withdrawal.id == withdrawal_id))
        raise HTTPException(409 if exists else 404, ALREADY_DONE if exists else NOT_FOUND)
    _after_lock()
    org_name = db.scalar(select(Organizer.org_name).where(Organizer.user_id == w.organizer_id))
    return {"withdrawal": to_json(w, org_name)}
