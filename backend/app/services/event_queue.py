"""Phòng chờ theo từng sự kiện: mỗi sự kiện cho tối đa events.queue_limit người chọn vé / thanh toán cùng lúc, người đến sau xếp hàng.

Khoá: enter() lấy khoá riêng của sự kiện (advisory lock) TRƯỚC mọi khoá khác, nên id tăng đúng thứ tự vào hàng và chỗ cuối
không bị cấp hai lần. Mọi hàm còn lại chỉ đụng dòng event_queue, và đụng SAU CÙNG trong transaction đặt vé
(users → orders → ghế → tier_stock → event_queue) nên không khoá chéo.
Mọi mốc giờ là giờ của CSDL. Không hàm nào tự commit, trừ require_turn."""
from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import ColumnElement, and_, delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.catalog import Event
from app.models.queue import EventQueue
from app.models.sales import Order

LOCK_SPACE = 28  # số đầu của pg_advisory_xact_lock(int, int): riêng cho phòng chờ
NOT_YOUR_TURN = "Chưa tới lượt bạn"
PICK_OVER = "Đã hết thời gian chọn vé"


def _after_lock() -> None:
    """Móc cho test tranh chấp (tests/concurrency.race); chạy thật thì không làm gì"""


def lock_event(db: Session, event_id: int) -> None:
    db.execute(select(func.pg_advisory_xact_lock(LOCK_SPACE, event_id)))


def _dead() -> ColumnElement[bool]:
    """Dòng không còn giá trị: hết giờ mua, hoặc đang chờ mà trang ngừng hỏi quá lâu"""
    absent = func.now() - timedelta(seconds=settings.queue_absent_seconds)
    return or_(and_(EventQueue.state == "active", EventQueue.expires_at <= func.now()),
               and_(EventQueue.state == "waiting", EventQueue.last_seen_at <= absent))


def _mine(user_id: int, event_id: int) -> ColumnElement[bool]:
    return and_(EventQueue.event_id == event_id, EventQueue.user_id == user_id)


def current(db: Session, user_id: int, event_id: int) -> EventQueue | None:
    """Chỗ còn giá trị của người này, hoặc None"""
    return db.scalar(select(EventQueue).where(_mine(user_id, event_id), ~_dead()).execution_options(populate_existing=True))


def _count(db: Session, event_id: int, state: str) -> int:
    return db.scalar(select(func.count()).select_from(EventQueue)
                     .where(EventQueue.event_id == event_id, EventQueue.state == state, ~_dead())) or 0


def _free_slots(db: Session, event_id: int) -> int:
    taken = select(func.count()).select_from(EventQueue).where(
        EventQueue.event_id == event_id, EventQueue.state == "active", ~_dead()).scalar_subquery()
    return db.scalar(select(Event.queue_limit - taken).where(Event.id == event_id)) or 0


def _run(db: Session, stmt) -> int:
    return db.execute(stmt, execution_options={"synchronize_session": False}).rowcount


def _admit(db: Session, event_id: int) -> None:
    """Cho người đầu hàng vào các chỗ trống. Người gọi phải đang giữ khoá của sự kiện."""
    free = _free_slots(db, event_id)
    if free <= 0:
        return
    head = (select(EventQueue.id).where(EventQueue.event_id == event_id, EventQueue.state == "waiting", ~_dead())
            .order_by(EventQueue.id).limit(free))
    until = func.now() + timedelta(minutes=settings.queue_pick_minutes)
    _run(db, update(EventQueue).where(EventQueue.id.in_(head)).values(state="active", pick_until=until, expires_at=until))


def _pick_over(db: Session, row: EventQueue) -> bool:
    return bool(db.scalar(select(EventQueue.pick_until <= func.now()).where(EventQueue.id == row.id)))


def enter(db: Session, user_id: int, event_id: int) -> EventQueue:
    """Vào hàng, hoặc trả lại chỗ đang có. Còn chỗ và không ai chờ trước → 'active' ngay."""
    mine = current(db, user_id, event_id)
    if mine is not None and mine.state == "active" and not _pick_over(db, mine):
        return mine  # đang có lượt: không lấy khoá, nếu không người mua phải chờ cả đoàn người đang vào hàng
    lock_event(db, event_id)
    _after_lock()
    _run(db, delete(EventQueue).where(_mine(user_id, event_id), _dead()))
    # Câu UPDATE khoá dòng của mình tới khi commit. Nó không thấy dòng nào khi tab khác vừa trả chỗ xen giữa → chèn lại
    while True:
        db.execute(insert(EventQueue).values(event_id=event_id, user_id=user_id, state="waiting",
                                             ahead_at_join=_count(db, event_id, "waiting")).on_conflict_do_nothing())
        if _run(db, update(EventQueue).where(_mine(user_id, event_id)).values(last_seen_at=func.now())):
            break
    _admit(db, event_id)
    mine = current(db, user_id, event_id)
    # Đang giữ vé mà đã hết 5 phút chọn: không ai chờ thì cho chọn lại; có người chờ thì để nguyên (require_turn sẽ từ chối)
    if mine.state == "active" and _pick_over(db, mine) and _count(db, event_id, "waiting") == 0:
        until = func.now() + timedelta(minutes=settings.queue_pick_minutes)
        _run(db, update(EventQueue).where(EventQueue.id == mine.id)
             .values(pick_until=until, expires_at=func.greatest(EventQueue.expires_at, until)))
        mine = current(db, user_id, event_id)
    return mine


def poll(db: Session, user_id: int, event_id: int) -> EventQueue | None:
    """Trang chờ hỏi định kỳ: báo còn ở đây, và cho người đầu hàng vào nếu có chỗ. None = không (còn) ở trong hàng."""
    _run(db, update(EventQueue).where(_mine(user_id, event_id), EventQueue.state == "waiting", ~_dead()).values(last_seen_at=func.now()))
    row = current(db, user_id, event_id)
    # Hàng trăm trang cùng hỏi: chỉ thử khoá khi có chỗ trống; ai đó đang giữ khoá thì họ lo việc cho vào
    if (row is not None and row.state == "waiting" and _free_slots(db, event_id) > 0
            and db.scalar(select(func.pg_try_advisory_xact_lock(LOCK_SPACE, event_id)))):
        _admit(db, event_id)
        row = current(db, user_id, event_id)
    return row


def _holding_until(db: Session, user_id: int, event_id: int) -> datetime | None:
    """Hạn muộn nhất của các đơn thường đang giữ vé ở sự kiện này"""
    return db.scalar(select(func.max(Order.expires_at)).where(
        Order.user_id == user_id, Order.event_id == event_id, Order.kind == "primary", Order.status == "pending",
        Order.expires_at > func.now()))


def leave(db: Session, user_id: int, event_id: int) -> None:
    """Rời hàng / thôi chọn vé. Đang giữ vé thì chỗ còn tới khi thanh toán, hủy đơn hoặc hết giờ."""
    if _holding_until(db, user_id, event_id) is None:
        _run(db, delete(EventQueue).where(_mine(user_id, event_id)))


def mark_holding(db: Session, user_id: int, event_id: int, expires_at: datetime) -> None:
    """Vừa giữ vé xong: chỗ kéo dài tới hạn của đơn. Hết giờ chọn vé → 409, người gọi rollback cả lần giữ vé."""
    if not _run(db, update(EventQueue).where(_mine(user_id, event_id), EventQueue.state == "active", EventQueue.pick_until > func.now())
                .values(expires_at=expires_at)):
        raise HTTPException(409, PICK_OVER)


def release(db: Session, user_id: int, event_id: int) -> None:
    """Đơn thường vừa trả tiền / bị hủy: trả chỗ, trừ khi còn đơn khác đang giữ vé ở cùng sự kiện"""
    until = _holding_until(db, user_id, event_id)
    if until is None:
        _run(db, delete(EventQueue).where(_mine(user_id, event_id)))
    else:
        _run(db, update(EventQueue).where(_mine(user_id, event_id), EventQueue.state == "active").values(expires_at=until))


def clear_event(db: Session, event_id: int) -> None:
    _run(db, delete(EventQueue).where(EventQueue.event_id == event_id))


def sweep(db: Session) -> int:
    """Vòng dọn nền: xoá dòng chết của mọi sự kiện. Chỉ để gọn bảng, mọi phép đếm đều đã bỏ qua chúng."""
    # SKIP LOCKED: dòng đang được một lượt giữ vé cập nhật thì để yên, lượt sau dọn
    dead = select(EventQueue.id).where(_dead()).with_for_update(skip_locked=True)
    return _run(db, delete(EventQueue).where(EventQueue.id.in_(dead)))


def ahead_of(db: Session, row: EventQueue) -> int:
    return db.scalar(select(func.count()).select_from(EventQueue).where(
        EventQueue.event_id == row.event_id, EventQueue.state == "waiting", EventQueue.id < row.id, ~_dead())) or 0


def stats(db: Session, event_id: int) -> dict[str, int]:
    return {"active": _count(db, event_id, "active"), "waiting": _count(db, event_id, "waiting")}


def require_turn(db: Session, user_id: int, event_id: int) -> None:
    """Gọi TRƯỚC khi giữ vé. Người chưa vào hàng được xử lý như vừa vào. Commit ngay để không giữ khoá của sự kiện lúc giữ vé."""
    row = enter(db, user_id, event_id)
    waiting = row.state == "waiting"
    over = not waiting and _pick_over(db, row)
    db.commit()
    if waiting:
        raise HTTPException(409, NOT_YOUR_TURN)
    if over:
        raise HTTPException(409, PICK_OVER)
