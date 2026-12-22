# Bán lại vé: xác nhận khi đăng + mua lại bằng giữ chỗ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (người dùng chọn làm native) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Người bán xác nhận trước khi đăng; mua lại đi qua đúng luồng giữ chỗ 15 phút như mua vé thường.
**Architecture:** Mua lại = đơn `pending` `kind='resale'` + vé của tin chuyển `held`; tái dùng `release_orders`/sweeper/`confirm_order`/trang `/dat-ve/:orderId/*`, rẽ nhánh theo `order.kind`. Xác nhận bên bán chỉ ở frontend.
**Tech Stack:** FastAPI + SQLAlchemy + Alembic + PostgreSQL 18; React + Vite + Vitest; pytest.
**Spec:** `docs/specs/2026-11-22-resale-hold-confirm-design.md` (nền: `2026-11-22-resale-guards.md`).

## Global Constraints
- Hạn giữ chỗ = `settings.hold_minutes` (15). Đơn resale KHÔNG đụng `tier_stock`, KHÔNG tạo `seat_holds`; ghế đổi chủ `seat_holds.order_id` lúc confirm.
- Thứ tự khoá: `users` → tin (`resale_listings`) → vé; không khoá `tier_stock` cho resale.
- Chuỗi giao diện mới: tiếng Việt làm khoá + `en.json` (`tr`/`tx`). Không câu hỏi của BTC ở đơn resale (`require_answers=False`).
- Test backend: `.venv/Scripts/python -m pytest`, PATH có `C:\Program Files\PostgreSQL\18\bin`, `PSYCOPG_IMPL=python`. Dữ liệu mẫu `seed/catalog.json` đã quá hạn: dịch ngày tạm bằng `sed -i "s/2026-11-/2027-01-/g; s/2026-12-/2027-03-/g; s/202611/202701/g; s/202612/202703/g"` lên `seed/catalog.json` và `tests/fixtures/legacy_events.json`, chạy test, rồi khôi phục từ bản sao; `test_past_show_400` fail do dịch ngày — bỏ qua.
- Đường dẫn "Tài liệu" kiểu NFD: dùng `cd /c/Users/khact/OneDrive/*/WeB/ticketnhip`, sửa file bằng Bash/python với đường dẫn tương đối, KHÔNG dùng Write/Edit với đường dẫn gõ tay (tạo thư mục trùng).
- Commit (khi người dùng yêu cầu): nhánh riêng, chỉ commit + push, không merge vào main.

## Review Focus
1. Hai người giữ cùng tin cùng lúc → đúng một người được, người kia 409 ngay lúc giữ (Task 2).
2. Hết hạn giữ chỗ đơn resale → vé `held` về `listed`, kho BTC (`tier_stock.sold`) không đổi (Task 3).
3. Người bán gỡ tin khi vé đang `held` → hết hạn thì vé `cancelled`, không sống lại (Task 3).
4. Soát vé / đăng bán lại một vé đang `held` bị chặn (Task 2).
5. Confirm đơn resale đã hết hạn hoặc tin vừa bị gỡ → 409, đơn giữ nguyên để người dùng thấy "Xem tin khác" (Task 4, 5).

---
### Task 1: Migration 0023 + model — trạng thái `held`
**Files:** Create `backend/alembic/versions/0023_resale_hold.py`; Modify `backend/app/models/resale.py`; Test `backend/tests/test_schema_resale.py`.
**Interfaces — Produces:** `ResaleListingTicket.status ∈ {listed,held,sold,cancelled}`; cột `held_order_id: str|None` (FK `orders.id` ON DELETE SET NULL); CHECK `ck_resale_listing_tickets_held`: `(status='held') = (held_order_id IS NOT NULL)`; `uq_resale_ticket_listed` phủ `status IN ('listed','held')`.
- [ ] Viết test schema: chèn vé `held` thiếu `held_order_id` → IntegrityError; một vé nằm ở hai tin `listed`/`held` → IntegrityError. Chạy: FAIL.
- [ ] Viết migration (đổi CHECK status, thêm cột + CHECK, tạo lại index unique với `postgresql_where="status IN ('listed','held')"`, downgrade đảo lại) và thêm `held_order_id` vào model.
- [ ] Chạy `pytest tests/test_schema_resale.py tests/test_migrations.py`: PASS (lên/xuống được).

### Task 2: `resale.hold` + khoá `held` + endpoint
**Files:** Modify `backend/app/services/resale.py`, `backend/app/controllers/resale_controller.py`, `backend/app/routers/resale.py`; Test `backend/tests/test_api_resale_hold.py`, `backend/tests/test_resale_concurrency.py`.
**Interfaces — Produces:** `resale.hold(db: Session, user: User, listing_id: Any, qty: Any, seat_ids: Any) -> Order` (đơn `pending`, `kind='resale'`, `expires_at = now() + hold_minutes`, một `OrderItem`, vé chọn → `held` + `held_order_id`; cùng luật chọn vé/lỗi như `buy` cũ + hạn mức `held_by_tier`; nhả đơn `pending` cũ của người này ở cùng suất trước); `POST /api/resale/listings/{id}/hold` body `{qty?|seatIds?}` → 201 `{hold: booking.hold_json(order)}`.
- [ ] Test: giữ một tin → 201, vé `held`, `qty` còn lại của tin giảm, `GET /orders/{id}/hold` trả đơn; mua tin của mình 400; vượt hạn mức 409; hai người giữ cùng tin cùng lúc (race, `module=resale`) → một bên 409; đăng bán lại vé `held` → 409; soát vé vé `held` bị chặn. Chạy: FAIL.
- [ ] Triển khai `hold`; `locked_codes`, `_listed_ticket_exists`, `ticket_resale_info` coi `held` là khoá (khi đơn còn hạn); `listing_json.qty` chỉ đếm `listed`; `cancel_listing` chỉ gỡ vé `listed`; xác nhận `checkin` dùng `locked_codes`.
- [ ] Thêm route + controller (commit/rollback như `buy` cũ). Chạy test trên: PASS.

### Task 3: Nhả giữ chỗ cho đơn resale
**Files:** Modify `backend/app/services/booking.py` (`release_orders`, `_release_stock`, `_release_seats_and_answers`, `cancel_hold`); Test `backend/tests/test_api_resale_hold.py`.
**Interfaces — Consumes:** Task 2. **Produces:** `release_orders` rẽ nhánh theo `Order.kind`: đơn `resale` → vé `held` của đơn đó về `listed` (về `cancelled` nếu tin đã `cancelled`), xoá `held_order_id`; KHÔNG chạy `_release_stock` / xoá `seat_holds` cho đơn `resale`.
- [ ] Test: hết hạn (`expire_now`) + `release_expired` → vé `listed`, `tier_stock.sold` không đổi, `seat_holds` của người bán còn nguyên; `DELETE /orders/{id}/hold` tương tự; gỡ tin khi `held` rồi hết hạn → `cancelled`; sự kiện huỷ khi đang giữ → đơn `expired`, vé không sống lại. Chạy: FAIL.
- [ ] Triển khai rẽ nhánh; chạy: PASS.

### Task 4: Confirm đơn resale + `hold_json` + bỏ mua một bước
**Files:** Modify `backend/app/services/booking.py` (`confirm_order`, `save_answers`, `hold_json`), `backend/app/services/resale.py`, `backend/app/routers/resale.py`, `backend/tests/resale_helpers.py`; Test `backend/tests/test_api_resale_buy.py`, `test_resale_integrity.py`, `test_order_limits*.py`.
**Interfaces — Produces:** `resale.complete_transfer(db: Session, order: Order) -> None` (chuyển nhượng có điều kiện: `transferred_at`, vé mới mã mới giữ `seat_id`/`price`, vé tin `held`→`sold` + `buyer_order_id`/`new_ticket_code`, đổi chủ `seat_holds`, tin `sold` khi hết vé `listed`+`held`); `confirm_order` gọi nó khi `order.kind == 'resale'` (thay cho sinh vé từ `order_items`; thiếu vé → 409, rollback); `hold_json` thêm `kind`, ghế đơn resale lấy từ vé `held`; `save_answers` cho đơn resale chỉ lưu người nhận; `resale.buy(db, user, listing_id, qty, seat_ids, method, buyer) -> Order` giữ lại = `hold` + `confirm_order` (cho test); `POST /resale/listings/{id}/buy` → 410 `{"error": "Dùng luồng giữ chỗ: POST /resale/listings/{id}/hold"}`.
- [ ] Chuyển test mua lại hiện có sang `hold` → `confirm` qua HTTP (giữ các khẳng định: `kind='resale'`, vé mã mới, vé cũ `transferred_at`, kho không đổi, phí/`earned`); thêm: confirm khi hết hạn → 409 và đơn còn `pending`; tin bị gỡ giữa chừng → 409; hoàn tiền huỷ sự kiện vẫn đúng. Chạy: FAIL.
- [ ] Triển khai; chạy `-k "resale or order_limits or hold"` với dữ liệu dịch ngày: PASS.

### Task 5: Frontend mua lại bằng luồng hold
**Files:** Modify `frontend/src/pages/Resale/EventResalePage.jsx`, `components/resale/ResaleBuyDialog.jsx`, `hooks/useResale.js`, `services/checkout.js`, `hooks/useCheckout.js`, `pages/Booking/QuestionPage.jsx`, `pages/Booking/PaymentPage.jsx`, `i18n/en.json` (và test `*.test.jsx` tương ứng).
**Interfaces — Consumes:** `POST /resale/listings/{id}/hold`, `hold.kind`. **Produces:** `holdResale(listingId: string, choice: {qty?}|{seatIds?}|{}) -> hold` trong `services/checkout.js`; `useEventResale` bỏ `buy`; `useCheckout.pickPath` = `/su-kien/:slug/ban-lai` khi `hold.kind === 'resale'`.
- [ ] Test: "Tiếp tục" trong `ResaleBuyDialog` gọi `holdResale` rồi điều hướng `/dat-ve/:id/cau-hoi`; `QuestionPage` với `kind:'resale'` chỉ hiện thông tin người nhận (không gọi `/events/:slug/questions`); `PaymentPage` hiện banner "Vé bán lại từ người dùng, không phải từ BTC", tóm tắt giá gốc/% giảm/ghế, ô tick điều khoản (nút thanh toán disabled tới khi tick); 409/410 → thông báo + nút "Xem tin khác"; hộp chọn vé hiện "Bạn còn mua được N vé". Chạy `npx vitest run src/pages src/components/resale src/hooks`: FAIL.
- [ ] Triển khai: xoá `Checkout` inline trong `EventResalePage`; "còn mua được N" lấy từ `/availability` `held` (`tier_cap - held`) hoặc trường `maxBuy` thêm vào `listing_json` (chọn cách ít đổi API hơn); thêm chuỗi `en.json`. Chạy: PASS.

### Task 6: Hộp xác nhận khi đăng bán
**Files:** Modify `frontend/src/pages/Resale/SellerResalePage.jsx`, `i18n/en.json`; Test `pages/Resale/SellerResalePage.test.jsx`.
**Interfaces — Produces:** component `ConfirmListingDialog({ group, picked, price, feePct, cutoffHours, allowPartial, onConfirm, onClose })` (cùng file); `GroupForm.submit` mở hộp thay vì gọi `onSubmit` ngay.
- [ ] Test: bấm "Đăng bán 2 vé" → chưa gọi `POST /resale/listings`; hộp hiện giá, phí, "bạn nhận được", ghế; giá < 50% giá gốc → cảnh báo; "Xác nhận đăng bán" disabled tới khi tick cả hai ô; xác nhận gọi POST đúng body; Esc / "Quay lại sửa" đóng hộp, giữ form. Chạy: FAIL.
- [ ] Triển khai (khuôn hộp như `ResaleBuyDialog`); chạy `npx vitest run src/pages/Resale`: PASS.

### Task 7: Tài liệu + áp migration + kiểm tra cuối
**Files:** Modify `docs/FRONTEND_FEATURES_GUIDE.md` §2.12; spec trạng thái → "đã làm".
- [ ] Cập nhật §2.12 (API hold, bỏ buy, `kind` trong hold, luồng mới).
- [ ] Sao lưu (`scripts/backup_restore.py backup --database-url …`) rồi `alembic upgrade head` trên PG local; khởi động lại web; thử tay: đăng bán → xác nhận; hai tài khoản giữ cùng tin.
- [ ] Chạy toàn bộ pytest (dữ liệu dịch ngày, khôi phục sau) + `npx vitest run`: chỉ còn `test_past_show_400` fail do dịch ngày.
