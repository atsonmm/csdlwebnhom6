# Giữ vé 15 phút + Bảng câu hỏi khi đặt vé — thiết kế

Ngày: 2026-11-11. Tham chiếu: ảnh Ticketbox `bantochucticketbox/Screenshot 2026-11-11 151616.png` (Bảng câu hỏi) và `151752.png` (Thanh toán).
Quyết định của người dùng: **giữ vé thật** (không chỉ đồng hồ ở giao diện). Claude được làm cả giao diện (giữ logic ở hook/API, component mỏng để dễ thay).

## 1. Luồng
Chọn vé → **Giữ chỗ** (đơn `pending`, 15 phút) → Bảng câu hỏi → Thanh toán → **Xác nhận** (đơn `paid`, sinh vé).
Hết giờ hoặc bấm "Chọn lại vé" → đơn `expired`, trả kho và ghế.

## 2. Vòng đời đơn (migration 0018)
- `orders.status` thêm `pending`, `expired`. Thêm `orders.expires_at timestamptz`.
- CHECK: `status = 'pending'` ⇒ `expires_at IS NOT NULL` (đơn đã `paid`/`expired` vẫn giữ mốc cũ để tra cứu).
- `buyer_name/email/phone/method` cho phép NULL; CHECK bắt buộc có đủ khi `status NOT IN ('pending','expired')`. Dữ liệu cũ đều `paid` nên migration an toàn; có test migration trên DB có dữ liệu (như 0016/0017).
- **Vé (`tickets`) chỉ sinh khi xác nhận** → đơn `pending` không bao giờ có mã check-in, không lộ QR, không vào bán lại.
- Giờ lấy từ **đồng hồ DB** (`now()`), không tin giờ trình duyệt.

## 3. API
| Phương thức | Đường dẫn | Việc |
|---|---|---|
| POST | `/api/orders/hold` | Giữ chỗ: kiểm tra như `create_order` nhưng **không** cần buyer/method; trừ kho, ghế vào `seat_holds`, ghi `order_items`, `expires_at = now() + 15 phút`. Trả `{id, expiresAt, serverNow}` |
| GET | `/api/orders/{id}/hold` | Đọc lại đơn đang giữ (để reload tiếp tục) |
| POST | `/api/orders/{id}/answers` | Lưu câu trả lời (sống sót khi reload) |
| POST | `/api/orders/{id}/confirm` | Thanh toán: kiểm tra câu bắt buộc, áp coupon, đặt method, sinh vé |
| DELETE | `/api/orders/{id}/hold` | "Chọn lại vé": nhả giữ chỗ |

Xác nhận là một UPDATE có điều kiện: `... WHERE id=:id AND status='pending' AND expires_at > now() RETURNING` — không trả về dòng nào thì `409 HOLD_EXPIRED`.
Nhả giữ chỗ cũng là UPDATE có điều kiện `status='pending' AND expires_at <= now() RETURNING id`, **chỉ hoàn kho / xoá seat_holds cho id vừa trả về** → không bao giờ nhả hai lần. Hoàn kho theo thứ tự `tier_id` (tránh deadlock).
`POST /api/orders` cũ giữ nguyên (đơn một bước) để test và client cũ không vỡ; thực chất gọi `hold` + `confirm` trong một transaction.

## 4. Dọn đơn hết hạn
Không dựa vào đồng hồ giao diện, không dùng pg_cron. Hai lớp:
1. **Lười**: đầu `hold`, `availability`, `confirm` của suất liên quan, nhả các đơn hết hạn của suất đó (`FOR UPDATE SKIP LOCKED`).
2. **Nền**: vòng lặp asyncio trong lifespan FastAPI, ~60 giây một lần, nhả mọi đơn hết hạn còn lại.

## 5. Hạn mức và khoá
- `held_by_tier` hiện chỉ đếm `paid` → phải đếm cả `pending` còn hạn, nếu không mở nhiều tab sẽ lách được hạn mức tài khoản.
- Mỗi người **một đơn đang giữ cho mỗi suất**: giữ mới thì nhả đơn cũ.
- Thứ tự khoá cố định: `users` → `orders` → ghế → `tier_stock` (chỉ các hạng cần dùng, sắp theo `tier_id`, một câu `SELECT … FOR UPDATE` ngay trước khi cộng / trừ kho).
- Coupon: chọn ở bước Thanh toán, **áp khi xác nhận** (hệ thống chưa có giới hạn lượt dùng nên chưa cần "tiêu coupon" lúc giữ).

## 6. Quét tác động của trạng thái mới (đã grep)
Đã lọc rõ `status = 'paid'` nên **an toàn**: toàn bộ doanh thu, báo cáo, rút tiền, top khách, 8 file SQL, 2 view (`v_event_sales`, `v_daily_revenue`), check-in, bán lại (`resale.py:93,206`), `held_by_tier` (sẽ sửa theo mục 5).
Cần sửa:
- `org_orders.py:107` và `order_ledger.sql` (bộ lọc `all`): **loại `pending`/`expired`** khỏi sổ đơn.
- `GET /api/orders` của khách (MyTickets): chỉ trả đơn đã `paid/refunded/cancelled`; đơn `pending` hiện riêng ở bước đặt vé.
- `org_events.cancel_event` (`:50`) và huỷ của admin: đơn `pending` của sự kiện bị huỷ phải chuyển `expired` + nhả kho, **không hoàn tiền**.
- `status.js` ở frontend và các nhãn trạng thái.
- Chỗ nào đọc số bán từ `tier_stock` sẽ gồm cả vé đang giữ → ghi rõ "đã bán + đang giữ".
- Xác nhận `cancelled` của đơn đang có nghĩa gì trước khi dùng lại, **không dùng lại**; dùng `expired` cho hết hạn / chọn lại.

## 7. Bảng câu hỏi (BTC tự dựng)
- `event_questions(event_id, id, kind, label, help, required, sort_order)`; `kind ∈ consent | text | choice` (email, số điện thoại là câu cố định).
- `order_answers(order_id, question_id, value, label_snapshot)` — chụp lại nhãn câu hỏi lúc trả lời.
- Không cho xoá câu hỏi đã có câu trả lời (cùng quy tắc với hạng vé).
- Câu **Email** và **Số điện thoại** luôn có, ánh xạ vào `buyer_email/buyer_phone` (không lưu hai nơi); tên người mua lấy từ tài khoản và cho sửa.
- Mặc định mỗi sự kiện có sẵn câu đồng ý Điều khoản; BTC thêm / sửa / sắp xếp thêm.
- Máy chủ kiểm tra câu bắt buộc khi xác nhận. Câu trả lời hiện trong sổ đơn của BTC.

## 8. Giao diện
- Trang theo id đơn để reload không mất chỗ: `/dat-ve/:orderId/cau-hoi`, `/dat-ve/:orderId/thanh-toan`.
- Đồng hồ `MM:SS` tính từ `expiresAt − serverNow` do server trả, đếm lùi bằng hook `useHoldCountdown`; hết giờ hiện thông báo và quay về chọn vé.
- Bước Thanh toán theo ảnh: thông tin nhận vé, mã khuyến mãi, phương thức (`qr|wallet|card` hiện có), tóm tắt đơn, ô đồng ý điều kiện, nút Thanh toán.
- **Hộp thoại rời trang** (ảnh `Screenshot 2026-11-11 152650.png`): người dùng đã vào trang đếm giờ (Bảng câu hỏi hoặc Thanh toán) mà muốn quay về chọn vé hoặc đi chỗ khác thì hiện hộp "Hủy đơn hàng?" — "Bạn có chắc chắn muốn tiếp tục?", hai ý: mất vị trí đã chọn; đơn đang thanh toán hoặc đã thanh toán thành công cũng có thể bị huỷ — nút **Hủy đơn** (viền đỏ) và **Ở lại** (xanh). Nền mờ, đồng hồ vẫn chạy phía sau.
  - Kích hoạt khi: bấm "Chọn lại vé", bấm logo / menu / liên kết nội bộ, nút Quay lại của trình duyệt.
  - **Hủy đơn** → `DELETE /api/orders/{id}/hold` (nhả kho + ghế ngay), rồi đi tới đích người dùng muốn (chọn vé hoặc trang khác). **Ở lại** → đóng hộp, giữ nguyên đơn và đồng hồ.
  - Đóng tab / tải lại trang: trình duyệt chỉ cho hộp xác nhận mặc định (`beforeunload`), không tuỳ biến được. Nếu vẫn rời đi, đơn không bị nhả ngay mà **tự hết hạn sau 15 phút** (mục 4). Tải lại trang thì đơn còn nguyên nhờ route theo id đơn.
  - Sau khi **xác nhận thanh toán thành công** thì tắt chặn rời trang.
  - Làm bằng một hook `useLeaveGuard(orderId)` + component `LeaveOrderDialog` mỏng, dễ thay giao diện. App đang dùng `BrowserRouter`, nên `useBlocker` của react-router (chỉ có ở data router) **không dùng được**. Hai cách: (a) chuyển sang `createBrowserRouter`/`RouterProvider` (đổi cấu trúc App, rủi ro lan rộng); (b) **khuyên dùng** — hook tự chặn: bắt click vào thẻ `<a>` nội bộ ở pha capture, và bắt `popstate` cho nút Quay lại (đẩy lại một mục lịch sử rồi hiện hộp). Chọn (b) khi lập kế hoạch, kèm test render.
- BTC: mục "Bảng câu hỏi" trong wizard tạo / sửa sự kiện (thêm, sửa, sắp xếp, bắt buộc).

## 9. Kiểm thử (có đồng thời thật, 2 kết nối)
- Xác nhận ↔ hết hạn cùng lúc: đúng một bên thắng, kho hoàn đúng một lần.
- Vé cuối cùng: đơn hết hạn rồi người khác lấy được.
- Hai tab cùng người: hạn mức vẫn đúng khi có `pending`.
- Migration 0018 trên DB có dữ liệu; sổ đơn / doanh thu không đổi.

## 10. Ngoài phạm vi
Cổng thanh toán thật (vẫn mô phỏng), gửi email, dịch giao diện (EN), câu hỏi theo từng vé / từng người tham dự (Ticketbox có, bản này chỉ hỏi một lần cho cả đơn).

## 11. Lưu ý vận hành
Nâng DB dev lên 0018 **phải hỏi người dùng trước** (backup `.data/backups/truoc-0018-…`), rồi xuất lại `database/schema.sql`. Docker chưa rebuild kể từ "một hạng vé mỗi đơn". Không tự khởi động lại server.

## 12. Ghi chú triển khai (2026-11-11) — những chỗ lệch so với bản thiết kế ban đầu

- **Migration chia hai:** 0018 (vòng đời đơn: `pending`/`expired`, `expires_at`, `buyer_*` + `method` cho phép NULL, `ck_orders_buyer_known`) và 0019 (`event_questions`, `order_answers`).
- **Câu hỏi `choice` có cột `options` (jsonb)** — bản thiết kế liệt kê bảng nhưng thiếu cột này.
- **Mã lỗi:** đọc đơn không còn giữ → **410**; xác nhận / lưu câu trả lời khi hết hạn → **409**; xác nhận thiếu câu bắt buộc → 400 `Vui lòng trả lời: <câu>`.
- **`held_by_tier` KHÔNG đếm đơn `pending`** (bản thiết kế nói có): mỗi người một đơn giữ cho mỗi suất và đơn mới nhả đơn cũ trước khi đếm, nên đơn giữ chỗ không thể tự cộng dồn; đếm nó còn làm giao diện báo thiếu hạn mức. Có test đặc tả (`test_hold_replacing_itself_never_hits_quota`).
- **Nhả lười** đặt ở `hold_order` và `availability`, không ở `confirm_order` (UPDATE có điều kiện của confirm đã chặn đơn quá hạn).
- **`POST /orders` một bước** = giữ chỗ + xác nhận trong một transaction, **không** thu câu trả lời; chỉ `POST /orders/{id}/confirm` bắt buộc câu hỏi `required`. Lỗi ưu tiên khi vừa sai mã giảm giá vừa hết vé: nay báo 409 (kho) trước 400 (mã).
- **Câu `terms`** sửa được chữ và sắp xếp lại nhưng không xoá được (nếu xoá, lần đọc sau sẽ tự tạo lại).
- **Vòng dọn nền** ngủ trước rồi mới dọn lượt đầu; `HOLD_SWEEPER_SECONDS=0` tắt; TestClient không vào `lifespan` nên bộ test không đụng CSDL phát triển.
- **Danh sách "đơn gần đây" của tổng quan Admin** cũng loại `pending`/`expired` (phát hiện khi quét, ngoài bản thiết kế).
- **Số "đã bán" trên bảng điều khiển** (`tier_stock.sold`) tính cả vé đang giữ tối đa 15 phút.
- **Giao diện:** `PaymentStep.jsx` giữ nguyên cho mua lại vé (thêm prop `showBuyer`); trang mới `QuestionPage`/`PaymentPage` dựng trên `useCheckout` + `CheckoutFrame`. Tải lại trang thanh toán SAU khi đã trả (GET → 410) được nhận ra qua `/orders` và đưa về "Vé của tôi".
- **Sau rà soát cuối:** (a) `confirm` lặp lại trên đơn đã `paid` trả `200` cùng đơn (idempotent); (b) `_hold` nhả đơn quá hạn + đơn giữ cũ của chính người đó và trả ghế TRƯỚC khi kiểm ghế → chọn lại ghế mình đang giữ được; (c) khoá kho theo thứ tự cố định như §5 (bản trước nhả / trừ kho theo ba đợt riêng nên có nguy cơ deadlock — mới là suy luận, chưa tái hiện); (d) nhả đơn xoá luôn `order_answers`; (e) `cancel_event` / `update_event` coi đơn `pending`/`expired` là "chưa có người mua": sự kiện chỉ có chúng xoá hẳn được và **đơn đang giữ của khách đang thanh toán cũng bị xoá theo** (khách đó nhận 404 ở bước xác nhận thay vì 410 như khi huỷ mềm).
- **Thay đổi luồng theo yêu cầu (2026-11-11, sau rà soát):** 4 bước Chọn vé → Bảng câu hỏi → Thanh toán → Hoàn tất; đồng hồ chạy từ Bảng câu hỏi; từ Thanh toán quay lại Bảng câu hỏi được (nút + nút Quay lại của trình duyệt, không hỏi hủy đơn); **bỏ nút "Chọn lại vé"** — không quay lại chọn vé, rời hẳn khỏi luồng = hộp thoại "Hủy đơn hàng?" (hủy đơn). Câu hỏi do BTC dựng ở bước Cài đặt khi tạo / sửa sự kiện (đã có từ trước).
