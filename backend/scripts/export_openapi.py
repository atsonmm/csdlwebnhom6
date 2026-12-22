"""Xuất mô tả API (OpenAPI 3) ra docs/openapi.json — tài liệu API nộp kèm (thông báo mục VI: "mô tả API").

    cd backend
    .venv/Scripts/python.exe scripts/export_openapi.py          # ghi docs/openapi.json
    .venv/Scripts/python.exe scripts/export_openapi.py --check  # thoát mã 1 nếu file đã cũ (dùng trong test / CI)

File được sinh thẳng từ mã (FastAPI), nên luôn khớp các route và schema thật; chạy lại sau khi thêm / đổi API.
"""
import argparse
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))
OUT = BACKEND.parent / "docs" / "openapi.json"


def render() -> str:
    from app.main import app

    return json.dumps(app.openapi(), ensure_ascii=False, indent=2, sort_keys=True) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="chỉ kiểm tra file có khớp mã hiện tại không")
    args = ap.parse_args()
    text = render()
    if args.check:
        ok = OUT.is_file() and OUT.read_text(encoding="utf-8") == text
        print("openapi.json còn mới" if ok else "openapi.json đã cũ — chạy lại scripts/export_openapi.py")
        return 0 if ok else 1
    OUT.write_text(text, encoding="utf-8", newline="\n")
    paths = json.loads(text)["paths"]
    print(f"Đã ghi {OUT} ({len(paths)} đường dẫn, {sum(len(v) for v in paths.values())} thao tác)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
