"""Body request (Pydantic) của nhóm API manage — tách từ routers/manage.py"""
from typing import Any
from pydantic import BaseModel


class OrganizerIn(BaseModel):
    orgName: Any = ""
    phone: Any = ""
    description: Any = ""

class ReviewIn(BaseModel):
    decision: Any = ""
    reason: Any = ""


class OrgEventIn(BaseModel):
    title: Any = ""
    category: Any = ""
    city: Any = ""
    venue: Any = ""
    address: Any = ""
    date: Any = ""
    startTime: Any = ""
    endTime: Any = ""
    description: Any = ""
    tiers: Any = None  # [{id?, name, price, quantity, perks}] — id chỉ dùng khi sửa (hạng cũ)
    saleStart: Any = ""  # "YYYY-MM-DDTHH:mm" giờ VN, không bắt buộc
    layout: Any = ""  # "list" (mặc định) | "zones" | "seats" (Task F1: bán theo sơ đồ có sẵn)
    mapId: Any = None  # mã sơ đồ khi layout là zones / seats
    prices: Any = None  # {mã nhóm: giá} khi bán theo sơ đồ; tiers bị bỏ qua
    perks: Any = None  # {mã nhóm: quyền lợi} khi bán theo sơ đồ; thiếu nhóm → dùng quyền lợi nhóm trong sơ đồ
    # Wizard 4 bước (migration 0009) — đều tuỳ chọn để body cũ vẫn hợp lệ
    posterUrl: Any = None  # "/api/uploads/<hex>.jpg" từ POST /organizer/upload
    bannerUrl: Any = None
    introImages: Any = None  # ["/api/uploads/…"] ảnh phần Giới thiệu (migration 0021), tối đa 10 tính cả ảnh trong mô tả, tuỳ chọn
    isOnline: Any = False
    terms: Any = ""  # điều khoản, ≤ 4000 ký tự
    saleEnd: Any = ""  # "YYYY-MM-DDTHH:mm" giờ VN — giờ đóng bán
    payout: Any = None  # {bankName, accountNumber, accountHolder, branch} → lưu lên hồ sơ Ban tổ chức
    # Bước 1 chi tiết (migration 0010): địa chỉ theo mã tỉnh / phường + khối Ban tổ chức
    provinceCode: Any = None  # có → máy chủ suy ra city (tên ngắn) và address; không có → dùng city / address như cũ
    wardCode: Any = None
    street: Any = ""
    organizer: Any = None  # {orgName, description, logoUrl} → lưu lên hồ sơ Ban tổ chức


class OrganizerProfileIn(BaseModel):
    """PATCH /organizer/profile — khối Ban tổ chức (tên, thông tin, logo) dùng cho mọi sự kiện"""
    orgName: Any = ""
    description: Any = ""
    logoUrl: Any = None
