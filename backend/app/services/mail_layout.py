"""Khung HTML chung của mọi email: đầu thư có logo, thẻ nội dung, nút, vé kèm QR, chân thư.

Viết bằng <table> và style nội tuyến vì Gmail, Outlook bỏ qua phần lớn CSS hiện đại. Màu lấy theo frontend/src/styles/index.css."""
from functools import cache
from html import escape
from pathlib import Path

LOGO_CID = "logo@ticketnow"
BG, CARD, INK, MUTED, LINE = "#f0ece2", "#ffffff", "#17201b", "#6a6f66", "#d8d3c4"
ACCENT, DANGER, GOLD, CREAM = "#1f4d3a", "#a8321f", "#c9a24a", "#faf7ef"
SANS = "Inter,'Segoe UI',Arial,sans-serif"
SERIF = "Newsreader,Georgia,'Times New Roman',serif"  # chỉ dùng cho chữ TicketNow: Georgia vẽ vỡ dấu tiếng Việt (ế, ố)
MONO = "Menlo,Consolas,monospace"
TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"'


@cache
def logo_png() -> bytes:
    """Logo nhúng thẳng vào thư (cid): vẫn hiện khi trình đọc thư chặn ảnh tải từ ngoài"""
    return (Path(__file__).parents[1] / "assets" / "logo-email.png").read_bytes()


def ticket(cid: str, code: str, label: str) -> str:
    """Một vé: dải tên hạng vé, QR, mã vé. QR luôn trên nền trắng để máy quét đọc được"""
    return (f'<table {TABLE} style="margin:0 0 16px;border:1px solid {LINE};border-radius:12px;border-collapse:separate;overflow:hidden">'
            f'<tr><td style="background:{ACCENT};color:{CREAM};padding:12px 20px;font-size:15px;font-weight:700">{escape(label)}</td></tr>'
            f'<tr><td align="center" style="background:#ffffff;padding:20px 20px 12px">'
            f'<img src="cid:{escape(cid)}" width="190" height="190" alt="Mã QR {escape(code)}" style="display:block;border:0"></td></tr>'
            f'<tr><td align="center" style="background:#ffffff;padding:12px 20px 18px;border-top:2px dashed {LINE}">'
            f'<div style="font-size:12px;color:{MUTED}">Mã vé</div>'
            f'<div style="font-family:{MONO};font-size:20px;font-weight:700;letter-spacing:2px;color:{INK}">{escape(code)}</div></td></tr></table>')


def code_box(code: str) -> str:
    """Mã xác nhận, chữ lớn, tách đôi cho dễ đọc; bôi đen chép ra vẫn là 6 số liền"""
    half = f'{escape(code[:3])}<span style="padding-left:14px">{escape(code[3:])}</span>'
    return (f'<table {TABLE} style="margin:0 0 24px"><tr><td align="center" bgcolor="{BG}" style="background:{BG};padding:20px 12px;'
            f'border-radius:12px;font-size:36px;font-weight:700;letter-spacing:6px;color:{ACCENT}">{half}</td></tr></table>')


def _details(rows: list[tuple[str, str]]) -> str:
    if not rows:
        return ""
    cells = "".join(
        f'<tr><td width="112" style="padding:10px 12px 10px 0;color:{MUTED};font-size:14px;vertical-align:top;{edge}">{escape(k)}</td>'
        f'<td style="padding:10px 0;font-size:15px;font-weight:600;vertical-align:top;word-break:break-word;{edge}">{escape(v)}</td></tr>'
        for i, (k, v) in enumerate(rows) for edge in [f"border-top:1px solid {LINE}" if i else ""])
    return (f'<table {TABLE} style="margin:0 0 24px;background:{CREAM};border-radius:12px;border-collapse:separate">'
            f'<tr><td style="padding:6px 20px"><table {TABLE}>{cells}</table></td></tr></table>')


def _button(label: str, url: str) -> str:
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px"><tr>'
            f'<td bgcolor="{ACCENT}" style="background:{ACCENT};border-radius:10px"><a href="{escape(url)}" target="_blank" '
            f'style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none">{escape(label)}</a>'
            f'</td></tr></table>')


def render(title: str, intro: str, rows: list[tuple[str, str]] = (), *, cards: str = "", button: tuple[str, str] | None = None,
           note: str = "", home: str = "", alert: bool = False) -> str:
    """cards: HTML đã dựng bằng ticket(). button: (chữ, địa chỉ đầy đủ). alert: tin xấu (huỷ, từ chối) → vạch đỏ thay vạch vàng"""
    brand = (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
             f'<td style="padding-right:12px"><img src="cid:{LOGO_CID}" width="44" height="44" alt="" style="display:block;border:0"></td>'
             f'<td style="font-family:{SERIF};font-size:26px;font-weight:600;color:{CREAM}">TicketNow</td></tr></table>')
    if home:
        brand = f'<a href="{escape(home)}" target="_blank" style="text-decoration:none;color:{CREAM}">{brand}</a>'
        site = escape(home.split("://", 1)[-1])
        home = f'<br><a href="{escape(home)}" target="_blank" style="color:{ACCENT};font-weight:600;text-decoration:none">{site}</a>'
    note_html = (f'<p style="margin:0 0 24px;padding-top:16px;border-top:1px solid {LINE};color:{MUTED};font-size:14px;line-height:1.6">'
                 f'{escape(note)}</p>') if note else ""
    return (
        f'<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<meta name="color-scheme" content="light"><title>{escape(title)}</title></head>'
        f'<body style="margin:0;padding:0;background:{BG}">'
        # Dòng xem trước trong danh sách thư, không hiện trong thân thư
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0">{escape(intro)}</div>'
        f'<table {TABLE} bgcolor="{BG}" style="background:{BG};font-family:{SANS};color:{INK}"><tr><td align="center" style="padding:28px 12px">'
        f'<table {TABLE} style="max-width:560px;text-align:left">'
        f'<tr><td bgcolor="{ACCENT}" style="background:{ACCENT};padding:22px 28px;border-radius:16px 16px 0 0;'
        f'border-bottom:4px solid {DANGER if alert else GOLD}">{brand}</td></tr>'
        f'<tr><td bgcolor="{CARD}" style="background:{CARD};padding:32px 28px 8px;border-radius:0 0 16px 16px">'
        f'<h1 style="margin:0 0 12px;font-size:24px;line-height:1.35;font-weight:700;color:{DANGER if alert else INK};'
        f'word-break:break-word">{escape(title)}</h1>'
        f'<p style="margin:0 0 24px;font-size:16px;line-height:1.6">{escape(intro)}</p>'
        f'{_details(rows)}{cards}{_button(*button) if button else ""}{note_html}</td></tr>'
        f'<tr><td align="center" style="padding:20px 28px;color:{MUTED};font-size:13px;line-height:1.7">'
        f'Thư tự động từ TicketNow, bạn không cần trả lời.{home}</td></tr>'
        f'</table></td></tr></table></body></html>')
