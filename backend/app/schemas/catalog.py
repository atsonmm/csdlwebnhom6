"""Dạng JSON trả ra của API danh mục (khoá camelCase giống object JS cũ)"""
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Category(CamelModel):
    id: str
    label: str
    dot: str


class CategoryList(CamelModel):
    categories: list[Category]


class CouponOut(CamelModel):
    code: str
    amount: int
    min_order: int
    used: bool = False  # tài khoản đang đăng nhập đã dùng mã này


class CouponList(CamelModel):
    coupons: list[CouponOut]


class EventCard(CamelModel):
    """Thẻ sự kiện (danh sách, trang chủ, sự kiện liên quan)"""

    slug: str
    title: str
    category: str
    category_label: str
    city: str
    venue: str
    start: str
    start_time: str
    min_price: int
    status: str  # "coming" (chưa tới giờ mở bán) hoặc "on-sale"
    # nhãn trên thẻ: coming | new | on-sale | low | sold-out | closed | ended (services/catalog.sale_state)
    sale_state: str
    sale_opens_at: str | None
    resale_count: int
    poster_url: str | None = None  # ảnh poster 720×958 do BTC upload (migration 0009); None → thẻ dùng ảnh giữ chỗ
    banner_url: str | None = None  # ảnh ngang 1280×720: banner đầu trang và các thẻ ngang


class ShowOut(CamelModel):
    id: str
    start: str
    start_time: str
    end_time: str
    closed: bool  # suất đã bắt đầu → ngừng bán


class TierOut(CamelModel):
    id: str
    name: str
    price: int
    perks: str
    capacity: int
    remaining: int
    max: int
    group: str | None
    group_label: str | None
    color: str | None
    seated: bool = False  # 0014: hạng bán theo ghế (chọn ghế trên sơ đồ) — sự kiện "mixed" có cả hai loại
    min_age: int | None = None  # 0015: độ tuổi tối thiểu của hạng (nhóm giá của sơ đồ)
    policy: str = ""  # 0015: chính sách của hạng


class OrganizerOut(CamelModel):
    id: int | None = None  # user_id của Ban tổ chức → trang /ban-to-chuc/ho-so/{id}; None = BTC nhập tay (dữ liệu mẫu)
    name: str
    bio: str
    logo_url: str | None = None  # logo 275×275 của Ban tổ chức (migration 0010)


class EventDetail(EventCard):
    marker: str
    address: str
    end_time: str
    shows: list[ShowOut]
    layout: str
    map: str | None
    organizer: OrganizerOut
    description: list[str]
    notes: list[str]
    tiers: list[TierOut]  # remaining theo suất còn mở đầu tiên
    max_per_order: int
    sold_out: bool  # mọi suất còn mở đều hết vé (hoặc không còn suất mở)
    related: list[EventCard]
    # Wizard tạo sự kiện (migration 0009) — poster_url, banner_url có sẵn từ EventCard
    intro_images: list[str] = []
    is_online: bool = False
    terms: str | None = None
    can_contact: bool = False  # có email liên hệ → hiện nút Liên hệ; không trả địa chỉ email ra ngoài
    sale_ends_at: str | None = None  # giờ đóng bán (ISO +07:00); None = bán tới khi suất diễn bắt đầu


class TierRemaining(CamelModel):
    id: str
    remaining: int
    held: int | None = None  # số vé tài khoản đang đăng nhập đang giữ ở hạng này của suất (khách vãng lai: không có)


class Availability(CamelModel):
    """Vé còn lại của một suất; unavailableSeats chỉ có với sự kiện bán theo ghế"""

    show: str
    tiers: list[TierRemaining]
    unavailable_seats: list[str] | None = None


class EventList(CamelModel):
    events: list[EventCard]


class HomeCard(EventCard):
    meta: dict  # chỉ phần trang trí của thẻ (độ nghiêng, số hạng, màu…)


class HomeOut(CamelModel):
    sections: dict[str, list[HomeCard]]
