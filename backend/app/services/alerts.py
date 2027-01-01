"""Cảnh báo truy cập bất thường (checklist pentest mục 17): một IP gây nhiều sự kiện bảo mật trong thời gian ngắn → ghi log mức CRITICAL
và gửi email tới ALERT_EMAIL. Đếm trong từng tiến trình: chỉ làm chậm cảnh báo một chút, đổi lại không thêm truy vấn khi đang bị dội."""
import threading
import time
from collections import deque
from collections.abc import Callable

from app.config.settings import settings
from app.services import mailer

THRESHOLD, WINDOW = 20, 600.0  # 20 sự kiện trong 10 phút
COOLDOWN = 3600.0  # mỗi IP tối đa một cảnh báo mỗi giờ
MAX_PER_HOUR = 5  # mọi IP cộng lại: kẻ tấn công đổi IP liên tục cũng không làm ngập hộp thư
MAX_IPS = 5_000


class Watcher:
    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self.clock = clock
        self._seen: dict[str, deque[float]] = {}
        self._quiet: dict[str, float] = {}
        self._sent: deque[float] = deque()
        self._mutex = threading.Lock()

    def record(self, ip: str) -> bool:
        """Ghi một sự kiện → True nếu phải cảnh báo ngay lúc này"""
        now = self.clock()
        with self._mutex:
            if len(self._seen) > MAX_IPS:
                self._seen = {k: v for k, v in self._seen.items() if v[-1] > now - WINDOW}
                self._quiet = {k: t for k, t in self._quiet.items() if t > now}
                if len(self._seen) > MAX_IPS:
                    self._seen.clear()
            hits = self._seen.setdefault(ip, deque(maxlen=THRESHOLD))
            hits.append(now)
            while self._sent and self._sent[0] <= now - 3600:
                self._sent.popleft()
            if len(hits) < THRESHOLD or hits[0] <= now - WINDOW or self._quiet.get(ip, 0) > now or len(self._sent) >= MAX_PER_HOUR:
                return False
            self._quiet[ip] = now + COOLDOWN
            self._sent.append(now)
            return True

    def reset(self) -> None:
        with self._mutex:
            self._seen.clear(), self._quiet.clear(), self._sent.clear()


watcher = Watcher()


def send(ip: str, last: str) -> None:
    """Gửi email (chậm → gọi trong luồng riêng). Chưa cấu hình SMTP hoặc ALERT_EMAIL → chỉ còn dòng log"""
    if settings.alert_email and mailer.configured():
        mailer.send(settings.alert_email, "[TicketNow] Cảnh báo truy cập bất thường",
                    f"Địa chỉ IP {ip} đã gây ít nhất {THRESHOLD} sự kiện bảo mật (đăng nhập sai, bị từ chối quyền, vượt hạn mức) trong "
                    f"{int(WINDOW // 60)} phút.\n\nSự kiện gần nhất: {last}\n\n"
                    "Xem chi tiết: docker compose logs backend | grep 'BẢO MẬT'\nMỗi IP chỉ báo một lần mỗi giờ.")
