"""Cấu hình đọc từ biến môi trường / backend/.env"""
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]  # backend/


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+psycopg://ticketnhip:ticketnhip@localhost:5432/ticketnhip"
    test_database_url: str = "postgresql+psycopg://ticketnhip:ticketnhip@localhost:5432/ticketnhip_test"
    # Mặc định "prod" (an toàn khi quên cấu hình): cookie Secure, không in SQL, không trả devResetUrl.
    # Máy phát triển đặt ENV=dev trong backend/.env (xem .env.example).
    env: Literal["dev", "prod"] = "prod"
    # Cờ Secure của cookie phiên: None = theo ENV (prod → Secure). Đặt COOKIE_SECURE=false khi chạy qua HTTP thuần
    # (máy ảo chưa có HTTPS) — nếu không trình duyệt sẽ không gửi cookie và mọi trang cần đăng nhập đều lỗi.
    cookie_secure: bool | None = None
    # Địa chỉ web công khai, vd. https://ve.example.vn: dựng liên kết đặt lại mật khẩu. Để trống → lấy theo header Host của request,
    # kẻ tấn công tự đổi Host được nên PHẢI đặt khi chạy thật.
    public_url: str = ""
    # Gửi email (liên kết đặt lại mật khẩu). Để trống SMTP_HOST → không gửi; khi dev liên kết hiện trên web, khi chạy thật thì không hiện ở đâu cả.
    # Gmail: SMTP_HOST=smtp.gmail.com, SMTP_PORT=587, SMTP_PASSWORD là "mật khẩu ứng dụng", không phải mật khẩu Gmail.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_from: str = ""  # để trống = SMTP_USER
    alert_email: str = ""  # nhận cảnh báo truy cập bất thường (services/alerts.py); để trống = chỉ ghi log
    # Đăng nhập bằng Google: OAuth Client ID (công khai, không phải khoá bí mật). Để trống → không hiện nút Google.
    google_client_id: str = ""
    # Chuyển khoản VietQR (services/payments.py). Để trống BANK_ACCOUNT → thanh toán mô phỏng.
    bank_code: str = ""  # MB, VCB, TCB… xem payments.BANKS
    bank_account: str = ""
    bank_holder: str = ""
    pay_amount: int = Field(default=5000, ge=0)  # bản demo chỉ thu tối đa chừng này mỗi đơn; 0 = thu đúng giá vé
    # Khoá webhook SePay: có khoá → chỉ sinh vé khi tiền về. Để trống → khách tự bấm "Tôi đã chuyển khoản"
    sepay_webhook_key: SecretStr = SecretStr("")
    admin_email: str = "admin@ticketnhip.vn"
    admin_password: str | None = None
    # Ảnh sự kiện do BTC upload (migration 0009) — ngoài mã nguồn; Docker đặt UPLOAD_DIR=/data/uploads (volume)
    # Giữ vé khi đặt (migration 0018): số phút một đơn 'pending' được giữ chỗ; vòng dọn nền chạy mỗi sweeper_seconds giây (0 = tắt)
    hold_minutes: int = 15
    hold_sweeper_seconds: float = 60.0
    # Phòng chờ theo sự kiện (services/event_queue.py): số phút chọn vé mỗi lượt; đang chờ mà trang ngừng hỏi quá số giây này → mất chỗ.
    # Trình duyệt chỉ cho tab ẩn chạy khoảng mỗi phút một lần nên đừng đặt dưới 90.
    queue_pick_minutes: int = 5
    queue_absent_seconds: int = 120
    # Chống treo khi đông khách (middlewares/overload.py), tính cho MỖI tiến trình uvicorn: số request xử lý cùng lúc và số giây xếp hàng tối đa.
    # Số kết nối CSDL mỗi tiến trình = max_active_requests + 5; tổng mọi tiến trình phải dưới max_connections của PostgreSQL (100).
    max_active_requests: int = 15
    overload_wait_seconds: float = 10.0
    # Chatbot AI (Claude): khoá chỉ đọc từ biến môi trường ANTHROPIC_API_KEY (backend/.env), KHÔNG ghi vào mã. Để trống → chatbot dùng bộ luật dự phòng.
    anthropic_api_key: SecretStr = SecretStr("")  # SecretStr: repr / log / model_dump đều hiện ********, không lộ khoá
    chatbot_model: str = "claude-haiku-5-5"  # rẻ nhất, đủ cho tra cứu; đổi sang "claude-opus-5-5" nếu cần câu trả lời tốt hơn (giá gấp 40 lần)
    upload_dir: Path = BACKEND_DIR.parent / ".data" / "uploads"


settings = Settings()
