"""Tiền bán lại vé theo mô hình escrow (spec docs/specs/2026-11-22-resale-escrow-design.md).

Dòng tiền (thanh toán là mô phỏng, nhưng sổ ghi đúng như thật):
1. Người mua lại thanh toán → sàn GIỮ tiền; cùng transaction ghi một dòng resale_earnings (gross, fee, net) cho người bán.
2. Tiền ở trạng thái GIỮ (held) tới khi sự kiện diễn xong (ngày VN của suất cuối < hôm nay), rồi thành RÚT ĐƯỢC (settled).
3. Đơn mua lại bị hoàn hoặc sự kiện bị huỷ → dòng sổ không còn tính (xem sql/queries/resale_balance.sql).
4. Người bán gửi yêu cầu rút về tài khoản ĐÃ LƯU (payout_accounts.save_seller, chụp lại vào yêu cầu), Admin duyệt đã chuyển / từ chối.
available = settled − pending − paid; yêu cầu rút khoá dòng users FOR UPDATE trước khi đọc số dư → không rút quá.
"""
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.catalog import Event, Show
from app.models.payouts import ResaleEarning, ResaleWithdrawal, SellerPayoutAccount
from app.models.resale import ResaleListing
from app.models.sales import Order
from app.models.users import User
from app.services import manage, sql_queries, withdrawals
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str

NOT_ENOUGH = withdrawals.NOT_ENOUGH
NOT_FOUND = withdrawals.NOT_FOUND
ALREADY_DONE = withdrawals.ALREADY_DONE
NOTE_MSG = withdrawals.NOTE_MSG


def _after_lock() -> None:
    """Móc chạy ngay sau khi khoá dòng users — mặc định không làm gì; test đồng thời dùng để giữ khoá"""


def record_earning(db: Session, listing: ResaleListing, order: Order, qty: int) -> ResaleEarning:
    """Ghi sổ cho một đơn mua lại vừa thanh toán (gọi trong complete_transfer, cùng transaction). fee_pct lấy từ tin
    (chụp lúc đăng bán); phí mỗi vé làm tròn xuống như resale.fee_of → net luôn bằng gross − fee."""
    gross = listing.price * qty
    fee = (listing.price * listing.fee_pct // 100) * qty
    e = ResaleEarning(listing_id=listing.id, order_id=order.id, seller_id=listing.seller_id, event_id=listing.event_id,
                      qty=qty, gross=gross, fee=fee, net=gross - fee)
    db.add(e)
    db.flush()
    return e


def fee_total(db: Session, *where) -> int:
    """Phí bán lại sàn thu được. Cùng luật với sổ người bán: đơn mua lại bị hoàn hoặc sự kiện bị huỷ thì không tính.
    where: điều kiện thêm trên Order / Event (khoảng ngày, ban tổ chức, sự kiện)"""
    return int(db.scalar(
        select(func.coalesce(func.sum(ResaleEarning.fee), 0))
        .join(Order, Order.id == ResaleEarning.order_id).join(Event, Event.id == ResaleEarning.event_id)
        .where(Order.status == "paid", Event.status == "approved", *where)))


def _zero() -> dict:
    return {"held": 0, "settled": 0, "pending": 0, "paid": 0, "available": 0}


def balances(db: Session, user_ids: list[int] | None = None) -> dict[int, dict]:
    """Số dư của nhiều người bán một lượt (None = mọi người) — MỘT truy vấn Q9 resale_balance.sql"""
    out: dict[int, dict] = {uid: _zero() for uid in (user_ids or [])}
    for r in sql_queries.run(db, "resale_balance", users=list(user_ids) if user_ids is not None else None,
                             now=manage.now_utc()):
        out[r["seller_id"]] = {"held": int(r["held"]), "settled": int(r["settled"]), "pending": int(r["pending"]),
                               "paid": int(r["paid"]), "available": 0}
    for b in out.values():
        b["available"] = max(b["settled"] - b["pending"] - b["paid"], 0)
    return out


def balance(db: Session, user_id: int) -> dict:
    return balances(db, [user_id])[user_id]


def ledger(db: Session, user_id: int) -> list[dict]:
    """Sổ của người bán, mới trước. status: held (chờ sự kiện diễn xong) | settled (rút được) | void (đơn bị hoàn / sự kiện huỷ)"""
    now = manage.now_utc()
    rows = db.execute(
        select(ResaleEarning, Event.title, Event.status, Order.status,
               select(func.max(Show.starts_at)).where(Show.event_id == ResaleEarning.event_id).correlate(ResaleEarning)
               .scalar_subquery())
        .join(Event, Event.id == ResaleEarning.event_id).join(Order, Order.id == ResaleEarning.order_id)
        .where(ResaleEarning.seller_id == user_id)
        .order_by(ResaleEarning.created_at.desc(), ResaleEarning.id.desc())).all()
    out = []
    for e, title, ev_status, order_status, last_start in rows:
        if ev_status != "approved" or order_status != "paid":
            status = "void"
        else:
            ended = last_start.astimezone(manage.VN).date() < now.astimezone(manage.VN).date()
            status = "settled" if ended else "held"
        out.append({"id": e.id, "listingId": e.listing_id, "orderId": e.order_id, "eventTitle": title, "qty": e.qty,
                    "gross": e.gross, "fee": e.fee, "net": e.net, "status": status, "createdAt": iso_vn(e.created_at)})
    return out


def code_of(withdrawal_id: int) -> str:
    """RB (rút tiền bán lại), khác RT của Ban tổ chức: hai bảng trùng số id, sao kê phải phân biệt được"""
    return f"RB-{withdrawal_id:06d}"


def memo_of(withdrawal_id: int) -> str:
    return code_of(withdrawal_id).replace("-", "")


def to_json(w: ResaleWithdrawal, user_name: str | None = None) -> dict:
    out = {"id": w.id, "code": code_of(w.id), "amount": w.amount, "bankName": w.bank_name, "accountNo": w.account_no,
           "accountName": w.account_name, "status": w.status, "note": w.note,
           "createdAt": iso_vn(w.created_at), "processedAt": iso_vn(w.processed_at)}
    if user_name is not None:
        out["userName"] = user_name
    return out


def list_for(db: Session, user_id: int) -> list[ResaleWithdrawal]:
    return list(db.scalars(select(ResaleWithdrawal).where(ResaleWithdrawal.user_id == user_id)
                           .order_by(ResaleWithdrawal.created_at.desc(), ResaleWithdrawal.id.desc())))


def request(db: Session, user: User, body: Any) -> ResaleWithdrawal:
    """Tạo yêu cầu rút về tài khoản đã lưu (số tài khoản gửi kèm bị bỏ qua).
    Khoá dòng users FOR UPDATE TRƯỚC khi tính số dư: hai yêu cầu của cùng người xếp hàng, bên sau
    thấy khoản 'pending' của bên trước → không rút quá số dư. Người gọi commit (lỗi → rollback)."""
    data = body if isinstance(body, dict) else body.model_dump()
    amount = withdrawals._amount(data)
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    _after_lock()
    acc = db.get(SellerPayoutAccount, user.id, populate_existing=True)
    if acc is None:
        raise HTTPException(409, withdrawals.NO_ACCOUNT_MSG)
    if amount > balance(db, user.id)["available"]:
        raise HTTPException(409, NOT_ENOUGH)
    w = ResaleWithdrawal(user_id=user.id, amount=amount, bank_name=acc.bank_name, account_no=acc.bank_account_number,
                         account_name=acc.bank_account_holder)
    db.add(w)
    db.flush()
    db.refresh(w)
    return w


# ---------------------------------------------------------------- Admin
def admin_list(db: Session, status: str) -> list[dict]:
    """Yêu cầu rút tiền bán lại toàn sàn kèm tên người bán và số dư rút được hiện tại (để Admin đối chiếu)"""
    if status not in (*withdrawals.STATUSES, "all"):
        raise HTTPException(400, "Trạng thái không hợp lệ")
    q = select(ResaleWithdrawal, User.name).join(User, User.id == ResaleWithdrawal.user_id)
    if status != "all":
        q = q.where(ResaleWithdrawal.status == status)
    q = (q.order_by(ResaleWithdrawal.created_at, ResaleWithdrawal.id) if status == "pending"
         else q.order_by(ResaleWithdrawal.created_at.desc(), ResaleWithdrawal.id.desc()))
    rows = db.execute(q).all()
    bal = balances(db, list({w.user_id for w, _ in rows})) if rows else {}
    return [to_json(w, name) | {"userId": w.user_id, "userAvailable": bal[w.user_id]["available"],
                                "covered": _covered(bal[w.user_id]), "userBalance": bal[w.user_id]}
            | ({"transfer": withdrawals.transfer(w, memo_of(w.id))} if w.status == "pending" else {}) for w, name in rows]


def _covered(b: dict) -> bool:
    """Tiền đã giải ngân còn đủ trả các yêu cầu đang chờ? (available bị chặn ở 0 nên không cho biết thiếu)"""
    return b["settled"] - b["paid"] >= b["pending"]


def decide(db: Session, admin: Any, withdrawal_id: int, decision: Any, note: Any) -> dict:
    """Đánh dấu đã chuyển / từ chối — MỘT câu UPDATE có điều kiện status = 'pending' (như withdrawals.decide)"""
    if decision not in ("paid", "rejected"):
        raise HTTPException(400, "Quyết định không hợp lệ")
    text = " ".join(as_str(note).split())
    if decision == "rejected" and not 3 <= len(text) <= 300:
        raise HTTPException(400, NOTE_MSG)
    if len(text) > 300:
        raise HTTPException(400, "Ghi chú tối đa 300 ký tự")
    w = db.scalar(update(ResaleWithdrawal).where(ResaleWithdrawal.id == withdrawal_id, ResaleWithdrawal.status == "pending")
                  .values(status=decision, note=text or None, processed_at=func.now(), processed_by=admin.id)
                  .returning(ResaleWithdrawal).execution_options(populate_existing=True))
    if w is None:
        exists = db.scalar(select(ResaleWithdrawal.id).where(ResaleWithdrawal.id == withdrawal_id))
        raise HTTPException(409 if exists else 404, ALREADY_DONE if exists else NOT_FOUND)
    _after_lock()
    return {"withdrawal": to_json(w, db.scalar(select(User.name).where(User.id == w.user_id)))}
