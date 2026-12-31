"""Sự kiện online: ô địa chỉ (events.address) chứa link / hướng dẫn tham gia nên không bao giờ được trả ra công khai"""


def public_address(ev) -> str:
    """Địa chỉ cho người chưa có vé: sự kiện online → chuỗi rỗng"""
    return "" if ev.is_online else ev.address


def join_info(ev) -> str | None:
    """Link / hướng dẫn tham gia cho người có vé; None = không phải sự kiện online hoặc Ban tổ chức chưa điền"""
    text = (ev.address or "").strip()
    return text if ev.is_online and text and not text.startswith("[ĐỊA CHỈ]") else None
