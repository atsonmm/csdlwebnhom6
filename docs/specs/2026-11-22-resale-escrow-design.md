# Tiền bán lại vé kiểu escrow — thiết kế (2026-11-22)

Nguồn: mô tả cơ chế trung gian đảm bảo của Ticketbox do người dùng cung cấp. Thanh toán trong dự án là mô phỏng, nhưng **sổ tiền ghi đúng như thật**.

## 1. Dòng tiền
1. Người mua lại xác nhận thanh toán (`confirm_order`, đơn `kind='resale'`) → vé chuyển nhượng xong (`complete_transfer`) và, **cùng transaction**, `resale_payouts.record_earning` ghi MỘT dòng `resale_earnings` cho đơn đó: `gross = giá tin × số vé`, `fee = (giá × fee_pct // 100) × số vé` (fee_pct chụp trên tin lúc đăng bán), `net = gross − fee` (CHECK `ck_resale_earnings_net`).
2. Sàn **giữ** tiền (`held`) cho tới khi sự kiện diễn xong: ngày VN của suất cuối < hôm nay (cùng luật với rút tiền BTC, Q8). Sau đó thành `settled` (rút được).
3. **Void**: đơn mua lại không còn `paid` (hoàn tiền) hoặc sự kiện không còn `approved` (huỷ) → dòng sổ không được tính cho người bán; người mua cuối được hoàn qua đường hoàn tiền có sẵn (`refund_amount`, migration 0017).
4. Người bán gửi yêu cầu rút `resale_withdrawals` (ngân hàng nhập trên từng yêu cầu, tối thiểu 50.000 ₫); Admin đánh dấu `paid` hoặc `rejected` (bắt buộc ghi chú 3–300 ký tự).

`available = settled − pending − paid` (không âm).

## 2. Dữ liệu (migration 0024)
- `resale_earnings`: `order_id` UNIQUE (một đơn mua lại = một dòng, chống ghi sổ hai lần), FK `listing_id`/`order_id`/`seller_id`/`event_id` ON DELETE CASCADE, CHECK `qty>0 AND gross>0 AND fee>=0`, `net = gross − fee`; index `(seller_id, created_at)`, `(event_id)`.
- `resale_withdrawals`: giống `withdrawals` của BTC nhưng khoá theo `users`; CHECK `status IN (pending,paid,rejected)`, `(status='pending') = (processed_at IS NULL)`, từ chối phải có `note`.
- Backfill trên DB có dữ liệu: các dòng `resale_listing_tickets.status='sold'` gom theo (tin, đơn mua) → `resale_earnings` bằng `fee_pct` đã chụp trên tin. Kiểm tra: tổng `qty` của sổ = số dòng `sold`. Downgrade: bỏ hai bảng (đơn / vé giữ nguyên).

## 3. Truy vấn & khoá
- **Q9** `sql/queries/resale_balance.sql`: CTE `counted` (JOIN orders + events, lọc `paid`/`approved`, cờ `ended`) → `earned` (`SUM(net) FILTER (WHERE ended)` / `NOT ended`) → `taken` (`SUM(amount) FILTER` theo trạng thái yêu cầu) → `FULL JOIN`. Một truy vấn cho mọi người bán (`balances(db, ids|None)`).
- Rút tiền: `SELECT … FROM users WHERE id=:u FOR UPDATE` TRƯỚC khi đọc số dư → hai yêu cầu của cùng người xếp hàng, bên sau thấy `pending` của bên trước → không rút quá (test 2 kết nối thật, móc `_after_lock`).
- Admin duyệt: một `UPDATE … WHERE status='pending' RETURNING` (không đọc‑rồi‑ghi) → hai admin cùng bấm: một thắng, một 409.

## 4. API
`GET /api/resale/earnings`, `POST /api/resale/withdrawals`, `GET /api/admin/resale-withdrawals`, `POST /api/admin/resale-withdrawals/{id}/decide` — chi tiết trong `docs/FRONTEND_FEATURES_GUIDE.md` §2.12.

## 5. Giao diện
`components/resale/ResaleEarnings.jsx` ở `/ban-lai-ve` (4 thẻ số dư, sổ tiền, lịch sử rút, hộp rút dùng lại `WithdrawDialog` với `endpoint`); tab "Bán lại vé" trong Admin → Tài chính. Thẻ đầu trang người bán đổi nhãn thành "Tổng bán lại (kể cả phần đang giữ)" vì `earnedTotal` cộng cả phần chưa giải ngân.

## 6. Ngoài phạm vi
Cổng thanh toán thật; phí sàn thu thêm trên người mua (hiện phí trừ vào phần người bán); tự động chuyển khoản.
