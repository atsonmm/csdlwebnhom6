# Bán lại vé: xác nhận khi đăng bán + mua lại giống hệt luồng mua thường (2026-11-22)

Tiếp nối `2026-11-11-resale-market-design.md` và `2026-11-22-resale-guards.md`. Trạng thái: **đã làm** (2026-11-22; kế hoạch `docs/plans/2026-11-22-resale-hold-confirm.md`). Lệch spec: mục C4 "Xem tin khác" dùng chuyển hướng về `/su-kien/:slug/ban-lai` kèm thông báo (đã có sẵn trong `useCheckout`), không thêm nút riêng; `maxBuy` là trường mới của tin thay vì đọc `/availability`.

## Vì sao
- Người bán bấm "Đăng bán" là đăng ngay → sợ bấm nhầm / bán vội (nhầm giá, nhầm vé, không đọc phí và hệ quả mất QR).
- Giao diện mua lại hiện không giống luồng mua thường mà chủ dự án đã thiết kế (thanh các bước, banner, đồng hồ, khung tập trung).
- Hai người cùng bấm mua một tin: backend đã an toàn (khoá tin + chuyển vé có điều kiện) nhưng người thua chỉ biết ở bước thanh toán → cần giữ chỗ như luồng thường.

## Mục tiêu / không mục tiêu
Mục tiêu: (A) bước xác nhận khi đăng bán; (B) mua lại đi qua cùng các bước, cùng khung, cùng đồng hồ giữ chỗ 15 phút như mua thường; (C) vài bổ sung cho người mua.
Không làm: sửa luồng mua thường; hỏi câu hỏi của BTC ở mua lại; thông báo email cho người bán; đổi luật giá / phí / hạn chót.
Phản mục tiêu: để một vé vừa bị giữ vừa bán được cho người thứ hai, hoặc để hết hạn giữ chỗ làm kho (`tier_stock`) lệch.

## Cách làm đã chọn (hướng 1 — tái dùng đơn giữ chỗ)
Đã cân nhắc: (1) đơn `pending` loại `resale` + vé trong tin chuyển `held` (chọn: dùng lại hết hạn / sweeper / trang / API hold-confirm), (2) bảng giữ chỗ riêng cho chợ (bỏ: viết lại hết hạn + API riêng, giao diện không dùng lại được).

### A. Xác nhận khi đăng bán (chỉ frontend, `SellerResalePage.jsx`)
Bấm "Đăng bán N vé" → hộp xác nhận (chưa gọi API) gồm:
- tóm tắt: sự kiện, suất, hạng, danh sách ghế/vé, giá mỗi vé, **phí 5 %**, **bạn nhận được**, "cho mua lẻ" hay "bán cả tin", hạn chót đăng bán;
- cảnh báo màu nổi nếu giá < 50 % giá gốc ("Giá thấp hơn một nửa giá gốc — kiểm tra lại");
- hai ô tick bắt buộc: "Tôi hiểu mã QR của các vé này sẽ bị ẩn cho tới khi bán hoặc gỡ tin" và "Tôi hiểu khi có người mua, mã QR cũ bị huỷ và không lấy lại được";
- nút "Xác nhận đăng bán" chỉ bấm được khi đủ hai ô; "Quay lại sửa" đóng hộp, giữ nguyên form. Esc / bấm nền = quay lại.
Backend không đổi (không lưu câu trả lời). Chuỗi mới có bản dịch `en.json`.

### B. Mua lại bằng giữ chỗ (migration 0023)
Luồng giống mua thường: chọn vé (hộp thoại hiện có, giữ nguyên) → **giữ chỗ** → `/dat-ve/:orderId/cau-hoi` (chỉ thông tin người nhận) → `/dat-ve/:orderId/thanh-toan` → hoàn tất. Dùng `CheckoutLayout`, thanh các bước, banner sự kiện, đồng hồ đếm lùi theo `expiresAt/serverNow`.

Dữ liệu:
- `resale_listing_tickets.status` thêm `held`; thêm cột `held_order_id` (FK orders, NULL trừ khi `held`). Sửa CHECK `sold` ⇔ có `buyer_order_id` + `new_ticket_code`, thêm `held` ⇔ có `held_order_id`. Index `uq_resale_ticket_listed` phủ cả `listed` và `held` (một vé không nằm ở hai tin).
- Đơn giữ chỗ: `orders` (`kind='resale'`, `status='pending'`, `expires_at = now + hold_minutes`), `order_items` một dòng (hạng, giá tin, qty). **Không** đụng `tier_stock` và `seat_holds` lúc giữ.

API (mới, cùng khuôn hold của luồng thường):
- `POST /api/resale/listings/{id}/hold` `{qty?|seatIds?}` → 201 `{hold}`. Khoá `users` rồi khoá tin (như `buy`); kiểm hạn mức (đã có), không mua tin của mình, suất chưa bắt đầu, sự kiện còn mở. Vé chọn → `held` + `held_order_id`. Mỗi người một đơn giữ cho mỗi suất (đơn cũ nhả trước, như luồng thường).
- Dùng lại `GET/DELETE /api/orders/{id}/hold`, `POST /api/orders/{id}/answers` (chỉ lưu người nhận), `POST /api/orders/{id}/confirm`. `hold_json` thêm `kind` và, với `resale`, lấy ghế từ các vé `held` (không có trong `seat_holds`).
- `confirm_order` rẽ nhánh theo `kind`: `resale` → thực hiện đúng phần chuyển nhượng hiện có của `resale.buy` (UPDATE có điều kiện `transferred_at`, tạo vé mã mới, vé tin `held`→`sold`, đổi chủ `seat_holds`, tin `sold` khi hết vé); tính tiền = giá tin × số vé, không mã giảm giá.
- Hết hạn / huỷ giữ chỗ: `release_orders` rẽ nhánh `resale` → vé `held` quay về `listed` (hoặc `cancelled` nếu tin đã bị gỡ lúc đang giữ); **bỏ qua** `_release_stock` / xoá `seat_holds` cho đơn `resale` (nếu không sẽ trừ nhầm kho của BTC).
- `locked_codes`, `_listed_ticket_exists`, `ticket_resale_info`, soát vé: coi `held` như đang khoá. `cancel_listing`: nhả luôn các đơn giữ chỗ đang giữ vé của tin (SKIP LOCKED) rồi gỡ cả tin; đơn đang thanh toán dở bị `complete_transfer` từ chối 409 vì tin đã `cancelled` (sửa sau góp ý review 2026-11-22). Sự kiện bị huỷ: đơn `pending` `resale` hết hạn như đơn thường.
- `resale.buy` (mua một bước) bị bỏ; `POST /resale/listings/{id}/buy` trả 410 hoặc xoá, test chuyển sang luồng hold + confirm.

### C. Bổ sung cho người mua (đã duyệt)
1. Banner "Vé bán lại từ người dùng, không phải từ BTC" + tóm tắt tin: giá gốc, % giảm, ghế.
2. Ô tick điều khoản ở bước thanh toán: mã QR cũ bị huỷ, không đổi/trả vé.
3. Hộp chọn vé hiện "Bạn còn mua được N vé hạng này" (từ `held` của `/availability` hoặc trường mới trong tin), chặn vượt hạn mức trước khi giữ.
4. Tin bị gỡ / hết hạn giữ chỗ khi đang ở bước 2–3: báo rõ + nút "Xem tin khác" (về `/su-kien/:slug/ban-lai`).
5. Bước 2 chỉ có thông tin người nhận vé, **không** câu hỏi của BTC (`require_answers=false` cho đơn `resale`).

## Việc tự quyết (đánh dấu là quyết định của tôi, sửa được)
- Hạn giữ chỗ dùng chung `hold_minutes` (15).
- Ngưỡng cảnh báo giá thấp 50 % giá gốc.
- Bỏ endpoint mua một bước thay vì giữ song song.
- Ghế vẫn nằm ở `seat_holds` của đơn người bán cho tới lúc thanh toán xong mới đổi chủ.

## Rủi ro cần test
- Hai người giữ cùng tin cùng lúc (race); hai tin cùng người mua vượt hạn mức (đã có); hết hạn ↔ confirm (khuôn `test_hold_concurrency`).
- Người bán gỡ tin khi đang bị giữ; sự kiện huỷ khi đang giữ; kho BTC không đổi sau hết hạn đơn resale.
- Soát vé vé `held` bị chặn.
