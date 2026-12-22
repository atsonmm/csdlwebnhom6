# Tối ưu điện thoại & chế độ soát vé tại cổng — thiết kế

Ngày: 2026-11-21. Phạm vi: `ticketnhip/frontend` (giữ nguyên backend ở bản đầu). Phong cách: mẫu C (xem `2026-11-21-redesign-c-design.md`).

## 1. Mục tiêu và lý do
- Khách mua vé chủ yếu dùng điện thoại: xem sự kiện, chọn ghế, thanh toán trong 15 phút, rồi **đưa mã QR cho nhân viên soát**. Mọi bước phải dùng được bằng một tay, trên mạng yếu, màn hình 320–430px.
- Nhân viên soát vé đứng ở cổng, tay cầm điện thoại, đông người xếp hàng: cần **quét liên tục, kết quả nhìn một giây là biết** (xanh / vàng / đỏ), không phải gõ, không bị tắt màn hình, không bấm nhầm.
- Hiện tại màn hình soát vé (`GateView`) nằm trong bảng điều khiển Organizer, bố cục hai cột cho máy tính, camera phải bật thủ công, ô nhập mã tự bật bàn phím, không rung / không âm thanh, không đèn pin, không giữ màn hình sáng.

## 2. Hiện trạng (đã đọc code)
- `pages/Organizer/components/GateView.jsx` + `QrScanner.jsx` (thư viện `qr-scanner`): gửi `POST /api/organizer/checkin {code}` → `{ result: 'checked-in' | 'already' | error, ticket, showToday, progress }`. Có test (`GateView.test.jsx`, 6 test) cho nhập tay, đã soát, lỗi API, khác ngày, lịch sử 10 lượt, camera.
- `qr-scanner` hỗ trợ sẵn: `listCameras`, `preferredCamera`, `hasFlash/toggleFlash`, `maxScansPerSecond`.
- `index.html` chưa có `viewport-fit=cover`, chưa có manifest. Trang chủ ở 390px đã ổn; các trang cần đăng nhập (đặt vé, vé của tôi, Organizer) chưa kiểm ở điện thoại.
- Mã QR của khách trong "Vé của tôi" chỉ 220px trong thẻ, không có chế độ phóng to toàn màn hình.

## 3. Quyết định đã chọn (người dùng sửa được)
1. **Bản đầu không đổi backend.** Dùng nguyên API soát vé hiện có.
2. **Hai lối vào cùng một thành phần:** tuyến toàn màn hình `/ban-to-chuc/soat-ve` (cho nhân viên cổng, mở thẳng) và tab "Soát vé tại cổng" trong dashboard (tự chuyển sang bố cục điện thoại khi màn hình hẹp).
3. **Quét liên tục, camera tự bật**, camera sau là mặc định, có đèn pin và đổi camera. Mã trùng trong 3 giây bị bỏ qua; mã đang chờ máy chủ thì bỏ qua (giữ hành vi cũ).
4. **Kết quả là tấm phủ toàn chiều ngang**, chữ rất lớn: xanh "HỢP LỆ" tự tắt sau ~2,5 giây để quét tiếp; vàng "ĐÃ SOÁT LÚC …" và đỏ "KHÔNG HỢP LỆ" nằm lại tới khi chạm.
5. **Phản hồi bằng rung + âm báo** (bật mặc định, tắt được, nhớ lựa chọn). iOS Safari không hỗ trợ rung: vẫn có âm và màu.
6. **Giữ màn hình sáng** bằng Wake Lock khi đang soát.
7. **Nhập tay** là bảng trượt từ dưới lên (không tự bật bàn phím khi mở trang).
8. **Khách:** nút "Hiện mã" trong từng thẻ vé mở QR toàn màn hình (nền trắng, mã to nhất có thể, giữ màn hình sáng).
9. **PWA tối thiểu:** manifest + biểu tượng, không service worker (chưa có offline).
10. **Kiểm thử điện thoại** bằng công cụ kiểm tra tự động (tràn ngang, vùng chạm < 44px, chữ ô nhập < 16px) cộng danh sách kiểm thủ công trên máy thật; thêm tuyến xem thử chỉ có ở chế độ dev để chụp các trang cần đăng nhập mà không phải đăng nhập.

## 4. Không làm (bản đầu)
- Quét khi mất mạng (hàng đợi đồng bộ sau): cần backend idempotent, ghi ở "Câu hỏi mở".
- Vai trò "nhân viên soát vé" riêng, chọn suất diễn để giới hạn phạm vi quét, tìm vé theo tên/số điện thoại: cần backend.
- Dựng wizard tạo sự kiện / trình dựng sơ đồ cho điện thoại: giữ dành cho máy tính, chỉ hiện thông báo gợi ý khi mở bằng điện thoại.

## 5. Tiêu chí hoàn thành
- Ở 390, 360 và 320px: không cuộn ngang; mọi nút/liên kết ngoài đoạn văn ≥ 44px; ô nhập chữ ≥ 16px; chữ thân bài ≥ 14px.
- Soát vé: từ lúc mở trang đến khi quét được mã đầu tiên không cần chạm thêm lần nào ngoài cho phép camera; kết quả hiện đủ đọc từ cách 1m trên màn hình 6 inch.
- Khách: mở "Hiện mã" ≤ 2 chạm từ trang Vé của tôi.

## 6. Câu hỏi mở (cần người dùng quyết, mặc định ghi trong ngoặc)
1. Nhân viên cổng dùng **tài khoản Organizer** như hiện tại? (mặc định: có; vai trò riêng làm sau)
2. Có cần **soát khi mất mạng** không? (mặc định: không ở bản đầu, chỉ cảnh báo rõ khi mất mạng)
3. Âm báo và rung **bật mặc định**? (mặc định: bật)
4. Chạy thật có **HTTPS** chưa? Camera chỉ hoạt động trên HTTPS hoặc localhost. (bắt buộc; kế hoạch có bước thử qua HTTPS)