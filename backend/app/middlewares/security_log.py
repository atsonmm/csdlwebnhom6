"""Nhật ký sự kiện bảo mật (checklist pentest mục 17): đăng nhập sai, bị từ chối quyền, vượt hạn mức, thân request bất thường.

Chỉ ghi mã phản hồi, phương thức, đường dẫn và IP. KHÔNG ghi query, cookie hay thân request (có thể chứa mật khẩu / token).
Đường dẫn in bằng %r để ký tự xuống dòng trong URL không giả được dòng log. Thao tác của admin ghi riêng ở bảng admin_actions."""
import logging

from fastapi import FastAPI, Request

log = logging.getLogger("ticketnhip.security")
SUSPICIOUS = {403, 411, 413, 415, 429}
LOGIN_PATH = "/api/auth/login"


async def log_event(request: Request, call_next):
    response = await call_next(request)
    status, path = response.status_code, request.url.path
    if status in SUSPICIOUS or (status == 401 and path == LOGIN_PATH):
        log.warning("[BẢO MẬT] %s %s %r ip=%s", status, request.method, path[:200], request.client.host if request.client else "?")
    return response


def install_security_log(app: FastAPI) -> None:
    app.middleware("http")(log_event)
