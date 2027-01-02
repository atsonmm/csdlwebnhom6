"""Mỗi tài khoản dùng mỗi mã giảm giá một lần (booking._check_coupon_unused)"""
import pytest
from fastapi import HTTPException
from sqlalchemy import select, text

from app.models.sales import Coupon, Order
from app.models.users import User
from app.schemas.booking import OrderIn
from app.services import booking
from tests.booking_helpers import login, make_customer
from tests.concurrency import race, winner_loser
from tests.resale_helpers import BUYER, LIST_EVENT, future_show
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)

CODE = "MOTLAN"


@pytest.fixture(autouse=True)
def coupon(api_db, clean):  # noqa: F811
    api_db.add(Coupon(code=CODE, amount=5000, min_order=0))
    api_db.commit()
    yield
    api_db.rollback()
    api_db.execute(text("DELETE FROM orders WHERE coupon_code = :c"), {"c": CODE})
    api_db.execute(text("DELETE FROM coupons WHERE code = :c"), {"c": CODE})
    api_db.commit()


def hold(db, user) -> str:
    show = future_show(db, LIST_EVENT)
    oid = booking.hold_order(db, user, OrderIn(slug=LIST_EVENT, showId=show, items=[{"tierId": "thuong", "qty": 1}])).id
    db.commit()
    return oid


def pay(db, user, oid, coupon=CODE) -> Order:
    try:
        order = booking.confirm_order(db, user, oid, buyer=BUYER, method="qr", coupon=coupon)
        db.commit()
        return order
    except HTTPException:
        db.rollback()
        raise


def commit_code(db, oid) -> None:
    """Như payments.start: khách đã mở trang QR, mã được ghi vào đơn đang giữ"""
    db.execute(text("UPDATE orders SET coupon_code = :c, discount = 5000, total = subtotal - 5000 WHERE id = :o"), {"c": CODE, "o": oid})
    db.commit()


def test_second_order_cannot_reuse_the_code_but_can_still_be_paid(api, api_db):
    user = make_customer(api_db, "mot-lan@hold.test")
    assert pay(api_db, user, hold(api_db, user)).coupon_code == CODE
    second = hold(api_db, user)
    with pytest.raises(HTTPException) as e:
        pay(api_db, user, second, "motlan")
    assert e.value.status_code == 400 and "chỉ dùng được một lần" in e.value.detail
    assert pay(api_db, user, second, None).discount == 0


def test_another_account_can_use_the_same_code(api, api_db):
    for email in ("ma-a@hold.test", "ma-b@hold.test"):
        user = make_customer(api_db, email)
        assert pay(api_db, user, hold(api_db, user)).coupon_code == CODE


@pytest.mark.parametrize("status", ["cancelled", "refunded"])
def test_cancelled_or_refunded_order_gives_the_code_back(api, api_db, status):
    user = make_customer(api_db, f"tra-{status}@hold.test")
    first = pay(api_db, user, hold(api_db, user))
    first.status = status
    api_db.commit()
    assert pay(api_db, user, hold(api_db, user)).coupon_code == CODE


def test_code_held_by_an_unpaid_order_is_busy_until_that_order_expires(api, api_db):
    user = make_customer(api_db, "dang-giu@hold.test")
    first, second = hold(api_db, user), hold(api_db, user)
    if api_db.scalar(select(Order.status).where(Order.id == first)) != "pending":  # mỗi sự kiện chỉ giữ một đơn
        api_db.execute(text("UPDATE orders SET status = 'pending', expires_at = now() + interval '10 min' WHERE id = :o"), {"o": first})
        api_db.commit()
    commit_code(api_db, first)
    with pytest.raises(HTTPException) as e:
        pay(api_db, user, second)
    assert e.value.status_code == 400 and "đơn chờ thanh toán khác" in e.value.detail
    api_db.execute(text("UPDATE orders SET expires_at = now() - interval '1 second' WHERE id = :o"), {"o": first})
    api_db.commit()
    assert pay(api_db, user, second).coupon_code == CODE


def test_money_already_sent_for_an_order_is_never_refused_because_of_the_code(api, api_db):
    """Đơn đã chốt mã trước khi có luật này (hoặc mã vừa dùng ở đơn khác): khách đã chuyển đúng số tiền giảm → vẫn ra vé"""
    user = make_customer(api_db, "da-chuyen@hold.test")
    waiting = hold(api_db, user)
    commit_code(api_db, waiting)
    other = pay(api_db, user, hold(api_db, user), None)
    commit_code(api_db, other.id)  # dữ liệu cũ: một tài khoản có hai đơn cùng mã
    api_db.execute(text("UPDATE orders SET status = 'pending', expires_at = now() + interval '10 min' WHERE id = :o"), {"o": waiting})
    api_db.commit()
    assert pay(api_db, user, waiting).coupon_code == CODE


def test_two_orders_confirmed_at_the_same_moment_use_the_code_once(api, api_db, engine, monkeypatch):
    user = make_customer(api_db, "cung-luc@hold.test")
    uid, first, second = user.id, hold(api_db, user), hold(api_db, user)
    api_db.execute(text("UPDATE orders SET status = 'pending', expires_at = now() + interval '10 min' WHERE id IN (:a, :b)"),
                   {"a": first, "b": second})
    api_db.commit()

    def confirm(oid):
        return lambda s: booking.confirm_order(s, s.get(User, uid), oid, buyer=BUYER, method="qr", coupon=CODE).id

    _win, lose = winner_loser(race(engine, confirm(first), confirm(second), module=booking, hold=0.3, monkeypatch=monkeypatch))
    assert lose.value == 400
    api_db.expire_all()
    assert len(api_db.scalars(select(Order.id).where(Order.coupon_code == CODE, Order.status == "paid")).all()) == 1


def test_code_list_says_which_codes_this_account_has_used(api, api_db):
    user = make_customer(api_db, "da-dung@hold.test")
    pay(api_db, user, hold(api_db, user))
    used = lambda: {c["code"]: c["used"] for c in api.get("/api/coupons").json()["coupons"]}[CODE]  # noqa: E731
    api.cookies.clear()
    assert used() is False
    login(api, "da-dung@hold.test")
    assert used() is True and api.get(f"/api/coupons/{CODE}").json()["used"] is True
    api.cookies.clear()


def test_code_already_on_the_order_still_counts_after_it_is_switched_off(api, api_db):
    """Khách đang mở trang QR lúc mã bị tắt / đổi tên: số tiền đã chuyển vẫn phải khớp; đơn khác thì không dùng được nữa"""
    user, other = make_customer(api_db, "ma-tat@hold.test"), make_customer(api_db, "ma-tat-2@hold.test")
    oid, late = hold(api_db, user), hold(api_db, other)
    commit_code(api_db, oid)
    api_db.execute(text("UPDATE coupons SET active = false WHERE code = :c"), {"c": CODE})
    api_db.commit()
    assert pay(api_db, user, oid).coupon_code == CODE
    with pytest.raises(HTTPException) as e:
        pay(api_db, other, late)
    assert e.value.status_code == 400


def test_rename_migration_survives_undo_and_redo(db):
    """0043: nâng → hạ → nâng lại vẫn còn đúng một mã bật (trước đây cả hai mã cùng bị tắt)"""
    import importlib.util
    from pathlib import Path
    from types import SimpleNamespace

    path = next((Path(__file__).parents[1] / "alembic" / "versions").glob("0043_*.py"))
    spec = importlib.util.spec_from_file_location("m0043", path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    m.op = SimpleNamespace(execute=lambda q: db.execute(text(q)))
    active = lambda: dict(db.execute(text("SELECT code, active FROM coupons WHERE code IN ('NHIP50', 'TICKETNOW88')")).all())  # noqa: E731
    db.execute(text("DELETE FROM coupons WHERE code = 'TICKETNOW88'"))
    db.execute(text("INSERT INTO coupons (code, amount, min_order, active) VALUES ('NHIP50', 50000, 500000, true)"))
    m.upgrade()
    assert active() == {"NHIP50": False, "TICKETNOW88": True}
    m.downgrade()
    assert active() == {"NHIP50": True, "TICKETNOW88": False}
    m.upgrade()
    assert active() == {"NHIP50": False, "TICKETNOW88": True}
