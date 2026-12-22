"""Giới hạn đặt vé — khai báo một nơi duy nhất; frontend đọc maxPerOrder từ API chi tiết sự kiện"""
MAX_PER_ORDER = 10  # tổng số vé tối đa mỗi đơn
TIER_MAX_PER_ORDER = 10  # số vé tối đa mỗi hạng trong một đơn (hạng của Ban tổ chức)

# Chợ vé bán lại (spec 2026-11-22-resale-guards)
RESALE_FEE_PCT = 5  # phí người bán trả, % giá tin (chụp vào resale_listings.fee_pct lúc đăng)
RESALE_CUTOFF_HOURS = 2  # chỉ đăng bán được khi suất còn ít nhất chừng này giờ nữa mới bắt đầu
