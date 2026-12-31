"""Bỏ dấu tiếng Việt để tìm kiếm — giống hệt normalizeVi trong src/lib/utils.js"""
import re
import unicodedata

_COMBINING = re.compile(f"[{chr(0x300)}-{chr(0x36F)}]")  # các dấu kết hợp U+0300..U+036F


# Chữ cái / ký hiệu nhìn như khoảng trống mà Unicode không xếp vào nhóm tàng hình
_BLANK = set("\u115f\u1160\u2800\u3164\uffa0")
_ZWJ = "\u200d"  # nối emoji (👨‍👩‍👧), giữ lại khi đứng sau emoji
MAX_MARKS = 2  # một chữ tiếng Việt có nhiều nhất 2 dấu


def _keep(ch: str, before: str) -> bool:
    if ch in "\n\t\0":  # \0 để nguyên: PostgreSQL từ chối → 400
        return True
    if ch == _ZWJ:
        return unicodedata.category(before) in ("So", "Sk", "Mn") if before else False
    return ch not in _BLANK and unicodedata.category(ch) not in ("Cc", "Cf", "Cs", "Co")


def clean_text(s: str) -> str:
    """Bỏ thứ không nhìn thấy (ký tự điều khiển, tàng hình, đảo chiều chữ, mã Unicode hỏng) và dấu chồng chất; gộp dấu về NFC.
    Chữ tiếng Việt, emoji, xuống dòng giữ nguyên"""
    if s.isascii() and s.isprintable():
        return s
    out: list[str] = []
    for ch in s.replace("\r\n", "\n").replace("\r", "\n"):
        if _keep(ch, out[-1] if out else ""):
            out.append(ch)
    kept, marks = [], 0
    for ch in unicodedata.normalize("NFC", "".join(out)):
        marks = marks + 1 if unicodedata.category(ch) in ("Mn", "Me") else 0
        if marks <= MAX_MARKS:
            kept.append(ch)
    return "".join(kept)


def one_line(s: str) -> str:
    """Tên, tiêu đề: xuống dòng và nhiều khoảng trắng liền nhau → một dấu cách"""
    return " ".join(s.split()) if "\0" not in s else s


LONGEST_WORD = 40


def has_words(s: str, n: int = 2, longest: int | None = LONGEST_WORD) -> bool:
    """Tên, tiêu đề đọc được: ít nhất n chữ cái hoặc chữ số, không có "từ" dài lê thê (WWWW…). Đoạn văn có thể chứa link: longest=None"""
    return sum(ch.isalnum() for ch in s) >= n and (longest is None or all(len(w) <= longest for w in s.split()))


def normalize_vi(s: str) -> str:
    """"Hà Nội" → "ha noi" (NFD, bỏ dấu kết hợp, đ→d, chữ thường, cắt khoảng trắng hai đầu)"""
    s = _COMBINING.sub("", unicodedata.normalize("NFD", s or ""))
    return s.replace("đ", "d").replace("Đ", "D").lower().strip()


def slugify(s: str) -> str:
    """Giống slugify trong src/lib/events.js: "Đêm Nhạc 2026" → "dem-nhac-2026" """
    return re.sub(r"[^a-z0-9]+", "-", normalize_vi(s)).strip("-")


def search_text_for(title: str, city: str, venue: str, category_label: str) -> str:
    """Cột events.search_text — cùng công thức với backend/seed/export_catalog.mjs"""
    return normalize_vi(f"{title} {city} {venue} {category_label}")
