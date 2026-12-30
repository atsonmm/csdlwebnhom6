"""Email thông báo: đúng người, đúng nội dung, đúng một lần; email lỗi không làm hỏng giao dịch. SMTP giả, không gửi ra mạng"""
import re
import smtplib
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import delete, select

from app.config.settings import settings
from app.models.payouts import ResaleWithdrawal, Withdrawal
from app.models.sales import Order, Ticket
from app.models.users import User
from app.services import mailer, notify, withdrawals
from tests.api_helpers import drop_event, drop_org_event, make_org_event, save_account
from tests.booking_helpers import PASSWORD, insert_order, login, make_customer
from tests.resale_helpers import BUYER, LIST_EVENT, buy, future_show
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)
from tests.test_api_resale_buy import buy_listing, list_as
from tests.test_mailer import smtp as fake_smtp  # noqa: F401  (fixture SMTP giả)

BANK = {"bankName": "Vietcombank", "accountNo": "0123456789", "accountName": "CONG TY THU"}


@pytest.fixture
def smtp(fake_smtp, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "cookie_secure", False)  # env = prod nhưng TestClient chạy http: cookie Secure sẽ không được gửi lại
    return fake_smtp


def text_of(msg) -> str:
    return msg.get_body(("plain",)).get_content()


def html_of(msg) -> str:
    return msg.get_body(("html",)).get_content()


def pngs(msg) -> list[bytes]:
    """Ảnh QR trong thư (không tính logo)"""
    return [p.get_content() for p in msg.walk() if p.get_content_type() == "image/png" and "logo@ticketnow" not in p["Content-ID"]]


def hold(c, api_db, qty=2) -> str:
    r = c.post("/api/orders/hold", json={"slug": LIST_EVENT, "showId": future_show(api_db, LIST_EVENT), "items": [{"tierId": "thuong", "qty": qty}]})
    assert r.status_code == 201, r.text
    oid = r.json()["hold"]["id"]
    saved = c.post(f"/api/orders/{oid}/answers", json={"buyer": BUYER, "answers": {"terms": "true"}})
    assert saved.status_code == 200, saved.text  # sự kiện nào cũng có câu Điều khoản bắt buộc
    return oid


def confirm(c, oid):
    return c.post(f"/api/orders/{oid}/confirm", json={"buyer": BUYER, "method": "qr"})


@pytest.fixture
def org_event(api_db):
    made = []

    def make(slug, **kw):
        kw.setdefault("reviewed_at", datetime.now(timezone.utc) - timedelta(days=2))
        made.append(make_org_event(api_db, slug=slug, **kw))
        return made[-1]

    yield make
    for ev in made:
        drop_org_event(api_db, ev)


def test_paid_order_emails_every_ticket_once(c, logged_customer, api_db, smtp):
    oid = hold(c, api_db)
    assert smtp.sent == []  # mới giữ chỗ thì chưa có vé
    assert confirm(c, oid).status_code == 200
    assert confirm(c, oid).status_code == 200  # gửi lại sau khi mất phản hồi: không gửi email lần hai
    msg, = smtp.sent
    codes = api_db.scalars(select(Ticket.code).where(Ticket.order_id == oid)).all()
    assert msg["To"] == BUYER["email"] and len(codes) == 2
    assert all(code in text_of(msg) and code in html_of(msg) for code in codes)
    assert len(pngs(msg)) == 2 and all(p.startswith(b"\x89PNG") for p in pngs(msg))
    assert "https://ve.example.vn/ve-cua-toi" in text_of(msg) and BUYER["name"] not in msg.as_string()


def test_one_step_order_also_emails(c, logged_customer, api_db, smtp):
    r = c.post("/api/orders", json={"slug": LIST_EVENT, "showId": future_show(api_db, LIST_EVENT), "items": [{"tierId": "thuong", "qty": 1}],
                                    "buyer": BUYER, "method": "qr"})
    assert r.status_code == 201 and [m["To"] for m in smtp.sent] == [BUYER["email"]]


@pytest.mark.parametrize("broken", ["smtp", "compose"])
def test_email_failure_never_breaks_the_order(c, logged_customer, api_db, smtp, monkeypatch, broken):
    oid = hold(c, api_db)
    if broken == "smtp":
        smtp.fail = True
    else:
        monkeypatch.setattr(notify, "_qr_png", lambda code: 1 / 0)
    r = confirm(c, oid)
    assert r.status_code == 200 and len(r.json()["order"]["tickets"]) == 2 and smtp.sent == []
    api_db.expire_all()
    assert api_db.get(Order, oid).status == "paid"


def test_resale_emails_buyer_and_seller(c, logged_customer, api_db, smtp):
    seller = make_customer(api_db, "nguoi-ban@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    lst = list_as(c, seller.email, codes, 150000)
    login(c, "khach@x.vn")
    assert buy_listing(c, lst["id"], qty=1, buyer=BUYER, method="qr").status_code == 200
    to_buyer, to_seller = smtp.sent
    assert to_buyer["To"] == BUYER["email"] and codes[0] not in to_buyer.as_string()  # người mua nhận mã mới
    assert to_seller["To"] == seller.email and pngs(to_seller) == []  # người bán không được thấy mã mới


@pytest.mark.parametrize("by", ["admin", "organizer"])
def test_cancelled_event_emails_each_order(c, logged_admin, api_db, org_event, smtp, by):
    ev = org_event(f"huy-gui-mail-{by}", title="Đêm <b>nhạc</b>")
    buyer = make_customer(api_db, "khach-huy@x.vn")
    orders = [insert_order(api_db, buyer, ev.slug, ev._test_show_id, [("ve-1", n)]) for n in (1, 2)]
    if by == "admin":
        r = c.post(f"/api/admin/events/{ev.id}/cancel", json={"reason": "Vi phạm điều khoản"})
    else:
        org = api_db.get(User, ev.organizer_id)
        org.password_hash = buyer.password_hash
        api_db.commit()
        login(c, org.email)
        r = c.request("DELETE", f"/api/organizer/events/{ev.id}", json={"reason": "Vi phạm điều khoản"})
    assert r.status_code == 200, r.text
    mails = [m for m in smtp.sent if m["To"] == "nhan@x.vn"]
    assert len(mails) == 2 and all(any(o.id in text_of(m) for m in mails) for o in orders)
    assert "200.000 ₫" in text_of(mails[0]) and "Vi phạm điều khoản" in text_of(mails[0])
    assert "<b>nhạc" not in html_of(mails[0]) and "&lt;b&gt;nhạc" in html_of(mails[0])
    assert len(smtp.sent) - 2 == (1 if by == "admin" else 0)  # Quản trị gỡ thì Ban tổ chức cũng được báo


@pytest.mark.parametrize("decision, word", [("approve", "đã được duyệt"), ("reject", "Thiếu giấy phép")])
def test_review_emails_organizer(c, logged_admin, api_db, org_event, smtp, decision, word):
    ev = org_event(f"duyet-mail-{decision}", status="pending", reviewed_at=None)
    assert c.post(f"/api/admin/events/{ev.id}/review", json={"decision": decision, "reason": "Thiếu giấy phép"}).status_code == 200
    msg, = smtp.sent
    assert msg["To"] == f"{ev.slug}@btc.vn" and word in text_of(msg)


@pytest.mark.parametrize("decision, word", [("paid", "đã chuyển khoản"), ("rejected", "Sai tài khoản")])
def test_withdrawal_emails_organizer_without_full_account(c, logged_admin, api_db, org_event, smtp, decision, word):
    ev = org_event(f"rut-mail-{decision}", reviewed_at=datetime.now(timezone.utc) - timedelta(days=20),
                   starts_at=datetime.now(timezone.utc) - timedelta(days=3))
    insert_order(api_db, make_customer(api_db, "khach-rut-mail@x.vn"), ev.slug, ev._test_show_id, [("ve-1", 2)])
    save_account(api_db, ev.organizer_id, BANK["accountNo"])
    w = withdrawals.request(api_db, ev.organizer_id, {"amount": 100000})
    api_db.commit()
    r = c.post(f"/api/admin/withdrawals/{w.id}/decide", json={"decision": decision, "note": "FT2636400001" if decision == "paid" else "Sai tài khoản"})
    assert r.status_code == 200, r.text
    msg, = smtp.sent
    assert withdrawals.code_of(w.id) in text_of(msg)
    assert msg["To"] == f"{ev.slug}@btc.vn" and word in text_of(msg)
    assert "6789" in text_of(msg) and BANK["accountNo"] not in msg.as_string()


def test_resale_withdrawal_emails_seller(c, logged_admin, api_db, smtp):
    seller = make_customer(api_db, "ban-rut@x.vn")
    w = ResaleWithdrawal(user_id=seller.id, amount=60000, bank_name="Vietcombank", account_no="0123456789", account_name="NGUOI BAN")
    api_db.add(w)
    api_db.commit()
    r = c.post(f"/api/admin/resale-withdrawals/{w.id}/decide", json={"decision": "rejected", "note": "Sai tên"})
    assert r.status_code == 200, r.text
    msg, = smtp.sent
    assert msg["To"] == seller.email and "Sai tên" in text_of(msg)


def test_account_emails(c, smtp):
    reg = c.post("/api/auth/register", json={"name": "Trúng thưởng http://xau.vn", "identifier": "an@x.vn", "password": PASSWORD})
    assert reg.status_code == 201
    assert c.post("/api/auth/password", json={"current": PASSWORD, "password": "matkhaumoi1"}).status_code == 200
    welcome, changed = smtp.sent
    assert welcome["To"] == changed["To"] == "an@x.vn" and "xau.vn" not in welcome.as_string()
    assert "vừa được thay đổi" in text_of(changed) and "matkhaumoi1" not in changed.as_string()
    c.cookies.clear()
    assert c.post("/api/auth/register", json={"name": "Bình", "identifier": "0912345671", "password": PASSWORD}).status_code == 201
    assert len(smtp.sent) == 2  # tài khoản chỉ có số điện thoại: không có nơi nhận


def test_one_refused_address_does_not_block_the_rest(smtp, monkeypatch):
    msgs = [mailer.compose(to, "x", "y") for to in ("a@x.vn", "hong@x.vn", "b@x.vn")]
    real = smtp.send_message

    def send(self, msg):
        if msg["To"] == "hong@x.vn":
            raise smtplib.SMTPRecipientsRefused({})
        real(self, msg)

    monkeypatch.setattr(smtp, "send_message", send)
    assert mailer.send_all(msgs) == 2 and [m["To"] for m in smtp.sent] == ["a@x.vn", "b@x.vn"]
    assert smtp.calls.count("tls") == 1  # chung một kết nối


def code_in(msg) -> str:
    return re.search(r"Mã xác nhận: (\d{6})", text_of(msg)).group(1)


def test_payout_account_change_emails_organizer(c, logged_organizer, smtp):
    body = {"bankName": "ACB", "accountNumber": "0123456789", "accountHolder": "Công ty Thử", "password": PASSWORD}
    assert c.put("/api/organizer/payout", json=body | {"password": "sai"}).status_code == 400
    assert smtp.sent == []
    sent = c.put("/api/organizer/payout", json=body)
    assert sent.status_code == 202 and sent.json()["codeSent"]["email"] == "bt***@x.vn" and "devCode" not in sent.json()["codeSent"]
    code = code_in(smtp.sent.pop())
    assert c.put("/api/organizer/payout", json=body | {"code": code}).status_code == 200
    msg, = smtp.sent
    assert msg["To"] == "btc@x.vn" and "ACB" in text_of(msg) and "6789" in text_of(msg)
    assert "0123456789" not in text_of(msg) + html_of(msg)


def test_withdrawal_request_emails_organizer_and_platform_inbox(c, logged_organizer, api_db, smtp):
    ev = make_org_event(api_db, slug="rut-mail-gui", organizer_id=logged_organizer.id, reviewed_at=datetime.now(timezone.utc) - timedelta(days=20),
                        starts_at=datetime.now(timezone.utc) - timedelta(days=3))
    try:
        insert_order(api_db, make_customer(api_db, "khach-rut-gui@x.vn"), ev.slug, ev._test_show_id, [("ve-1", 1)])
        save_account(api_db, logged_organizer.id)
        assert c.post("/api/organizer/withdrawals", json={"amount": 9_000_000}).status_code == 409
        assert smtp.sent == []  # bị từ chối thì không gửi
        assert c.post("/api/organizer/withdrawals", json={"amount": 60000}).status_code == 202
        mail = smtp.sent.pop()
        assert mail["To"] == "btc@x.vn" and "60.000 ₫" in text_of(mail) and "0123456789" not in text_of(mail) + html_of(mail)
        assert smtp.sent == []  # mới gửi mã, chưa báo Quản trị
        r = c.post("/api/organizer/withdrawals", json={"amount": 60000, "code": code_in(mail)})
        assert r.status_code == 201, r.text
        by_to = {m["To"]: m for m in smtp.sent}
        assert len(smtp.sent) == 2
        review = by_to["san@ve.test"]  # chính hộp thư của sàn
        assert "Cần chuyển 60.000 ₫" in review["Subject"] and "130.000 ₫" in text_of(review) and "Công ty Sự kiện Thử" in text_of(review)
        assert "0123456789" not in text_of(review) + html_of(review)
        msg = by_to["btc@x.vn"]
        text = text_of(msg)
        assert msg["To"] == "btc@x.vn" and r.json()["withdrawal"]["code"] in text and "60.000 ₫" in text and "6789" in text
        assert "0123456789" not in text + html_of(msg)
    finally:
        api_db.rollback()
        api_db.execute(delete(Withdrawal).where(Withdrawal.organizer_id == logged_organizer.id))
        drop_event(api_db, ev)
