"""Chống dò mật khẩu: sai 5 lần → khoá 15 phút (theo từng cặp IP | email-hoặc-sđt).
Bộ đếm có tên nằm ở bảng rate_counters (migration 0037) nên mọi tiến trình đếm chung và khởi động lại không mất.
CSDL lỗi, hoặc chưa gọi use_database (test), thì tạm đếm trong bộ nhớ của tiến trình."""
import hashlib
import logging
import math
import threading
import time
from collections.abc import Callable
from datetime import timedelta

from fastapi import HTTPException, Request
from sqlalchemy import Engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

log = logging.getLogger("ticketnow.ratelimit")
_engine: Engine | None = None


def use_database(engine: Engine | None) -> None:
    global _engine
    _engine = engine


def _run(sql: str, name: str | None, key: str, **params):
    """Chạy một câu SQL trên bộ đếm trong giao dịch riêng (lần gọi bị từ chối vẫn được đếm) → (đã chạy được chưa, dòng kết quả)"""
    if _engine is None or name is None:
        return False, None
    try:
        with _engine.begin() as conn:
            res = conn.execute(text(sql), {"k": hashlib.sha256(f"{name}|{key}".encode("utf-8", "replace")).hexdigest(), **params})
            return True, res.first() if res.returns_rows else None
    except SQLAlchemyError as e:
        log.error("Không dùng được bảng rate_counters (%s), tạm đếm trong bộ nhớ", type(e).__name__)
        return False, None


def sweep(db: Session) -> None:
    """Xoá bộ đếm đã hết hạn quá một ngày (hold_sweeper gọi định kỳ)"""
    db.execute(text("DELETE FROM rate_counters WHERE until < now() - interval '1 day'"))


SQL_HIT = """INSERT INTO rate_counters AS r (key, hits, until) VALUES (:k, 1, now() + make_interval(secs => :window))
ON CONFLICT (key) DO UPDATE SET hits = CASE WHEN r.until <= now() THEN 1 ELSE r.hits + 1 END,
                                until = CASE WHEN r.until <= now() THEN excluded.until ELSE r.until END
RETURNING hits, extract(epoch FROM until - now())::float8"""
SQL_WAIT = "SELECT extract(epoch FROM until - now())::float8 FROM rate_counters WHERE key = :k"
SQL_FAIL = """INSERT INTO rate_counters AS r (key, hits, until) VALUES (:k, 1, now())
ON CONFLICT (key) DO UPDATE SET hits = CASE WHEN r.hits + 1 >= :max THEN 0 ELSE r.hits + 1 END,
                                until = CASE WHEN r.hits + 1 >= :max THEN now() + make_interval(secs => :lock) ELSE greatest(r.until, now()) END"""
SQL_CLEAR = "DELETE FROM rate_counters WHERE key = :k"


class LoginLimiter:
    def __init__(self, max_fails: int = 5, lock: timedelta = timedelta(minutes=15),
                 clock: Callable[[], float] = time.monotonic, name: str | None = None) -> None:
        self.name = name
        self.max_fails = max_fails
        self.lock_seconds = lock.total_seconds()
        self.clock = clock
        self._state: dict[str, list[float]] = {}  # key → [số lần sai, khoá đến (giây)]
        self._mutex = threading.Lock()

    def check(self, key: str) -> None:
        done, row = _run(SQL_WAIT, self.name, key)
        if done:
            wait = row[0] if row else 0
        else:
            with self._mutex:
                fails_until = self._state.get(key)
                wait = (fails_until[1] - self.clock()) if fails_until else 0
        if wait > 0:
            mins = math.ceil(wait / 60)
            raise HTTPException(429, f"Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau {mins} phút.")

    def fail(self, key: str) -> None:
        if _run(SQL_FAIL, self.name, key, max=self.max_fails, lock=self.lock_seconds)[0]:
            return
        with self._mutex:
            state = self._state.setdefault(key, [0, 0.0])
            state[0] += 1
            if state[0] >= self.max_fails:
                state[0] = 0
                state[1] = self.clock() + self.lock_seconds

    def clear(self, key: str) -> None:
        _run(SQL_CLEAR, self.name, key)
        with self._mutex:
            self._state.pop(key, None)


login_limiter = LoginLimiter(name="login")


def get_login_limiter() -> LoginLimiter:
    """Dependency — test thay bằng limiter có đồng hồ giả"""
    return login_limiter


class RequestQuota:
    """Giới hạn SỐ LẦN GỌI (kể cả thành công) trong một cửa sổ thời gian, theo IP. LoginLimiter chỉ đếm lần đăng nhập SAI."""

    def __init__(self, max_calls: int, window: timedelta, clock: Callable[[], float] = time.monotonic,
                 name: str | None = None) -> None:
        self.name = name
        self.max_calls = max_calls
        self.window = window.total_seconds()
        self.clock = clock
        self._state: dict[str, list[float]] = {}  # key → [số lần gọi, hết cửa sổ lúc (giây)]
        self._mutex = threading.Lock()

    def hit(self, key: str) -> None:
        done, row = _run(SQL_HIT, self.name, key, window=self.window)
        wait = (row[1] if row[0] > self.max_calls else 0) if done else self._hit_memory(key)
        if wait > 0:
            raise HTTPException(429, "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
                                headers={"Retry-After": str(math.ceil(wait))})

    def _hit_memory(self, key: str) -> float:
        now = self.clock()
        with self._mutex:
            if len(self._state) > 10_000:  # không để nhiều IP lạ làm phình bộ nhớ
                self._state = {k: v for k, v in self._state.items() if v[1] > now}
            state = self._state.get(key)
            if state is None or state[1] <= now:
                state = self._state[key] = [0, now + self.window]
            state[0] += 1
            return state[1] - now if state[0] > self.max_calls else 0

    def reset(self) -> None:
        with self._mutex:
            self._state.clear()

    def __call__(self, request: Request) -> None:
        """Dùng làm dependency: dependencies=[Depends(forgot_quota)]"""
        self.hit(request.client.host if request.client else "?")


forgot_quota = RequestQuota(10, timedelta(minutes=15), name="forgot")  # mỗi lần gọi ghi một dòng password_resets
register_quota = RequestQuota(90, timedelta(hours=1), name="register")  # cả lớp có thể chung một IP khi demo; mỗi người gọi 2–3 lần (xin mã, nhập mã)
signup_code_quota = RequestQuota(5, timedelta(hours=1), name="signup_code")  # theo EMAIL nhận: không để ai dội thư vào hộp thư của người khác
chatbot_quota = RequestQuota(20, timedelta(minutes=1), name="chatbot")  # mỗi câu hỏi có thể tốn tiền API
chatbot_daily_quota = RequestQuota(200, timedelta(days=1), name="chatbot_daily")  # số câu dùng AI mỗi ngày cho CẢ trang web (khoá = ngày)
login_quota = RequestQuota(100, timedelta(minutes=15), name="login")  # dò mật khẩu RẢI trên nhiều tài khoản: LoginLimiter khoá theo IP + tài khoản nên không thấy
upload_quota = RequestQuota(60, timedelta(hours=1), name="upload")  # theo TÀI KHOẢN: gọi thẳng API tải ảnh liên tục làm đầy đĩa
money_code_quota = RequestQuota(10, timedelta(hours=1), name="money_code")  # theo TÀI KHOẢN: mỗi lần xin mã là một email
contact_quota = RequestQuota(5, timedelta(hours=1), name="contact")  # theo TÀI KHOẢN: mỗi câu hỏi là một email tới Ban tổ chức
report_quota = RequestQuota(10, timedelta(hours=1), name="report")  # theo TÀI KHOẢN: báo cáo hàng loạt sự kiện
ticket_mail_quota = RequestQuota(5, timedelta(hours=1), name="ticket_mail")  # theo TÀI KHOẢN: mỗi lần gửi lại vé là một email
gift_quota = RequestQuota(10, timedelta(hours=1), name="gift")  # theo TÀI KHOẢN: tặng vé; cũng chặn dò email nào đã có tài khoản
refund_quota = RequestQuota(5, timedelta(hours=1), name="refund")  # theo TÀI KHOẢN: mỗi yêu cầu hoàn tiền là một việc cho Admin
QUOTAS = (refund_quota, gift_quota, ticket_mail_quota, report_quota, contact_quota, signup_code_quota, money_code_quota, upload_quota, login_quota, forgot_quota, register_quota, chatbot_quota, chatbot_daily_quota)
