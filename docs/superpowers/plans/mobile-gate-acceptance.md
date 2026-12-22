# Nghiệm thu: điện thoại & soát vé tại cổng

Ngày lập: 2026-11-21. Kế hoạch: `2026-11-21-mobile-gate.md`. Báo cáo tự động: `mobile-audit.md` (chạy `npm run audit:mobile` khi `npm run dev` đang chạy).

## Đã kiểm tự động
- `npm test -- --run`, `npm run build`, `npm run i18n:check`.
- `npm run audit:mobile`: 3 độ rộng (390, 360, 320) × các tuyến công khai và các trang xem thử `/__dev/*` → **0** tràn ngang, **0** vùng chạm < 44px, **0** ô nhập chữ < 16px, **0** chữ < 11px.
- Tuyến `/__dev/*` chỉ có khi chạy `npm run dev` (bản build không chứa).

## Cần kiểm thủ công trên máy thật (camera chỉ chạy trên HTTPS hoặc localhost)
Dùng điện thoại, đăng nhập tài khoản **Ban tổ chức**, mở `https://<tên miền>/ban-to-chuc/soat-ve`. Ghi **Đạt / Không đạt / Ghi chú** vào các cột phải.

| # | Việc cần thử | iPhone Safari | Android Chrome |
|---|---|---|---|
| 1 | Mở trang: hỏi quyền camera, cho phép → camera bật, không tự bật bàn phím | | |
| 2 | Từ chối quyền → thấy hướng dẫn cho phép camera và nút "Nhập mã" | | |
| 3 | Quét vé hợp lệ → màu xanh "HỢP LỆ", hạng vé + ghế, tự tắt sau ~2,5 s, rung (Android) + âm | | |
| 4 | Quét lại đúng vé đó → màu vàng "ĐÃ SOÁT LÚC …", nằm lại tới khi chạm "Quét tiếp" | | |
| 5 | Mã sai / vé không tồn tại → màu đỏ "KHÔNG HỢP LỆ" kèm lý do | | |
| 6 | Vé khác ngày → dải trắng "Vé không phải suất hôm nay" | | |
| 7 | Đèn pin bật/tắt được (nếu máy có); Đổi camera nếu có 2 camera | | |
| 8 | Để máy 2 phút không chạm: màn hình **không** tắt (Wake Lock; iOS ≥ 16.4) | | |
| 9 | Bật chế độ máy bay: biểu ngữ đỏ "Mất kết nối", nút Nhập mã bị khoá; tắt máy bay → quét lại được | | |
| 10 | Xoay ngang: nút vẫn bấm được, kết quả vẫn đọc được | | |
| 11 | Cỡ chữ hệ thống lớn nhất: không vỡ bố cục, nút không bị che | | |
| 12 | Tắt/bật âm-rung bằng nút loa: nhớ lựa chọn khi mở lại trang | | |
| 13 | Quét liên tục 10 vé khác nhau trong 1 phút: mỗi vé một kết quả, tiến độ tăng đúng | | |
| 14 | Khách: Vé của tôi → "Hiện mã" → QR to, mã vé chữ lớn, màn hình không tắt; quét được bằng máy soát khi độ sáng thấp | | |
| 15 | Khách: mua vé trên điện thoại (chọn ghế bằng cảm ứng, nhập form, đồng hồ đỏ, thanh toán) | | |

## Thử qua HTTPS khi phát triển
Camera điện thoại không hoạt động trên `http://192.168.x.x`. Hai cách:
1. **Chứng chỉ tự ký:** `npx vite --host --https` (hoặc `mkcert` để tạo chứng chỉ tin cậy), mở `https://<IP máy>:5173` trên điện thoại cùng mạng Wi-Fi, chấp nhận cảnh báo chứng chỉ.
2. **Đường hầm HTTPS** (ngrok, Cloudflare Tunnel) tới cổng 5173.
Bản chạy thật (đã có HTTPS) không cần bước này.

## Chưa làm (ngoài phạm vi bản đầu)
Soát khi mất mạng rồi đồng bộ sau; vai trò "nhân viên soát vé" riêng; giới hạn theo suất diễn; tìm vé theo tên/số điện thoại — đều cần backend.