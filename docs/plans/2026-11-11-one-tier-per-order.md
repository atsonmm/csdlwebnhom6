# Một loại vé mỗi đơn + giới hạn theo tài khoản — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi đơn chỉ một hạng vé; mỗi tài khoản giữ tối đa `max_per_order` vé / suất / hạng (kể cả qua nhiều đơn, kể cả 2 tab cùng lúc).

**Architecture:** Luật nằm ở `booking.create_order` (khoá dòng `users` FOR UPDATE rồi đếm vé đang giữ). `GET /events/{slug}/availability` trả thêm `held` theo hạng khi đăng nhập; frontend chỉ cho chọn một hạng và kẹp bộ đếm theo `max − held`.

**Tech Stack:** FastAPI + SQLAlchemy 2 + PostgreSQL (pytest, tests/concurrency.race); React + Vitest.

**Spec:** `docs/specs/2026-11-11-one-tier-per-order-design.md`

## Global Constraints
- KHÔNG git add / commit (luật của người dùng) — bước "commit" thay bằng "không commit".
- Không migration, không đổi lược đồ.
- Thông báo lỗi (tiếng Việt, đúng chữ):
  - `ONE_TIER = "Bạn chỉ có thể chọn vé trong 1 khu vực mỗi đơn"` (400)
  - `f"Bạn đã có {held} vé {tier.name} cho suất này — tối đa {max} vé mỗi tài khoản"` (409)
  - Ghế vượt max của hạng trong 1 đơn: `f"{tier.name}: tối đa {max} vé mỗi đơn"` (400, như hạng loại vé).
- "Đang giữ" = tickets của orders `status='paid' AND kind='primary'`, cùng user/event/show/tier, `transferred_at IS NULL`.
- Trần chung `MAX_PER_ORDER = 10` giữ nguyên; ô "Tối đa mỗi đơn" (builder group + loại vé thường) 1–10; giá trị cũ > 10 kẹp về 10 khi dùng.
- Backend chạy test: `cd backend && MSYS_NO_PATHCONV=1 PATH="/c/Program Files/PostgreSQL/18/bin:$PATH" PSYCOPG_IMPL=python .venv/Scripts/python.exe -m pytest -q -p no:logging -W ignore <files>`; frontend: `cd frontend && npx vitest run --maxWorkers=2 <files>`.
- Đường dẫn "Tài liệu" là NFD: sửa file qua Bash/python từ `cd "/c/Users/khact/OneDrive/T"*"/WeB/ticketnhip"`, không dùng Edit/Write với đường dẫn gõ tay.

## Review Focus
1. Đơn hoàn tiền / sự kiện huỷ rồi mở lại (không có) — đơn `refunded` không tính vào "đang giữ" → test `test_refunded_not_counted`.
2. Người bán đã bán lại vé (transferred) được mua thêm đến lại đủ max → test `test_resold_tickets_free_quota`.
3. Vé mua từ chợ bán lại không làm giảm hạn mức mua gốc → test `test_resale_purchase_not_counted`.
4. Khác suất / khác hạng là hạn mức riêng → test `test_quota_per_show_and_tier`.
5. Frontend: đổi suất diễn thì `held` của suất mới được tải lại (useEventStock theo showId) → vitest `held resets with show`.

---

### Task 1: Luật đơn một hạng + hạn mức tài khoản (backend)

**Files:**
- Modify: `backend/app/services/booking.py` (`_seat_lines`, `create_order`; thêm `_after_lock`, `held_by_tier`, hằng `ONE_TIER`)
- Modify: `backend/app/config/rules.py` (không đổi giá trị; thêm chú thích luật)
- Test: `backend/tests/test_order_limits.py` (mới), `backend/tests/test_order_limits_concurrency.py` (mới)
- Sửa test cũ nếu đang đặt đơn nhiều hạng (grep `items=[(` có ≥2 phần tử trong `tests/`, và test mixed `items + seats`): đổi thành 2 đơn riêng hoặc chờ 400.

**Interfaces:**
- Produces: `held_by_tier(db: Session, user_id: int, event_id: int, show_id: str) -> dict[str, int]` (dùng ở Task 2); `booking._after_lock() -> None` (móc test); `booking.ONE_TIER: str`.

- [ ] **Step 1: Viết test hỏng** trong `test_order_limits.py` (dùng `tests.booking_helpers` `make_customer`, `login`, `insert_order`, sự kiện `LIST_EVENT`/`SEAT_EVENT` trong `tests.resale_helpers`; đặt qua API `POST /api/orders`):
  - `test_two_tiers_one_order_400` → body items `[vip 1, thuong 1]` ⇒ 400, `detail == ONE_TIER`.
  - `test_mixed_items_and_seats_400` (sự kiện layout mixed trong fixture nếu có, nếu không: tạo bằng helper org map hiện có trong `test_api_orders_seats.py`) ⇒ 400 ONE_TIER.
  - `test_seated_tier_max_per_order` → chọn `max+1` ghế cùng hạng ⇒ 400 `"{name}: tối đa {max} vé mỗi đơn"`.
  - `test_second_order_over_quota_409` → max của `thuong` = M; đơn 1 mua M−1, đơn 2 mua 2 ⇒ 409 đúng câu; đơn 2 mua 1 ⇒ 201.
  - `test_refunded_not_counted`, `test_resold_tickets_free_quota`, `test_resale_purchase_not_counted`, `test_quota_per_show_and_tier` (Review Focus 1–4).
- [ ] **Step 2: Chạy** → FAIL (đơn 2 hạng hiện được 201; đơn vượt quota được 201).
- [ ] **Step 3: Cài đặt** trong `booking.py`:
  - `_seat_lines`: kiểm tra `len(ids) > tier.max_per_order` theo từng hạng (dùng `min(tier.max_per_order, MAX_PER_ORDER)`).
  - `create_order`: sau khi có `lines`, `if len({t.id for t, _ in lines}) > 1: raise HTTPException(400, ONE_TIER)`; với `_tier_lines` cũng kẹp `min(max_per_order, MAX_PER_ORDER)`.
  - Trước `db.add(order)`: `db.execute(select(User.id).where(User.id == user.id).with_for_update())`, gọi `_after_lock()`, rồi `held = held_by_tier(...)`; nếu `held.get(tier.id, 0) + qty > cap` ⇒ 409 câu Global Constraints (cap = `min(tier.max_per_order, MAX_PER_ORDER)`).
  - `held_by_tier`: một câu `SELECT ticket.tier_id, count(*) … GROUP BY tier_id` theo định nghĩa "đang giữ".
- [ ] **Step 4: Viết test tranh chấp** `test_order_limits_concurrency.py::test_same_user_two_tabs` — theo mẫu `tests/test_resale_concurrency.py`: cùng user, M = max hạng, mỗi luồng gọi `booking.create_order(s, user, OrderIn(...qty=M−1 hoặc sao cho tổng > M))`, `race(engine, a, b, module=booking, hold=0.3)` ⇒ `winner_loser`: thua 409, `lose.elapsed >= HOLD − 0.05`, tổng vé đang giữ ≤ M. Thêm `test_two_users_not_blocked` (2 user khác nhau cùng lúc đều 201, không chờ nhau: `elapsed < HOLD`).
- [ ] **Step 5: Chạy** test mới + `test_api_orders_*.py test_api_availability.py test_resale_*.py test_api_dashboard.py` ⇒ PASS (sửa test cũ đặt đơn nhiều hạng như ghi ở Files).
- [ ] **Step 6:** Không commit.

### Task 2: `held` trong availability + khoảng 1–10 ở BTC (backend)

**Files:**
- Modify: `backend/app/schemas/catalog.py` (`TierRemaining.held: int | None = None`)
- Modify: `backend/app/services/catalog.py:197` (`availability(db, slug, show_id, user_id: int | None = None)`)
- Modify: `backend/app/controllers/catalog_controller.py`, `backend/app/routers/catalog.py:38` (thêm `user: User | None = Depends(current_user)`)
- Modify: `backend/app/services/map_builder.py:201-203`, `backend/app/services/manage.py:171-173` (20 → `TIER_MAX_PER_ORDER`, thông báo "từ 1 đến 10")
- Modify: `backend/app/services/catalog.py:153` (`max=min(t.max_per_order, MAX_PER_ORDER)`)
- Test: `backend/tests/test_api_availability.py`, `test_api_venue_maps_builder.py`, `test_api_organizer_events.py` (chỗ đang test 20)

**Interfaces:**
- Consumes: `booking.held_by_tier` (Task 1).
- Produces: JSON `tiers[*].held` (int) khi có cookie phiên, vắng mặt (null) khi khách vãng lai — frontend Task 3 đọc `tier.held ?? 0`.

- [ ] **Step 1: Test hỏng:** `test_availability_held_when_logged_in` (mua 2 vé `thuong` ⇒ `held == 2` cho thuong, `0` cho vip); `test_availability_no_held_anonymous` (`"held"` là null/không có); `test_builder_max_per_order_range` (11 ⇒ 400 "từ 1 đến 10"; 10 ⇒ OK); `test_tier_max_clamped_to_10` (đặt DB max=20 ⇒ chi tiết sự kiện trả `max == 10`).
- [ ] **Step 2: Chạy** ⇒ FAIL.
- [ ] **Step 3: Cài đặt** theo Files.
- [ ] **Step 4: Chạy** các file test trên + `test_catalog_json.py` ⇒ PASS.
- [ ] **Step 5:** Không commit.

### Task 3: Giao diện chọn một khu + bộ đếm theo hạn mức (frontend)

**Files:**
- Modify: `frontend/src/hooks/useEventStock.js` (giữ `held` theo hạng, tải lại khi đổi suất)
- Modify: `frontend/src/pages/Booking/BookingPage.jsx` (`setTierQty`, `toggleSeat`, `limitOf(tier)`)
- Modify: `frontend/src/components/booking/ZoneDialog.jsx` (max = `limitOf`), `FullscreenPicker.jsx` (dòng "Lưu ý")
- Modify: `frontend/src/pages/Organizer/create/mapBuilder/BuilderPanels.jsx:84` (`max={10}`, title "1–10"), ô tối đa trong form loại vé thường nếu có `max={20}`
- Test: `frontend/src/pages/Booking/BookingPage.test.jsx`, `frontend/src/components/booking/ZoneDialog.test.jsx` (mới nếu chưa có)

**Interfaces:**
- Consumes: `tiers[*].held` (Task 2).
- Produces: `limitOf(tier) = Math.max(0, Math.min(tier.max, MAX_PER_ORDER_EVENT) - (tier.held ?? 0))` trong BookingPage, truyền xuống ZoneDialog qua prop `limit`.

- [ ] **Step 1: Vitest hỏng:**
  - `choosing another tier replaces the selection` — chọn 2 vé A rồi tăng B ⇒ A về 0, B = 1, toast "Bạn chỉ có thể chọn vé trong 1 khu vực — đã đổi sang {B}".
  - `seat of another tier replaces selected seats` (sơ đồ ghế / mixed: bấm ghế hạng khác ⇒ chỉ còn ghế mới; khu đứng đang chọn bị xoá).
  - `counter capped by held` — `held: 3`, `max: 4` ⇒ bộ đếm chỉ lên 1; `held == max` ⇒ hiện "Bạn đã mua đủ vé hạng này" và nút + bị khoá.
  - `shows one-zone note` — màn chọn vé có text "Lưu ý: Bạn chỉ có thể chọn vé trong 1 khu vực".
  - `held resets with show` (Review Focus 5).
- [ ] **Step 2: Chạy** ⇒ FAIL.
- [ ] **Step 3: Cài đặt:** tier của ghế lấy theo nhóm ghế (cách BookingPage đang gom ghế theo hạng); khi chọn hạng khác hạng đang chọn ⇒ `setQty({})` + `setSeats([])` trước khi thêm, kèm toast trên.
- [ ] **Step 4: Chạy** file test trên + toàn bộ `npx vitest run --maxWorkers=2` ⇒ PASS; `npx vite build` OK.
- [ ] **Step 5:** Không commit.

### Task 4: Tài liệu + kiểm tra cuối

**Files:**
- Modify: `docs/FRONTEND_FEATURES_GUIDE.md` (mục đặt vé: luật 1 hạng, 409 hạn mức, `tiers[*].held`, 1–10)
- Modify: `docs/specs/2026-11-11-one-tier-per-order-design.md` (Trạng thái: đã làm)

- [ ] **Step 1:** Cập nhật tài liệu.
- [ ] **Step 2:** Chạy toàn bộ pytest (kỳ vọng 816 + test mới, 0 fail) và vitest (211 + mới).
- [ ] **Step 3:** Khởi động lại backend :8001 (không --reload) để dev chạy code mới; báo người dùng thử trên :5173. Docker build lại chỉ khi người dùng bảo.
- [ ] **Step 4:** Không commit.
