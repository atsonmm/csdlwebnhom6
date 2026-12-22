# Chợ vé bán lại — ba chốt chặn (2026-11-22)

Bổ sung cho `2026-11-11-resale-market-design.md`. Mục tiêu: mua rồi bán lại quá dễ → thêm ma sát, không đổi luật giá (≤ giá gốc).

## 1. Hạn mức vé theo tài khoản gồm cả vé mua ở chợ bán lại
- Trước: `held_by_tier` chỉ đếm đơn `primary`; vé mua ở chợ không tính → mua hết hạn mức ở chợ rồi mua thêm đủ hạn mức từ BTC.
- Nay: một con số duy nhất = vé của đơn `paid` (primary + resale) chưa chuyển nhượng, theo tài khoản / suất / hạng.
  Dùng chung cho `booking.hold_order` và `resale.buy`. **Đảo lại hành vi đã ghi ở docstring cũ** ("vé mua lại không tính").
- `resale.buy`: nếu `đang giữ + số vé mua > tier_cap(hạng)` → 409 "Bạn đã có N vé … tối đa M vé mỗi tài khoản".
- Khoá: khoá dòng `users` của người mua TRƯỚC khi khoá tin (cùng thứ tự với booking: users → …) để hai lần mua song song của một người không cùng lọt.
- Vé người bán đã bán đi (`transferred_at`) không còn tính → bán xong được mua lại hạn mức.

## 2. Phí nền tảng 5 % trả bởi người bán
- `RESALE_FEE_PCT = 5` (`config/rules.py`). Người mua trả đúng giá tin (vẫn ≤ giá gốc) → đơn / hoàn tiền không đổi.
- Chụp tỉ lệ vào `resale_listings.fee_pct` lúc đăng (migration 0022; tin cũ = 0) → đổi hằng số không viết lại lịch sử.
- Phí mỗi vé = `price * fee_pct // 100`; người bán nhận `price - phí`. `earned` / `earnedTotal` là số thực nhận (sau phí).
- API: tin có `feePct`, `netPrice`; `/resale/mine` có `feePct`, `cutoffHours`. Hộp bán hiện "Bạn nhận được X / vé".

## 3. Hạn chót đăng bán
- `RESALE_CUTOFF_HOURS = 2`: chỉ đăng được khi suất bắt đầu còn ≥ 2 giờ; sau đó 400.
- Chỉ áp ở `create_listing`. Tin ĐÃ đăng vẫn bán được đến lúc suất bắt đầu (không sửa 7 truy vấn `Show.starts_at > now()`); ngoài phạm vi.
- Vé không đủ điều kiện (suất còn < 2 giờ) không hiện trong danh sách "vé có thể bán lại".

## Hoàn tiền (đã kiểm, không đổi)
Chỉ có MỘT đường hoàn: BTC huỷ sự kiện → `org_events._refund_paid_orders`, hoàn theo tỉ lệ vé chưa chuyển (0017, test
`test_resale_integrity`). Không có hoàn tiền do người dùng tự bấm. Doanh thu / rút tiền / báo cáo của BTC đều lọc `kind = 'primary'`.
