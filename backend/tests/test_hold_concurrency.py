"""Giữ vé 15 phút — tranh chấp thật bằng 2 KẾT NỐI CSDL (tests/concurrency.race; học phần: "gọi lần lượt không được tính").
Bất biến: một đơn chỉ đi MỘT trong hai hướng (xác nhận / hết hạn) và kho chỉ hoàn đúng một lần."""
import time

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.models.catalog import TicketTier
from app.models.sales import Order, OrderItem, Ticket
from app.models.users import User
from app.schemas.booking import OrderIn
from app.services import booking
from tests.booking_helpers import event_id, make_customer
from tests.concurrency import race, winner_loser
from tests.resale_helpers import BUYER, LIST_EVENT, future_show
from tests.test_api_hold import clean, sold  # noqa: F401  (clean: fixture tự chạy dọn dữ liệu)


def _body(show: str, qty: int = 1) -> OrderIn:
    return OrderIn(slug=LIST_EVENT, showId=show, items=[{"tierId": "thuong", "qty": qty}])


def _hold(db, email: str, show: str, qty: int = 2):
    user = make_customer(db, email)
    order = booking.hold_order(db, user, _body(show, qty))
    db.commit()
    return user, order


def _expires_in(db, order_id: str, seconds: float) -> None:
    db.execute(text("UPDATE orders SET expires_at = clock_timestamp() + make_interval(secs => :s) WHERE id = :o"),
               {"s": seconds, "o": order_id})
    db.commit()


def test_confirm_holds_the_row_lock_so_the_sweeper_skips_it(api, api_db, engine, monkeypatch):
    """Xác nhận đang giữ khoá dòng đơn đúng lúc đơn quá hạn → vòng dọn bỏ qua (SKIP LOCKED); đơn 'paid', kho không hoàn"""
    show = future_show(api_db, LIST_EVENT)
    user, order = _hold(api_db, "giu-khoa@hold.test", show, 2)
    _expires_in(api_db, order.id, 1.5)

    def confirm(s: Session):
        return booking.confirm_order(s, s.get(User, user.id), order.id, buyer=BUYER, method="qr", coupon=None).id

    def sweep(s: Session):
        time.sleep(1.8)  # tới sau hạn 1.5s, trong lúc bên xác nhận vẫn còn giữ khoá (ngủ 2.4s)
        return booking.release_expired(s)

    a, b = race(engine, confirm, sweep, module=booking, hold=2.4, monkeypatch=monkeypatch)
    assert a.ok and a.value == order.id and b.ok and b.value == []
    # SKIP LOCKED: vòng dọn KHÔNG chờ khoá của bên xác nhận (nếu chờ, nó phải đợi tới ~2.4s thay vì ~1.8s)
    assert b.elapsed < 2.2, f"vòng dọn bị chặn ở khoá dòng đơn ({b.elapsed:.2f}s)"
    api_db.expire_all()
    assert api_db.get(Order, order.id).status == "paid"
    assert api_db.scalar(select(func.count()).select_from(Ticket).where(Ticket.order_id == order.id)) == 2
    assert sold(api_db, LIST_EVENT, show, "thuong") == 2  # kho giữ nguyên: không bị hoàn nhầm


def test_sweeper_wins_then_confirm_gets_409_and_stock_restored_once(api, api_db, engine, monkeypatch):
    show = future_show(api_db, LIST_EVENT)
    user, order = _hold(api_db, "het-han-truoc@hold.test", show, 3)
    _expires_in(api_db, order.id, -1)  # đã quá hạn nhưng vẫn 'pending' (chưa ai dọn)

    def sweep(s: Session):
        return booking.release_expired(s)  # bên đến trước: UPDATE xong ngủ 0.3s trước khi hoàn kho

    def confirm(s: Session):
        time.sleep(0.1)
        return booking.confirm_order(s, s.get(User, user.id), order.id, buyer=BUYER, method="qr", coupon=None)

    win, lose = winner_loser(race(engine, sweep, confirm, module=booking, hold=0.3, monkeypatch=monkeypatch))
    assert win.value == [order.id] and lose.value == 409
    api_db.expire_all()
    assert api_db.get(Order, order.id).status == "expired"
    assert api_db.scalar(select(func.count()).select_from(Ticket).where(Ticket.order_id == order.id)) == 0
    assert sold(api_db, LIST_EVENT, show, "thuong") == 0  # hoàn đúng một lần


def test_last_ticket_never_oversold_when_expiry_races_a_new_hold(api, api_db, engine, monkeypatch):
    """Vé cuối cùng: đơn của A hết hạn đúng lúc B giữ → dù bên nào về trước, kho luôn khớp với các đơn còn sống"""
    show, eid = future_show(api_db, LIST_EVENT), event_id(api_db, LIST_EVENT)
    cap = 1
    api_db.execute(text("UPDATE tier_stock SET capacity = :c, presold = 0, sold = 0 "
                        "WHERE event_id = :e AND show_id = :s AND tier_id = 'thuong'"), {"c": cap, "e": eid, "s": show})
    api_db.commit()
    try:
        _hold(api_db, "ve-cuoi-a@hold.test", show, cap)
        a_order = api_db.scalar(select(Order).where(Order.event_id == eid, Order.status == "pending"))
        _expires_in(api_db, a_order.id, -1)
        b_user = make_customer(api_db, "ve-cuoi-b@hold.test")

        def sweep(s: Session):
            return booking.release_expired(s)

        def hold_b(s: Session):
            time.sleep(0.1)
            return booking.hold_order(s, s.get(User, b_user.id), _body(show, cap)).id

        race(engine, sweep, hold_b, module=booking, hold=0.3, monkeypatch=monkeypatch)
        booking.release_expired(api_db)  # dọn nốt nếu B về trước
        api_db.commit()
        api_db.expire_all()
        alive = api_db.scalar(select(func.coalesce(func.sum(OrderItem.qty), 0)).join(Order, Order.id == OrderItem.order_id)
                              .where(Order.event_id == eid, Order.show_id == show, Order.status.in_(("pending", "paid")),
                                     OrderItem.tier_id == "thuong"))
        assert sold(api_db, LIST_EVENT, show, "thuong") == alive <= cap
        # sau khi vòng dọn chạy xong, người đến sau luôn lấy được vé cuối
        if alive == 0:
            assert booking.hold_order(api_db, b_user, _body(show, cap)).status == "pending"
    finally:
        api_db.rollback()
        api_db.execute(text("UPDATE tier_stock s SET capacity = t.capacity FROM ticket_tiers t "
                            "WHERE t.event_id = s.event_id AND t.id = s.tier_id"))
        api_db.commit()


def test_two_tabs_same_user_leave_one_live_hold(api, api_db, engine, monkeypatch):
    show, eid = future_show(api_db, LIST_EVENT), event_id(api_db, LIST_EVENT)
    user = make_customer(api_db, "hai-tab-giu@hold.test")
    cap = api_db.get(TicketTier, (eid, "thuong")).max_per_order

    def tab(s: Session):
        return booking.hold_order(s, s.get(User, user.id), _body(show, cap)).id

    a, b = race(engine, tab, tab, module=booking, hold=0.3, monkeypatch=monkeypatch)
    assert a.ok and b.ok  # hai tab cùng người: không tab nào bị 409 vì "tự cộng dồn"
    api_db.expire_all()
    statuses = sorted(api_db.scalars(select(Order.status).where(Order.user_id == user.id, Order.show_id == show)))
    assert statuses == ["expired", "pending"]  # tab sau thay đơn của tab trước
    assert sold(api_db, LIST_EVENT, show, "thuong") == cap
