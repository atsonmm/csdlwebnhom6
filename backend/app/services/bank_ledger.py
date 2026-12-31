"""Đối soát tiền chuyển khoản (Admin): khoản SePay báo về mà không ra vé — thiếu tiền, trễ hạn, chuyển trùng, không rõ đơn.

Hệ thống KHÔNG tự chuyển tiền: Admin hoàn tay bằng app ngân hàng rồi đánh dấu ở đây."""
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, aliased

from app.models.payments import BankTransaction as Tx
from app.models.sales import Order
from app.models.users import User
from app.services import admin_tools
from app.utils.timefmt import iso_vn
from app.utils.validators import as_str

NOT_FOUND = "Không tìm thấy giao dịch"
FILTERS = {
    "open": (Tx.status != "matched", Tx.resolution.is_(None)),
    "done": (Tx.resolution.is_not(None),),
    "matched": (Tx.status == "matched",),
    "all": (),
}


def _json(tx: Tx, order: Order | None, buyer: User | None, admin_name: str | None) -> dict:
    return {"id": tx.id, "amount": tx.amount, "content": tx.content, "reference": tx.reference, "status": tx.status,
            "receivedAt": iso_vn(tx.received_at), "orderId": tx.order_id, "orderStatus": order.status if order else None,
            "buyer": {"name": buyer.name, "email": buyer.email, "phone": buyer.phone} if buyer else None,
            "resolution": tx.resolution, "resolvedAt": iso_vn(tx.resolved_at) if tx.resolved_at else None,
            "resolvedBy": admin_name, "note": tx.resolution_note}


def listing(db: Session, status: str, page: Any, tx_id: int | None = None) -> dict:
    """GET /admin/bank-transactions — mới trước, 20 dòng / trang; openCount / openAmount: phần còn chờ xử lý"""
    if status not in FILTERS:
        raise HTTPException(400, "Trạng thái không hợp lệ")
    p = int(page) if re.fullmatch(r"[0-9]{1,6}", str(page)) and int(page) >= 1 else 1
    conds = FILTERS[status] if tx_id is None else (Tx.id == tx_id,)
    admin = aliased(User)
    rows = db.execute(select(Tx, Order, User, admin.name).outerjoin(Order, Order.id == Tx.order_id)
                      .outerjoin(User, User.id == Order.user_id).outerjoin(admin, admin.id == Tx.resolved_by).where(*conds)
                      .order_by(Tx.received_at.desc(), Tx.id.desc())
                      .limit(admin_tools.PAGE_SIZE).offset((p - 1) * admin_tools.PAGE_SIZE)).all()
    count, amount = db.execute(select(func.count(), func.coalesce(func.sum(Tx.amount), 0)).where(*FILTERS["open"])).one()
    return {"items": [_json(*r) for r in rows], "total": db.scalar(select(func.count()).select_from(Tx).where(*conds)) or 0,
            "page": p, "pageSize": admin_tools.PAGE_SIZE, "openCount": count, "openAmount": int(amount)}


def resolve(db: Session, admin: User, raw_id: str, resolution: Any, note: Any) -> dict:
    """Đánh dấu đã hoàn tiền / bỏ qua — MỘT câu UPDATE có điều kiện: hai Admin bấm cùng lúc thì bên sau nhận 409,
    không hoàn hai lần. Người gọi commit."""
    if resolution not in ("refunded", "ignored"):
        raise HTTPException(400, "Cách xử lý không hợp lệ")
    text = " ".join(as_str(note).split())
    if not 3 <= len(text) <= 300:
        raise HTTPException(400, "Ghi chú cần 3–300 ký tự")
    if not re.fullmatch(r"[0-9]{1,10}", raw_id) or int(raw_id) > 2_147_483_647:
        raise HTTPException(404, NOT_FOUND)
    tx_id = int(raw_id)
    amount = db.scalar(update(Tx).where(Tx.id == tx_id, *FILTERS["open"])
                       .values(resolution=resolution, resolved_at=func.now(), resolved_by=admin.id, resolution_note=text)
                       .returning(Tx.amount).execution_options(synchronize_session=False))
    if amount is None:
        if db.scalar(select(Tx.id).where(Tx.id == tx_id)) is None:
            raise HTTPException(404, NOT_FOUND)
        raise HTTPException(409, "Giao dịch này đã ra vé hoặc đã được xử lý")
    refunded = resolution == "refunded"
    money = f"{amount:,} ₫".replace(",", ".")
    admin_tools.log(db, admin, "money_refund" if refunded else "money_ignore", "bank_transaction", tx_id,
                    f"{'Đánh dấu đã hoàn' if refunded else 'Bỏ qua khoản'} {money} chuyển khoản: {text}")
    db.expire_all()
    return {"transaction": listing(db, "all", 1, tx_id)["items"][0]}
