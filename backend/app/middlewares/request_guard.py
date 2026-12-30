"""Middleware kiểm tra request ghi dữ liệu vào /api (JSON-only chống CSRF, giới hạn kích thước thân)"""
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
MAX_BODY_BYTES = 20 * 1024  # như express.json({ limit: '20kb' }) của bản Node
# Ngoại lệ DUY NHẤT: tải ảnh lên (ảnh sự kiện, ảnh đại diện; multipart). Cookie phiên SameSite=Lax nên form của trang khác không kèm phiên.
UPLOAD_PATHS = {"/api/organizer/upload", "/api/auth/avatar"}
MAX_UPLOAD_BODY = 2 * 1024 * 1024 + 64 * 1024  # ảnh 2 MB + phần đầu multipart
# Lưu sơ đồ vector (0014): spec có toạ độ từng khu + danh sách ghế bỏ / ghế xe lăn → lớn hơn 20 KB (vẫn là JSON)
MAP_SAVE_PREFIX = "/api/organizer/venue-maps"
MAX_MAP_BODY = 512 * 1024


def _api_error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": message})


async def json_only(request: Request, call_next):
    """Request ghi dữ liệu vào /api:
    - phải là JSON — cùng cookie SameSite=Lax giúp chống CSRF (form HTML của trang khác không gửi được JSON);
    - tối đa 20 KB và phải có Content-Length — chặn gửi thân dữ liệu khổng lồ làm cạn bộ nhớ / CPU."""
    if request.url.path in UPLOAD_PATHS and request.method == "POST":
        if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
            return _api_error(415, "Ảnh phải gửi dạng multipart/form-data")
        length = request.headers.get("content-length")
        if length is None or not length.isdigit():
            return _api_error(411, "Thiếu độ dài dữ liệu gửi lên (Content-Length)")
        if int(length) > MAX_UPLOAD_BODY:
            return _api_error(413, "Ảnh tối đa 2 MB")
        return await call_next(request)
    if request.url.path.startswith("/api/") and request.method not in SAFE_METHODS:
        ctype = request.headers.get("content-type", "").lower()
        if not ctype.startswith("application/json"):
            return _api_error(415, "Yêu cầu phải gửi dạng JSON")
        length = request.headers.get("content-length")
        if length is None:
            if request.headers.get("transfer-encoding"):
                return _api_error(411, "Thiếu độ dài dữ liệu gửi lên (Content-Length)")
        elif not length.isdigit():
            return _api_error(400, "Dữ liệu gửi lên không hợp lệ")
        elif int(length) > _limit(request):
            return _api_error(413, "Dữ liệu gửi lên quá lớn")
    return await call_next(request)


def _limit(request: Request) -> int:
    """POST /organizer/venue-maps và PUT /organizer/venue-maps/{id}: 512 KB; còn lại 20 KB"""
    path = request.url.path
    if request.method in ("POST", "PUT") and (path == MAP_SAVE_PREFIX or (
            path.startswith(MAP_SAVE_PREFIX + "/") and "/" not in path[len(MAP_SAVE_PREFIX) + 1:])):
        return MAX_MAP_BODY
    return MAX_BODY_BYTES


def install_request_guard(app: FastAPI) -> None:
    app.middleware("http")(json_only)
