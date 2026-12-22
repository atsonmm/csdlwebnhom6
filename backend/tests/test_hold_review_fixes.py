"""Các lỗi do reviewer tìm ra ở lượt rà soát cuối (sổ ghi: .superpowers/sdd/2026-11-11-checkout-hold-questions/progress.md)"""
import threading

from fastapi import HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.models.questions import OrderAnswer
from app.models.sales import Order, SeatHold, Ticket
from app.models.users import User
from app.services import booking
from tests.booking_helpers import event_id, make_customer
from tests.resale_helpers import BUYER, LIST_EVENT, SEAT_EVENT, future_show
from tests.test_api_hold import body, clean, expire_now, free_seats, sold  # noqa: F401  (clean: fixture tự chạy dọn dữ liệu)
from tests.test_api_hold_http import post_hold


# ------------------------------------------------------------------ I-2: xác nhận lặp lại không báo "hết hạn" khi đã trả
def test_confirm_again_after_payment_returns_the_same_order_without_new_tickets(api_db):
    user = make_customer(api_db, "lap-lai@hold.test")
    show = future_show(api_db, LIST_EVENT)
    held = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 2)]))
    api_db.commit()
    first = booking.confirm_order(api_db, user, held.id, buyer=BUYER, method="qr", coupon=None)
    api_db.commit()
    again = booking.confirm_order(api_db, user, held.id, buyer=BUYER, method="qr", coupon=None)
    api_db.commit()
    assert again.id == first.id and again.status == "paid"
    assert api_db.scalar(select(func.count()).select_from(Ticket).where(Ticket.order_id == held.id)) == 2


def test_confirm_endpoint_is_safe_to_resend_after_a_lost_response(c, logged_customer, api_db):
    show = future_show(api_db, LIST_EVENT)
    hold = post_hold(c, show, 2).json()["hold"]
    c.post(f"/api/orders/{hold['id']}/answers", json={"buyer": BUYER, "answers": {"terms": "true"}})
    first = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr"})
    again = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr"})  # phản hồi lần một bị mất → khách gửi lại
    assert first.status_code == 200 and again.status_code == 200, again.text
    assert again.json()["order"]["id"] == first.json()["order"]["id"] and len(again.json()["order"]["tickets"]) == 2


def test_someone_elses_paid_order_is_still_404(api_db):
    owner, other = make_customer(api_db, "chu-da-tra@hold.test"), make_customer(api_db, "nguoi-la-2@hold.test")
    show = future_show(api_db, LIST_EVENT)
    held = booking.hold_order(api_db, owner, body(LIST_EVENT, show, items=[("thuong", 1)]))
    api_db.commit()
    booking.confirm_order(api_db, owner, held.id, buyer=BUYER, method="qr", coupon=None)
    api_db.commit()
    try:
        booking.confirm_order(api_db, other, held.id, buyer=BUYER, method="qr", coupon=None)
        raise AssertionError("phải là 404")
    except HTTPException as e:
        assert e.status_code == 404
    api_db.rollback()


# ------------------------------------------------------------------ I-3: chọn lại đúng ghế mình đang giữ
def test_user_can_rehold_the_seats_it_already_holds(api_db):
    user = make_customer(api_db, "giu-lai-ghe@hold.test")
    show = future_show(api_db, SEAT_EVENT)
    seats = free_seats(api_db, 2)
    first = booking.hold_order(api_db, user, body(SEAT_EVENT, show, seats=seats))
    api_db.commit()
    again = booking.hold_order(api_db, user, body(SEAT_EVENT, show, seats=seats))  # đóng tab rồi chọn lại đúng ghế cũ
    api_db.commit()
    api_db.expire_all()
    assert api_db.get(Order, first.id).status == "expired" and api_db.get(Order, again.id).status == "pending"
    mine = select(SeatHold.order_id).where(SeatHold.event_id == again.event_id, SeatHold.show_id == show, SeatHold.seat_id.in_(seats))
    assert set(api_db.scalars(mine)) == {again.id}  # (suất khác có ghế bán sẵn không có mã đơn nên lọc theo suất)


# ------------------------------------------------------------------ I-4: giữ chỗ song song trên đơn quá hạn không deadlock
def test_parallel_holds_over_expired_holds_never_deadlock(api, api_db, engine):
    show = future_show(api_db, LIST_EVENT)
    unexpected: list[str] = []
    for rnd in range(4):
        for i, tier in enumerate(["vip", "thuong"] * 3):  # sáu đơn quá hạn, xen kẽ hai hạng vé
            user = make_customer(api_db, f"qua-han-{rnd}-{i}@hold.test")
            old = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[(tier, 1)]))
            api_db.commit()
            expire_now(api_db, old.id)
        buyers = [make_customer(api_db, f"song-song-{rnd}-{i}@hold.test").id for i in range(8)]
        barrier = threading.Barrier(len(buyers))

        def go(i: int) -> None:
            with Session(engine) as s:
                barrier.wait()
                try:
                    booking.hold_order(s, s.get(User, buyers[i]), body(LIST_EVENT, show, items=[("vip" if i % 2 else "thuong", 1)]))
                    s.commit()
                except HTTPException:
                    s.rollback()  # 409 hết vé... là kết quả hợp lệ
                except Exception as e:  # noqa: BLE001 — deadlock / lỗi CSDL phải lộ ra
                    s.rollback()
                    unexpected.append(repr(e)[:200])

        threads = [threading.Thread(target=go, args=(i,)) for i in range(len(buyers))]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=60)
        api_db.execute(text("DELETE FROM orders WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@hold.test')"))
        api_db.execute(text("UPDATE tier_stock SET sold = 0"))
        api_db.commit()
    assert unexpected == []


# ------------------------------------------------------------------ I-6: đơn bị nhả không để lại câu trả lời
def test_release_removes_the_answers_of_the_released_order(api_db):
    user = make_customer(api_db, "tra-loi-roi-het-han@hold.test")
    show = future_show(api_db, LIST_EVENT)
    held = booking.hold_order(api_db, user, body(LIST_EVENT, show, items=[("thuong", 1)]))
    api_db.commit()
    booking.save_answers(api_db, user, held.id, BUYER, {"terms": "true"})
    api_db.commit()
    assert api_db.scalar(select(func.count()).select_from(OrderAnswer).where(OrderAnswer.order_id == held.id)) == 1
    try:
        expire_now(api_db, held.id)
        assert booking.release_expired(api_db) == [held.id]
        api_db.commit()
        assert api_db.scalar(select(func.count()).select_from(OrderAnswer).where(OrderAnswer.order_id == held.id)) == 0
    finally:
        api_db.execute(text("DELETE FROM order_answers WHERE event_id = :e"), {"e": event_id(api_db, LIST_EVENT)})
        api_db.execute(text("DELETE FROM event_questions WHERE event_id = :e"), {"e": event_id(api_db, LIST_EVENT)})
        api_db.commit()


def test_hold_locks_every_stock_row_of_the_show_before_releasing_any(api, api_db, engine):
    """Thứ tự khoá cố định (users → orders → tier_stock theo tier_id): trước khi nhả đơn hết hạn phải khoá cả dòng kho của suất
    bằng SELECT … FOR UPDATE ORDER BY tier_id — nếu không, hai lượt giữ chỗ nhả / lấy kho theo thứ tự khác nhau có thể deadlock"""
    from sqlalchemy import event

    show = future_show(api_db, LIST_EVENT)
    old_user = make_customer(api_db, "kho-cu@hold.test")
    old = booking.hold_order(api_db, old_user, body(LIST_EVENT, show, items=[("vip", 1)]))
    api_db.commit()
    expire_now(api_db, old.id)
    buyer = make_customer(api_db, "kho-moi@hold.test")
    statements: list[str] = []
    listener = lambda conn, cur, stmt, params, ctx, many: statements.append(" ".join(stmt.lower().split()))  # noqa: E731
    event.listen(engine, "before_cursor_execute", listener)
    try:
        with Session(engine) as s:
            booking.hold_order(s, s.get(User, buyer.id), body(LIST_EVENT, show, items=[("thuong", 1)]))
            s.commit()
    finally:
        event.remove(engine, "before_cursor_execute", listener)
    touching = [q for q in statements if "from tier_stock" in q and "for update" in q or q.startswith("update tier_stock")]
    assert touching, "không thấy câu lệnh nào đụng kho"
    assert touching[0].startswith("select") and "order by tier_stock.tier_id" in touching[0], touching[0]
