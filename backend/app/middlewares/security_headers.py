"""Header bảo mật cho mọi phản hồi của API (checklist pentest mục 9, 14). Trang tĩnh do nginx phục vụ: xem frontend/nginx/.
HSTS do nginx gắn khi bật HTTPS (frontend/nginx/https.conf.template). CSP của trang cũng ở nginx; API chỉ trả dữ liệu nên cấm hết."""
from fastapi import FastAPI, Request

HEADERS = {
    "X-Content-Type-Options": "nosniff",  # trình duyệt không tự đoán kiểu file
    "X-Frame-Options": "DENY",  # chống clickjacking: không trang nào nhúng được vào iframe
    "Referrer-Policy": "strict-origin-when-cross-origin",  # không gửi đường dẫn (vd. ?reset=token) sang trang khác
}
API_CSP = "default-src 'none'; frame-ancestors 'none'"  # mở thẳng một URL /api trên trình duyệt cũng không chạy được gì


async def add_headers(request: Request, call_next):
    response = await call_next(request)
    for name, value in HEADERS.items():
        response.headers.setdefault(name, value)
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Content-Security-Policy", API_CSP)
    return response


def install_security_headers(app: FastAPI) -> None:
    app.middleware("http")(add_headers)
