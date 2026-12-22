"""Khoá API (ANTHROPIC_API_KEY) không được lộ: không nằm trong mã / tài liệu, không bị Git theo dõi, không in ra log,
không có trong bất kỳ phản hồi API nào và không đi vào container frontend."""
import logging
import re
from pathlib import Path

import pytest

from app.config.settings import settings
from app.services import chatbot
from tests.booking_helpers import LEGACY

ROOT = Path(__file__).resolve().parents[2]  # thư mục ticketnhip/
FAKE_KEY = "sk-ant-api03-TESTKEY0123456789abcdefghijklmnop"
KEY_PATTERN = re.compile(r"sk-ant-[A-Za-z0-9_-]{16,}")
SKIP_DIRS = {"node_modules", ".venv", ".git", ".data", "dist", "__pycache__", ".pytest_cache"}
TEXT_SUFFIXES = {".py", ".js", ".jsx", ".ts", ".tsx", ".json", ".md", ".yml", ".yaml", ".toml", ".txt", ".sql", ".html",
                 ".css", ".sh", ".mjs", ".example", ".template", ".ini", ".cfg"}


def source_files():
    for p in ROOT.rglob("*"):
        if (p.is_file() and not SKIP_DIRS & set(p.relative_to(ROOT).parts)
                and p.name != ".env"  # .env thật được .gitignore chặn, được phép chứa khoá
                and (p.suffix in TEXT_SUFFIXES or p.name.startswith(".env"))):
            yield p


def test_no_api_key_in_source_or_docs():
    """Không file nào trong repo (mã, tài liệu, ví dụ cấu hình, test) chứa chuỗi giống khoá Anthropic"""
    me = Path(__file__).resolve()
    hits = [str(p.relative_to(ROOT)) for p in source_files()
            if p != me and KEY_PATTERN.search(p.read_text(encoding="utf-8", errors="ignore"))]
    assert hits == [], f"phát hiện chuỗi giống khoá API trong: {hits}"


def test_env_files_are_gitignored():
    ignore = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    for pattern in ("**/.env", "**/.env.*", "!**/.env.example"):
        assert pattern in ignore, f".gitignore thiếu {pattern}"
    for docker_ignore in ("backend/.dockerignore", "frontend/.dockerignore"):  # .env không chui vào image
        assert ".env" in (ROOT / docker_ignore).read_text(encoding="utf-8").splitlines()


def test_env_example_has_blank_key():
    line = next(x for x in (ROOT / "backend/.env.example").read_text(encoding="utf-8").splitlines()
                if x.startswith("ANTHROPIC_API_KEY"))
    assert line.strip() == "ANTHROPIC_API_KEY="


def test_env_examples_have_blank_secrets():
    for f in (".env.example", "backend/.env.example"):
        for line in (ROOT / f).read_text(encoding="utf-8").splitlines():
            if line.startswith(("DUCKDNS_TOKEN", "SMTP_PASSWORD", "SMTP_USER")):
                assert line.strip().endswith("="), f"{f}: {line.split('=')[0]} phải để trống"


def test_key_only_goes_to_backend_container():
    compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    backend, frontend = compose.split("\n  backend:")[1].split("\n  frontend:")
    assert "ANTHROPIC_API_KEY" in backend and "ANTHROPIC" not in frontend.split("\nvolumes:")[0]


def test_frontend_never_reads_the_key():
    """Vite chỉ đưa biến VITE_* vào bundle; cấm đặt tên khoá theo kiểu đó và cấm tham chiếu trong mã giao diện"""
    for p in (ROOT / "frontend/src").rglob("*"):
        if p.is_file() and p.suffix in {".js", ".jsx", ".ts", ".tsx"}:
            assert "ANTHROPIC" not in p.read_text(encoding="utf-8", errors="ignore"), p
    dist = ROOT / "frontend/dist"
    if dist.is_dir():
        assert not any(KEY_PATTERN.search(p.read_text(encoding="utf-8", errors="ignore")) for p in dist.rglob("*.js"))


def test_settings_hide_the_key(monkeypatch):
    from pydantic import SecretStr

    monkeypatch.setattr(settings, "anthropic_api_key", SecretStr(FAKE_KEY))
    assert FAKE_KEY not in repr(settings) and FAKE_KEY not in str(settings)
    assert FAKE_KEY not in repr(settings.model_dump()) and FAKE_KEY not in settings.model_dump_json()
    assert chatbot._api_key() == FAKE_KEY  # chỉ hàm tạo client mới gỡ được khoá


def test_key_never_appears_in_responses_or_logs(api, monkeypatch, caplog):
    """Kể cả khi API Anthropic báo lỗi có kèm khoá trong thông điệp: khách không thấy, log không ghi"""
    from pydantic import SecretStr

    def boom():
        raise RuntimeError(f"401 invalid x-api-key {FAKE_KEY}")

    monkeypatch.setattr(settings, "anthropic_api_key", SecretStr(FAKE_KEY))
    monkeypatch.setattr(chatbot, "_make_client", boom)
    with caplog.at_level(logging.DEBUG):
        responses = [
            api.post("/api/chatbot", json={"message": "Vé được giữ chỗ bao lâu?"}),
            api.post("/api/chatbot", json={"message": f"tìm {LEGACY[0]['title']}"}),
            api.get("/api/health"),
            api.get("/openapi.json"),
            api.get("/api/khong-ton-tai"),
        ]
    assert all(FAKE_KEY not in r.text and "sk-ant-" not in r.text for r in responses)
    assert responses[0].json()["mode"] == "offline"  # lỗi API → dự phòng, khách vẫn được trả lời
    assert FAKE_KEY not in caplog.text and "sk-ant-" not in caplog.text
