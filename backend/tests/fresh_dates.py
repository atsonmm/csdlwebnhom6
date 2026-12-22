"""Ngày trong dữ liệu mẫu (catalog.json, legacy_events.json) là ngày cố định tháng 11/2026: để lâu thì mọi sự kiện thành đã qua
và test đặt vé hỏng dù mã không đổi. load_json dời mọi mốc ISO theo CÙNG số tuần để suất sớm nhất luôn ở tương lai."""
import json
import math
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

FIRST_SHOW = datetime(2026, 11, 6, tzinfo=timezone.utc)  # trước suất sớm nhất của hai file
WEEKS = max(0, math.ceil((datetime.now(timezone.utc) + timedelta(days=2) - FIRST_SHOW) / timedelta(weeks=1)))
ISO = re.compile(r'"(\d{4}-\d\d-\d\dT[^"]+)"')


def _shift(m: re.Match) -> str:
    raw = m[1]
    sample = datetime.fromisoformat(raw.replace("Z", "+00:00")) + timedelta(weeks=WEEKS)
    return f'"{sample.date().isoformat()}{raw[10:]}"'  # chỉ đổi phần ngày, giữ nguyên cách viết giờ / múi giờ


def load_json(path: Path) -> Any:
    return json.loads(ISO.sub(_shift, path.read_text(encoding="utf-8")))
