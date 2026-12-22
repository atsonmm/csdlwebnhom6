"""Smoke test CHỈ ĐỌC cho TicketNhịp (Buổi 7, mục IX): chạy sau khi dựng / deploy để biết các tầng đã nối được với nhau.

    python scripts/smoke_release.py                                    # bản Docker, cổng 8080
    python scripts/smoke_release.py --base-url http://localhost:5173   # bản phát triển

Chứng minh: trang → proxy → FastAPI → PostgreSQL trả dữ liệu đúng dạng, API riêng tư đòi đăng nhập.
KHÔNG chứng minh: đặt vé, transaction, tranh chấp — phần đó do pytest kiểm (backend/tests)."""
import argparse
import json
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import urlopen


def get(base: str, path: str) -> tuple[int, bytes]:
    try:
        with urlopen(base.rstrip("/") + path, timeout=10) as r:
            return r.status, r.read()
    except HTTPError as e:
        return e.code, e.read()


def get_json(base: str, path: str) -> dict:
    status, body = get(base, path)
    check(status == 200, f"GET {path}: HTTP {status}")
    return json.loads(body)


def check(ok: bool, message: str) -> None:
    if not ok:
        raise AssertionError(message)


def run(base: str) -> None:
    status, body = get(base, "/")
    check(status == 200 and b'id="root"' in body, f"GET /: không phải trang React (HTTP {status})")
    print("PASS trang chủ")

    health = get_json(base, "/api/health")
    check(health.get("ok") is True, "/api/health không báo ok")
    print(f"PASS /api/health (PostgreSQL {health['postgres']})")

    events = get_json(base, "/api/events?limit=5")["events"]
    check(isinstance(events, list) and len(events) <= 5, "/api/events không tôn trọng limit=5")
    print(f"PASS /api/events?limit=5 ({len(events)} sự kiện)")

    if events:
        slug = quote(events[0]["slug"])
        tiers = get_json(base, f"/api/events/{slug}/availability")["tiers"]
        check(all(t["remaining"] >= 0 for t in tiers), f"{slug}: số vé còn lại bị âm")
        print(f"PASS vé còn lại không âm ({len(tiers)} hạng)")

    for path in ("/api/orders", "/api/admin/orders"):
        status, _ = get(base, path)
        check(status == 401, f"GET {path} khi chưa đăng nhập phải là 401, nhận {status}")
    print("PASS API riêng tư trả 401 khi chưa đăng nhập")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):  # console Windows mặc định không phải UTF-8
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Smoke test chỉ đọc của TicketNhịp")
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    try:
        run(parser.parse_args().base_url)
    except (AssertionError, KeyError, TypeError, ValueError, URLError, TimeoutError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        sys.exit(1)
