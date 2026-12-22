# Một loại vé mỗi đơn + giới hạn vé theo tài khoản (chống phe vé)

Ngày: 2026-11-11 · Trạng thái: đã duyệt, đã làm (plan docs/plans/2026-11-11-one-tier-per-order.md)

## Vì sao
Lấy Ticketbox làm chuẩn cho các luật cần có. Luật cứng cho MỌI sự kiện để chặn phe vé gom vé:
"chỉ chọn vé trong 1 khu vực mỗi giao dịch" + BTC giới hạn số vé. Riêng luật một-loại-vé thì phe vé lách bằng
nhiều đơn → phải giới hạn theo TÀI KHOẢN mới có tác dụng.

## Mục tiêu
1. Một đơn mua chỉ chứa **một hạng vé** (một `tier_id`). Sơ đồ "mixed": một đơn là khu đứng HOẶC ghế, không cả hai.
2. Mỗi tài khoản, mỗi **suất diễn**, mỗi **hạng vé**: tổng vé đang giữ ≤ `ticket_tiers.max_per_order`
   (tính trên mọi đơn, không chỉ đơn hiện tại).
3. Đúng cả khi một người mở 2 tab đặt cùng lúc (tranh chấp thật, 2 kết nối).

Không làm: giới hạn theo CMND/SĐT, xác minh danh tính, hàng chờ. Không đổi chợ bán lại.
Không được: luật chỉ chặn ở giao diện (gọi API thẳng vẫn lách được) → mọi luật nằm ở backend, UI chỉ hỗ trợ.

## Các cách đã cân nhắc
- **A. Chỉ một hạng mỗi đơn** — nhỏ, nhưng đặt nhiều đơn là lách được. Không chọn.
- **B. A + giới hạn theo tài khoản / suất / hạng, khoá dòng `users` khi đặt** — **đã chọn**: chặn được phe vé
  thật sự, và là bài transaction + concurrency đúng trọng tâm môn CSDL.
- Ràng buộc DB (unique `order_items.order_id`) — bỏ: dữ liệu cũ đã có đơn nhiều hạng.

## Thiết kế
**Đếm "đang giữ"** = số `tickets` của đơn `status='paid'`, `kind='primary'`, cùng user + event + show + tier,
`transferred_at IS NULL` (vé đã bán lại cho người khác thì không còn giữ). Vé mua lại từ chợ bán lại KHÔNG tính
(giá bán lại ≤ giá gốc nên phe vé không có lời). Đơn hoàn/huỷ không tính.

**Backend `booking.create_order`:**
- Gom các dòng (items + seats) → nếu có > 1 hạng → 400 "Bạn chỉ có thể chọn vé trong 1 khu vực mỗi đơn".
- Sau khi kiểm tra xong đầu vào, trước khi giữ ghế / trừ kho: `SELECT … FROM users WHERE id = :me FOR UPDATE`
  → hai đơn của cùng một người xếp hàng; người khác không bị ảnh hưởng. Rồi đếm "đang giữ";
  nếu đang giữ + số mua > max → 409 "Bạn đã có N vé {hạng} cho suất này — tối đa M vé mỗi tài khoản".
- Hạng bán theo ghế cũng áp `max_per_order` (hiện chỉ có trần chung 10).
- Móc `_after_lock()` để test tranh chấp. Thứ tự khoá: users → ghế/kho (resale không khoá users → không deadlock).

**API phụ:** `GET /api/events/{slug}/availability` (hoặc endpoint tồn kho hiện có) thêm `held` theo hạng khi có
đăng nhập, để UI giảm số tối đa chọn được. Không đăng nhập → không có trường này.

**Trần:** giữ trần chung 10 vé/đơn; ô "Tối đa mỗi đơn" trong trình tạo sơ đồ đổi 1–20 → **1–10** (backend kiểm tra
cùng khoảng; hạng cũ > 10 được kẹp về 10 khi đọc).

**Giao diện (màn chọn vé toàn màn hình + ZoneDialog + danh sách loại vé):** chỉ một hạng được chọn; chọn hạng khác
→ thay lựa chọn cũ (có toast báo); dòng cố định "Lưu ý: Bạn chỉ có thể chọn vé trong 1 khu vực"; bộ đếm tối đa =
max − đang giữ; đủ rồi thì báo "Bạn đã mua đủ vé hạng này".

**Test:** một đơn 2 hạng → 400 (list, seats, mixed); đơn thứ hai vượt hạn mức → 409; vé đã bán lại được mua thêm;
đơn hoàn không tính; ghế áp max; **2 kết nối cùng user đặt cùng lúc → chỉ một đơn qua khi tổng vượt max**;
vitest cho thay lựa chọn + bộ đếm. Tài liệu: `docs/FRONTEND_FEATURES_GUIDE.md`.

## Để người làm tự quyết
Câu chữ thông báo, vị trí dòng "Lưu ý" trong UI, tên trường `held`.
Không cần migration (không đổi lược đồ).
