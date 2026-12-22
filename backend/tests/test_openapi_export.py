"""docs/openapi.json (tài liệu API nộp kèm) phải khớp mã hiện tại: thêm / đổi API mà quên chạy scripts/export_openapi.py → test báo"""
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent


def test_openapi_json_is_up_to_date():
    r = subprocess.run([sys.executable, str(BACKEND / "scripts" / "export_openapi.py"), "--check"],
                       capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stdout + r.stderr
