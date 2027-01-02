"""Chuyển khoản VietQR + webhook SePay (migration 0029)"""
import pytest
from pydantic import SecretStr
from sqlalchemy import func, select, text, update

from app.config.settings import settings
from app.models.payments import BankTransaction
from app.models.sales import Order, Ticket
from app.services import payments
from app.models.audit import AdminAudit
from app.models.users import User
from tests.booking_helpers import login, make_customer
from tests.resale_helpers import LIST_EVENT, future_show

KEY = "khoa-thu"
BUYER = {"name": "Người Nhận", "email": "nhan@hold.test", "phone": "0912345678"}


@pytest.fixture(autouse=True)
def bank_on(monkeypatch, no_real_bank):
    monkeypatch.setattr(settings, "bank_code", "MB")
    monkeypatch.setattr(settings, "bank_account", "0123456789")
    monkeypatch.setattr(settings, "bank_holder", "NGUYEN VAN A")
    monkeypatch.setattr(settings, "pay_amount", 5000)
    monkeypatch.setattr(settings, "sepay_webhook_key", SecretStr(KEY))


@pytest.fixture(autouse=True)
def clean(api, api_db):
    yield
    api.cookies.clear()
    api_db.rollback()
    api_db.execute(text("DELETE FROM bank_transactions"))
    api_db.execute(text("DELETE FROM admin_audit_log WHERE action LIKE 'money_%'"))
    api_db.execute(text("DELETE FROM orders WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@pay.test')"))
    api_db.execute(text("DELETE FROM users WHERE email LIKE '%@pay.test'"))
    api_db.execute(text("UPDATE tier_stock SET sold = 0"))
    api_db.commit()


def held(api, db, *, answered: bool = True) -> str:
    """Khách đăng nhập, giữ 2 vé, đã qua bước Bảng câu hỏi → mã đơn"""
    make_customer(db, "khach@pay.test")
    login(api, "khach@pay.test")
    r = api.post("/api/orders/hold", json={"slug": LIST_EVENT, "showId": future_show(db, LIST_EVENT),
                                           "items": [{"tierId": "thuong", "qty": 2}]})
    assert r.status_code == 201, r.text
    oid = r.json()["hold"]["id"]
    if answered:
        qs = api.get(f"/api/events/{LIST_EVENT}/questions").json()["questions"]
        answers = {q["id"]: "true" for q in qs if q["kind"] == "consent"}
        assert api.post(f"/api/orders/{oid}/answers", json={"buyer": BUYER, "answers": answers}).status_code == 200
    return oid


def hook(api, content: str, amount: int = 5000, tx: int = 1, key: str = KEY, kind: str = "in"):
    return api.post("/api/payments/sepay", headers={"Authorization": f"Apikey {key}"},
                    json={"id": tx, "gateway": "MBBank", "transactionDate": "2026-12-29 20:00:00", "accountNumber": "0123456789",
                          "code": None, "content": content, "transferType": kind, "transferAmount": amount,
                          "accumulated": 0, "subAccount": None, "referenceCode": f"FT{tx}", "description": ""})


def tickets(db, oid: str) -> int:
    db.rollback()
    return db.scalar(select(func.count()).select_from(Ticket).where(Ticket.order_id == oid))


def tx_status(db, tx: int = 1) -> str | None:
    db.rollback()
    return db.scalar(select(BankTransaction.status).where(BankTransaction.provider_id == tx))


def parse(data: str) -> dict:
    out, i = {}, 0
    while i < len(data):
        n = int(data[i + 2:i + 4])
        out[data[i:i + 2]] = data[i + 4:i + 4 + n]
        i += 4 + n
    return out


def test_vietqr_payload():
    assert payments.crc16("123456789") == "29B1"  # vectơ chuẩn của CRC-16/CCITT-FALSE
    qr = payments.vietqr("970422", "0123456789", 5000, "TNABCDEFGH")
    f = parse(qr)
    assert (f["00"], f["01"], f["53"], f["54"], f["58"]) == ("01", "12", "704", "5000", "VN")
    merchant = parse(f["38"])
    assert merchant["00"] == "A000000727" and merchant["02"] == "QRIBFTTA"
    assert parse(merchant["01"]) == {"00": "970422", "01": "0123456789"}
    assert parse(f["62"]) == {"08": "TNABCDEFGH"}
    assert f["63"] == payments.crc16(qr[:-4])


def test_start_shows_small_amount_not_ticket_price(api, api_db):
    oid = held(api, api_db)
    r = api.post(f"/api/orders/{oid}/payment", json={})
    assert r.status_code == 200, r.text
    p = r.json()["payment"]
    assert p["amount"] == 5000 < p["total"] and p["memo"] == oid and p["auto"] is True and p["bank"] == "MB Bank"
    assert api.get(f"/api/orders/{oid}/hold").json()["hold"]["payment"] == {"auto": True, "maxAmount": 5000}


def test_start_needs_buyer_first(api, api_db):
    oid = held(api, api_db, answered=False)
    assert api.post(f"/api/orders/{oid}/payment", json={}).status_code == 400


def test_other_user_cannot_see_payment(api, api_db):
    oid = held(api, api_db)
    make_customer(api_db, "la@pay.test")
    login(api, "la@pay.test")
    assert api.post(f"/api/orders/{oid}/payment", json={}).status_code == 404
    assert api.get(f"/api/orders/{oid}/payment").status_code == 404


def test_no_ticket_before_money(api, api_db):
    oid = held(api, api_db)
    for method in ("qr", "wallet", "card"):
        assert api.post(f"/api/orders/{oid}/confirm", json={"method": method}).status_code == 402
    one_step = api.post("/api/orders", json={"slug": LIST_EVENT, "showId": future_show(api_db, LIST_EVENT), "method": "qr",
                                             "buyer": BUYER, "items": [{"tierId": "thuong", "qty": 1}]})
    assert one_step.status_code == 409
    assert tickets(api_db, oid) == 0
    assert api.get(f"/api/orders/{oid}/payment").json() == {"status": "pending", "order": None}


def test_money_arrives_gives_tickets_once(api, api_db):
    oid = held(api, api_db)
    api.post(f"/api/orders/{oid}/payment", json={})
    content = f"MBVCB.123456.{oid.lower()}-CHUYEN TIEN-OQCH123"  # ngân hàng chèn thêm chữ, đổi hoa thường
    assert hook(api, content).json() == {"success": True}
    assert hook(api, content).json() == {"success": True}  # SePay gửi lại
    assert tickets(api_db, oid) == 2 and tx_status(api_db) == "matched"
    body = api.get(f"/api/orders/{oid}/payment").json()
    assert body["status"] == "paid" and len(body["order"]["tickets"]) == 2
    assert hook(api, oid, tx=2).status_code == 200  # khách lỡ chuyển hai lần
    assert tx_status(api_db, 2) == "duplicate" and tickets(api_db, oid) == 2


def test_coupon_is_kept_when_money_arrives(api, api_db):
    oid = held(api, api_db)
    p = api.post(f"/api/orders/{oid}/payment", json={"coupon": "ticketnow88"}).json()["payment"]
    hook(api, oid)
    api_db.rollback()
    order = api_db.get(Order, oid)
    assert order.status == "paid" and order.coupon_code == "TICKETNOW88" and order.total == p["total"] == order.subtotal - 50000


@pytest.mark.parametrize("amount,content,expected", [(4999, None, "short"), (5000, "chuyen tien an trua", "unknown")])
def test_unmatched_money_is_recorded_without_tickets(api, api_db, amount, content, expected):
    oid = held(api, api_db)
    assert hook(api, content or oid, amount=amount).status_code == 200
    assert tx_status(api_db) == expected and tickets(api_db, oid) == 0


def test_money_after_hold_expired_is_late(api, api_db):
    oid = held(api, api_db)
    api_db.execute(update(Order).where(Order.id == oid).values(expires_at=func.now() - text("interval '1 minute'")))
    api_db.commit()
    assert hook(api, oid).status_code == 200
    assert tx_status(api_db) == "late" and tickets(api_db, oid) == 0


def test_outgoing_transfer_is_ignored(api, api_db):
    oid = held(api, api_db)
    assert hook(api, oid, kind="out").status_code == 200
    assert tx_status(api_db) is None and tickets(api_db, oid) == 0


def test_webhook_rejects_wrong_or_missing_key(api, api_db, monkeypatch):
    oid = held(api, api_db)
    assert hook(api, oid, key="sai").status_code == 401
    monkeypatch.setattr(settings, "sepay_webhook_key", SecretStr(""))
    assert hook(api, oid, key="").status_code == 401  # chưa cấu hình khoá: không ai gọi được
    assert tickets(api_db, oid) == 0


def test_pay_amount_zero_charges_full_price(monkeypatch):
    assert payments.amount_due(720000) == 5000 and payments.amount_due(3000) == 3000
    monkeypatch.setattr(settings, "pay_amount", 0)
    assert payments.amount_due(720000) == 720000


def test_without_bank_account_payment_stays_simulated(api, api_db, monkeypatch):
    monkeypatch.setattr(settings, "bank_account", "")
    oid = held(api, api_db)
    assert api.get(f"/api/orders/{oid}/hold").json()["hold"]["payment"] is None
    assert api.post(f"/api/orders/{oid}/payment", json={}).status_code == 409
    assert api.post(f"/api/orders/{oid}/confirm", json={"method": "qr"}).status_code == 200
    assert tickets(api_db, oid) == 2


def test_money_arrival_frees_the_queue_slot(api, api_db):
    """Phòng chờ (0028): vé sinh từ webhook cũng phải trả chỗ cho người đang xếp hàng"""
    from app.models.queue import EventQueue

    oid = held(api, api_db)
    mine = select(func.count()).select_from(EventQueue).join(Order, Order.user_id == EventQueue.user_id).where(Order.id == oid)
    api_db.rollback()
    assert api_db.scalar(mine) == 1
    assert api.post(f"/api/orders/{oid}/payment", json={}).status_code == 200
    assert hook(api, f"CK {oid}").json() == {"success": True}
    assert tickets(api_db, oid) == 2
    assert api_db.scalar(mine) == 0


# ---------------------------------------------------------------- Admin đối soát (0030)
LEDGER = "/api/admin/bank-transactions"


def as_admin(api, db):
    make_customer(db, "admin@pay.test")
    db.execute(update(User).where(User.email == "admin@pay.test").values(role="admin"))
    db.commit()
    login(api, "admin@pay.test")


def test_ledger_lists_money_without_tickets_and_marks_it_refunded_once(api, api_db):
    oid = held(api, api_db)
    hook(api, oid, amount=2000, tx=1)  # thiếu tiền
    hook(api, oid, tx=2)  # đủ tiền: ra vé
    as_admin(api, api_db)
    body = api.get(LEDGER).json()
    assert (body["total"], body["openCount"], body["openAmount"]) == (1, 1, 2000)
    row = body["items"][0]
    assert (row["status"], row["orderId"], row["orderStatus"], row["buyer"]["email"]) == ("short", oid, "paid", "khach@pay.test")
    url = f"{LEDGER}/{row['id']}/resolve"
    assert api.post(url, json={"resolution": "refunded", "note": "  "}).status_code == 400
    assert api.post(url, json={"resolution": "xoa", "note": "da hoan"}).status_code == 400
    done = api.post(url, json={"resolution": "refunded", "note": "Đã chuyển lại qua BIDV"})
    assert done.status_code == 200, done.text
    assert done.json()["transaction"]["resolution"] == "refunded" and done.json()["transaction"]["resolvedBy"]
    assert api.post(url, json={"resolution": "refunded", "note": "bấm lần hai"}).status_code == 409
    assert api.get(LEDGER).json()["openCount"] == 0
    assert api.get(LEDGER, params={"status": "done"}).json()["items"][0]["note"] == "Đã chuyển lại qua BIDV"
    api_db.rollback()
    assert api_db.scalars(select(AdminAudit.action).where(AdminAudit.action.like("money_%"))).all() == ["money_refund"]


def test_money_that_made_tickets_cannot_be_marked_refunded(api, api_db):
    oid = held(api, api_db)
    hook(api, oid)
    as_admin(api, api_db)
    row = api.get(LEDGER, params={"status": "matched"}).json()["items"][0]
    assert api.post(f"{LEDGER}/{row['id']}/resolve", json={"resolution": "refunded", "note": "thử"}).status_code == 409
    assert api.post(f"{LEDGER}/999999999/resolve", json={"resolution": "ignored", "note": "thử"}).status_code == 404
    assert api.get(LEDGER, params={"status": "la"}).status_code == 400


def test_ledger_is_admin_only(api, api_db):
    assert api.get(LEDGER).status_code == 401
    held(api, api_db)
    assert api.get(LEDGER).status_code == 403
    assert api.post(f"{LEDGER}/1/resolve", json={"resolution": "ignored", "note": "thử"}).status_code == 403
