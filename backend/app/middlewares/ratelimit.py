"""Chống dò mật khẩu: sai 5 lần → khoá 15 phút (theo từng cặp IP | email-hoặc-sđt).
Lưu trong bộ nhớ của tiến trình — giống bản Node; khởi động lại server thì xoá hết."""
import math
import threading
import time
from collections.abc import Callable
from datetime import timedelta

from fastapi import HTTPException, Request


class LoginLimiter:
    def __init__(self, max_fails: int = 5, lock: timedelta = timedelta(minutes=15),
                 clock: Callable[[], float] = time.monotonic) -> None:
        self.max_fails = max_fails
        self.lock_seconds = lock.total_seconds()
        self.clock = clock
        self._state: dict[str, list[float]] = {}  # key → [số lần sai, khoá đến (giây)]
        self._mutex = threading.Lock()

    def check(self, key: str) -> None:
        with self._mutex:
            fails_until = self._state.get(key)
            wait = (fails_until[1] - self.clock()) if fails_until else 0
        if wait > 0:
            mins = math.ceil(wait / 60)
            raise HTTPException(429, f"Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau {mins} phút.")

    def fail(self, key: str) -> None:
        with self._mutex:
            state = self._state.setdefault(key, [0, 0.0])
            state[0] += 1
            if state[0] >= self.max_fails:
                state[0] = 0
                state[1] = self.clock() + self.lock_seconds

    def clear(self, key: str) -> None:
        with self._mutex:
            self._state.pop(key, None)


login_limiter = LoginLimiter()


def get_login_limiter() -> LoginLimiter:
    """Dependency — test thay bằng limiter có đồng hồ giả"""
    return login_limiter


class RequestQuota:
    """Giới hạn SỐ LẦN GỌI (kể cả thành công) trong một cửa sổ thời gian, theo IP. LoginLimiter chỉ đếm lần đăng nhập SAI.
    Đếm trong bộ nhớ từng tiến trình: chạy N worker thì hạn mức thực tế tối đa gấp N."""

    def __init__(self, max_calls: int, window: timedelta, clock: Callable[[], float] = time.monotonic) -> None:
        self.max_calls = max_calls
        self.window = window.total_seconds()
        self.clock = clock
        self._state: dict[str, list[float]] = {}  # key → [số lần gọi, hết cửa sổ lúc (giây)]
        self._mutex = threading.Lock()

    def hit(self, key: str) -> None:
        now = self.clock()
        with self._mutex:
            if len(self._state) > 10_000:  # không để nhiều IP lạ làm phình bộ nhớ
                self._state = {k: v for k, v in self._state.items() if v[1] > now}
            state = self._state.get(key)
            if state is None or state[1] <= now:
                state = self._state[key] = [0, now + self.window]
            state[0] += 1
            wait = state[1] - now if state[0] > self.max_calls else 0
        if wait > 0:
            raise HTTPException(429, "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
                                headers={"Retry-After": str(math.ceil(wait))})

    def reset(self) -> None:
        with self._mutex:
            self._state.clear()

    def __call__(self, request: Request) -> None:
        """Dùng làm dependency: dependencies=[Depends(forgot_quota)]"""
        self.hit(request.client.host if request.client else "?")


forgot_quota = RequestQuota(10, timedelta(minutes=15))  # mỗi lần gọi ghi một dòng password_resets
register_quota = RequestQuota(30, timedelta(hours=1))  # cả lớp có thể chung một IP khi demo
chatbot_quota = RequestQuota(20, timedelta(minutes=1))  # mỗi câu hỏi có thể tốn tiền API
login_quota = RequestQuota(100, timedelta(minutes=15))  # dò mật khẩu RẢI trên nhiều tài khoản: LoginLimiter khoá theo IP + tài khoản nên không thấy
upload_quota = RequestQuota(60, timedelta(hours=1))  # theo TÀI KHOẢN: gọi thẳng API tải ảnh liên tục làm đầy đĩa
money_code_quota = RequestQuota(10, timedelta(hours=1))  # theo TÀI KHOẢN: mỗi lần xin mã là một email
contact_quota = RequestQuota(5, timedelta(hours=1))  # theo TÀI KHOẢN: mỗi câu hỏi là một email tới Ban tổ chức
report_quota = RequestQuota(10, timedelta(hours=1))  # theo TÀI KHOẢN: báo cáo hàng loạt sự kiện
ticket_mail_quota = RequestQuota(5, timedelta(hours=1))  # theo TÀI KHOẢN: mỗi lần gửi lại vé là một email
gift_quota = RequestQuota(10, timedelta(hours=1))  # theo TÀI KHOẢN: tặng vé; cũng chặn dò email nào đã có tài khoản
refund_quota = RequestQuota(5, timedelta(hours=1))  # theo TÀI KHOẢN: mỗi yêu cầu hoàn tiền là một việc cho Admin
QUOTAS = (refund_quota, gift_quota, ticket_mail_quota, report_quota, contact_quota, money_code_quota, upload_quota, login_quota, forgot_quota, register_quota, chatbot_quota)
