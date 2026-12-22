# Giữ vé 15 phút + Bảng câu hỏi — Kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đặt vé có giữ chỗ thật 15 phút (đơn `pending` → `paid`/`expired`), bước Bảng câu hỏi do BTC dựng, và hộp thoại "Hủy đơn hàng?" khi rời trang đếm giờ.

**Architecture:** Đơn có thêm trạng thái `pending`/`expired` + `expires_at` (giờ của DB). `booking.py` tách `create_order` thành `hold_order` + `confirm_order`; vé chỉ sinh ở bước xác nhận. Nhả hết hạn bằng UPDATE có điều kiện (`SKIP LOCKED`), chạy lười theo suất và bằng vòng lặp nền. Frontend dùng route theo mã đơn, hook đồng hồ theo giờ máy chủ, hook chặn rời trang tự viết (app dùng `BrowserRouter`, không có `useBlocker`).

**Tech Stack:** FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL 18 (pytest, 2 kết nối thật cho test đồng thời); React 19 + Vite + Vitest.

**Spec:** `docs/specs/2026-11-11-checkout-hold-questions-design.md`

## Global Constraints
- Thời gian giữ: **15 phút**, cấu hình `settings.hold_minutes` (mặc định 15); giờ lấy từ `now()` của DB, không tin giờ trình duyệt.
- Vé (`tickets`) **chỉ sinh khi xác nhận**; đơn `pending` không có mã check-in.
- Thứ tự khoá cố định: `users` → `orders` → ghế → `tier_stock` (chỉ các hạng cần dùng, theo `tier_id`, một câu `SELECT … FOR UPDATE` ngay trước khi cộng / trừ kho) — đã sửa sau rà soát cuối.
- Không dùng lại `cancelled` cho đơn; hết hạn / chọn lại = `expired`.
- Lỗi API trả `{"error": "<câu tiếng Việt>"}`; hết hạn khi xác nhận = **409**, đọc đơn đã hết hạn = **410**.
- Mỗi người **một đơn đang giữ cho mỗi suất**; giữ mới thì nhả đơn cũ.
- Hạn mức theo tài khoản (`held_by_tier`) phải đếm cả đơn `pending` còn hạn.
- `POST /api/orders` (một bước) giữ nguyên hành vi và thứ tự báo lỗi hiện tại.
- Quy ước dự án: **không `git add`/`git commit`** (quy tắc của người dùng); ghi tiến độ vào ledger `.superpowers/sdd/2026-11-11-checkout-hold-questions/progress.md`. Không tự khởi động lại server; nâng DB dev lên 0018/0019 **phải hỏi người dùng** (backup `.data/backups/truoc-0018-2026-11-11.dump`).
- Windows: Git Bash dùng `MSYS_NO_PATHCONV=1`; ghi file có đường dẫn "Tài liệu" qua scratchpad rồi `cp` bằng glob `T*`; chạy backend với `PSYCOPG_IMPL=python` và `PATH` có `C:\Program Files\PostgreSQL\18\bin`; vitest chạy `npx vitest run --maxWorkers=2`.
- Frontend: logic ở hook / `services`, component mỏng để dễ thay giao diện.

## Review Focus
1. Hai tab của cùng một tài khoản giữ vé cùng lúc → hạn mức vẫn đúng, tab sau nhả đơn của tab trước (T-H4, T-H8).
2. Bấm Thanh toán đúng giây đơn hết hạn → chỉ một bên thắng, kho hoàn đúng một lần (T-H8).
3. Đơn `pending` không lọt vào doanh thu, sổ đơn, MyTickets, rút tiền, check-in, bán lại (T-H7).
4. Huỷ sự kiện khi còn đơn `pending` → chuyển `expired`, nhả kho, không hoàn tiền (T-H7).
5. Người dùng đóng tab / mất mạng khi đang giữ → đơn tự hết hạn và kho được trả (T-H6).

---

## Phần A — Backend: giữ vé

### Task H1: Migration 0018 — vòng đời đơn
**Files:**
- Create: `backend/alembic/versions/0018_order_hold.py`
- Modify: `backend/app/models/sales.py` (Order), `backend/app/config/settings.py`
- Test: `backend/tests/test_migrations.py` (thêm `test_0018_upgrade_on_populated_db`), `backend/tests/test_schema_sales.py`

**Interfaces:**
- Produces: `Order.expires_at: datetime | None`; `Order.buyer_name/buyer_email/buyer_phone/method` là `Mapped[str | None]`; `settings.hold_minutes: int = 15`.

- [ ] **Step 1: Test** `test_0018_upgrade_on_populated_db` (theo mẫu `test_0017…`, schema `mig0018`): dựng DB ở 0017 có đơn `paid` và `refunded`, nâng lên 0018, khẳng định (a) mọi đơn cũ giữ nguyên `status`/`buyer_*`/`method`, (b) chèn đơn `status='pending'` có `buyer_email` NULL và `expires_at` hợp lệ thì được, (c) `status='pending'` mà `expires_at` NULL → `IntegrityError`, (d) `status='paid'` mà `buyer_email` NULL → `IntegrityError`, (e) hạ xuống 0017 thành công khi không còn đơn `pending`/`expired`.
- [ ] **Step 2:** `pytest tests/test_migrations.py::test_0018_upgrade_on_populated_db -v` → FAIL (chưa có revision).
- [ ] **Step 3: Viết migration** (`down_revision = "0017"`): thêm cột `orders.expires_at timestamptz NULL`; bỏ NOT NULL của `buyer_name`, `buyer_email`, `buyer_phone`, `method`; thay `ck_orders_status` bằng `status IN ('pending','paid','refunded','cancelled','expired')`; thêm `ck_orders_pending_expiry` = `status <> 'pending' OR expires_at IS NOT NULL`; thêm `ck_orders_buyer_known` = `status IN ('pending','expired') OR (buyer_name IS NOT NULL AND buyer_email IS NOT NULL AND buyer_phone IS NOT NULL AND method IS NOT NULL)`; thêm chỉ mục từng phần `ix_orders_pending_expiry (expires_at) WHERE status = 'pending'`. `downgrade`: xoá ràng buộc, chỉ mục, cột và đặt lại NOT NULL (docstring ghi rõ: hạ phiên bản lỗi nếu còn đơn `pending`/`expired`). Cập nhật `Order` model + `__table_args__` khớp migration; `ck_orders_method` chấp nhận NULL.
- [ ] **Step 4:** Chạy lại test H1 và `pytest tests/test_schema_sales.py tests/test_views.py -v` → PASS.

### Task H2: `hold_order` và nhả giữ chỗ
**Files:**
- Modify: `backend/app/services/booking.py`
- Test: `backend/tests/test_api_hold.py` (mới)

**Interfaces:**
- Consumes: `Order.expires_at` (H1), `_tier_lines`, `_seat_lines`, `_take_stock`, `_hold_seats` có sẵn.
- Produces:
  - `hold_order(db: Session, user: User, body: OrderIn) -> Order` — kiểm tra như `create_order` hiện tại **trừ** `validate_buyer`/method/coupon; nhả đơn `pending` cũ của user ở cùng suất trước khi đếm hạn mức; tạo `Order(status="pending", expires_at=now()+hold_minutes)` với `buyer_*`/`method` NULL, `subtotal = total`, `discount = 0`; ghi `order_items`; trừ kho + giữ ghế; **không** tạo `Ticket`.
  - `release_orders(db: Session, order_ids: list[str]) -> None` — với các đơn **đã chuyển sang `expired`**: cộng lại `tier_stock.sold` cho hạng không `seated` (theo `tier_id` tăng dần) và xoá `seat_holds` theo `order_id`.
  - `release_expired(db: Session, *, event_id: int | None = None, show_id: str | None = None) -> list[str]` — `UPDATE orders SET status='expired' WHERE id IN (SELECT id … WHERE status='pending' AND expires_at <= now() [AND event/show] FOR UPDATE SKIP LOCKED) RETURNING id`, gọi `_after_lock()`, rồi `release_orders`.
  - `cancel_hold(db: Session, user: User, order_id: str) -> None` — chủ đơn đổi `pending → expired` bằng UPDATE có điều kiện rồi `release_orders`; đơn không phải `pending` hoặc không phải của user → 404 `"Không tìm thấy đơn giữ chỗ"`.

- [ ] **Step 1: Tests** trong `test_api_hold.py` (gọi thẳng service bằng fixture `db`): `test_hold_takes_stock_and_makes_no_tickets` (kho `sold` tăng đúng `qty`, `Order.status == "pending"`, `expires_at - now ≈ 15 phút ± 5 giây`, 0 dòng `tickets`); `test_hold_seats_blocks_other_user` (người thứ hai chọn cùng ghế → 409 "vừa có người mua"); `test_release_expired_restores_stock_once` (đặt `expires_at` về quá khứ, gọi `release_expired` hai lần: kho về đúng giá trị ban đầu, lần hai trả `[]`); `test_release_expired_frees_seats`; `test_cancel_hold_other_user_404`; `test_new_hold_replaces_old_hold_same_show` (đơn cũ thành `expired`, kho chỉ trừ cho đơn mới).
- [ ] **Step 2:** `pytest tests/test_api_hold.py -v` → FAIL (chưa có hàm).
- [ ] **Step 3: Cài đặt** bốn hàm trên. `hold_order` gom phần kiểm tra chung của `create_order` (chọn suất, dòng vé, ONE_TIER, MAX_PER_ORDER, khoá `users`, hạn mức) vào hàm nội bộ `_prepare_lines(db, user, ev, show, body)` để `create_order` (H3) và `hold_order` dùng chung — không sao chép.
- [ ] **Step 4:** `pytest tests/test_api_hold.py -v` → PASS.

### Task H3: `confirm_order` và `create_order` một bước
**Files:**
- Modify: `backend/app/services/booking.py`
- Test: `backend/tests/test_api_hold.py`, chạy lại `test_api_orders_create.py`, `test_api_orders_seats.py`, `test_order_limits.py`

**Interfaces:**
- Consumes: `hold_order`, `release_expired` (H2), `validate_buyer`, `_discount`, `_new_ticket_codes`.
- Produces:
  - `confirm_order(db: Session, user: User, order_id: str, *, buyer: Any, method: Any, coupon: Any) -> Order` — `UPDATE orders SET status='paid' WHERE id=:id AND user_id=:uid AND status='pending' AND expires_at > now() RETURNING` (không có dòng → 409 `"Đơn giữ chỗ đã hết hạn, vui lòng chọn lại vé"`; không phải của user → 404); gọi `_after_lock()`; sau đó `validate_buyer` (nếu `buyer` rỗng thì dùng `buyer_*` đã lưu ở bước câu hỏi), áp coupon (`_discount` → cập nhật `discount`, `total`, `coupon_code`), (kiểm tra câu bắt buộc được bổ sung ở Q3), sinh `Ticket` theo `order_items` và `seat_holds`. Mọi lỗi sau UPDATE làm rollback cả transaction (đơn trở lại `pending`).
  - `create_order(db, user, body)` = `validate_buyer` trước (giữ thứ tự lỗi cũ) → `hold_order` → `confirm_order`.

- [ ] **Step 1: Tests:** `test_confirm_creates_tickets_and_marks_paid`; `test_confirm_expired_returns_409` (`expires_at` quá khứ, đơn vẫn `pending` — vẫn 409, và sau đó `release_expired` trả kho đúng một lần); `test_confirm_applies_coupon_and_recomputes_total`; `test_confirm_bad_phone_rolls_back_to_pending`.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3: Cài đặt** như Interfaces; mã vé sinh bằng `_new_ticket_codes`.
- [ ] **Step 4:** `pytest tests/test_api_hold.py tests/test_api_orders_create.py tests/test_api_orders_seats.py tests/test_order_limits.py tests/test_order_limits_concurrency.py -v` → toàn bộ PASS (hành vi `POST /api/orders` không đổi).

### Task H4: Hạn mức tính cả đơn đang giữ
**Files:**
- Modify: `backend/app/services/booking.py` (`held_by_tier`)
- Test: `backend/tests/test_api_tier_held.py`, `backend/tests/test_api_hold.py`

**Interfaces:**
- Produces: `held_by_tier(db, user_id, event_id, show_id) -> dict[str, int]` cộng thêm `SUM(order_items.qty)` của đơn `pending` còn hạn (`expires_at > now()`) của chính user.

- [ ] **Step 1: Tests:** `test_pending_hold_counts_toward_quota` (hạng `max_per_order=4`: giữ 3 rồi đặt thêm 2 ở đơn khác → 409; nhưng giữ lại đúng suất đó thì đơn cũ được thay, không tự cộng dồn); `test_availability_held_includes_pending` (`tiers[*].held` trong `GET …/availability` gồm vé đang giữ).
- [ ] **Step 2:** chạy → FAIL. **Step 3:** sửa hàm theo Interfaces (đơn `pending` hết hạn không tính). **Step 4:** PASS cùng `tests/test_api_tier_held.py`.

### Task H5: API giữ chỗ
**Files:**
- Modify: `backend/app/routers/orders.py`, `backend/app/controllers/orders_controller.py`, `backend/app/schemas/booking.py`
- Test: `backend/tests/test_api_hold.py`

**Interfaces:**
- Consumes: `hold_order`, `confirm_order`, `cancel_hold`, `release_expired`.
- Produces (đều `require_user`):
  - `POST /api/orders/hold` (201) body `OrderIn` → `{"hold": HoldJson}`
  - `GET /api/orders/{id}/hold` → `{"hold": HoldJson}`; đơn không phải `pending` còn hạn → 410 `"Đơn giữ chỗ đã hết hạn"`; không phải của user → 404
  - `DELETE /api/orders/{id}/hold` → 204
  - `POST /api/orders/{id}/confirm` body `ConfirmIn{method, coupon, buyer?}` → 200 `{"order": <orders_json>}`
  - `HoldJson = {id, status, expiresAt, serverNow, slug, title, showId, start, venue, items:[{tierId,name,price,qty}], seats:[{id,label}], subtotal, discount, total, buyer:{name,email,phone}|null, answers:{questionId:value}}`; `expiresAt`/`serverNow` là ISO từ `now()` của **cùng một câu truy vấn**.
- Đường dẫn cố định (`/hold`) khai báo **trước** `/{id}/…` để không bị bắt nhầm.

- [ ] **Step 1: Tests (qua `client`):** `test_post_hold_then_get_returns_same_expiry`; `test_get_hold_of_other_user_404`; `test_get_expired_hold_410`; `test_delete_hold_restores_availability` (`remaining` trở lại như cũ); `test_confirm_endpoint_returns_paid_order_with_tickets`; `test_confirm_after_delete_409`; `test_unauthenticated_401`.
- [ ] **Step 2:** FAIL. **Step 3:** thêm schema, controller (dựng JSON **trước** `commit`, như `create`) và route. **Step 4:** PASS.

### Task H6: Dọn đơn hết hạn
**Files:**
- Modify: `backend/app/services/booking.py` (gọi `release_expired` đầu `hold_order`, `confirm_order`, và đầu `catalog` availability của suất), `backend/app/main.py` (lifespan), Create: `backend/app/services/hold_sweeper.py`
- Test: `backend/tests/test_hold_sweeper.py` (mới)

**Interfaces:**
- Produces: `sweep_once(session_factory) -> int` (mở session riêng, gọi `release_expired(db)` không lọc, commit, trả số đơn); `async def run_sweeper(interval_seconds: float = 60.0) -> None` (vòng lặp, bắt mọi ngoại lệ, ghi log, không chết); `main.py` bọc `app` bằng `lifespan` tạo task và huỷ khi tắt. Không chạy khi `settings.env == "test"`.

- [ ] **Step 1: Tests:** `test_sweep_once_releases_all_expired_and_counts` (3 đơn hết hạn ở 2 suất → trả 3, kho khôi phục); `test_availability_releases_expired_for_that_show_only`; `test_sweeper_survives_exception` (monkeypatch `release_expired` ném lỗi ở lượt đầu, lượt hai vẫn chạy).
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** PASS và `pytest tests/test_health.py -v` (lifespan không làm vỡ app).

### Task H7: Quét tác động của trạng thái mới
**Files:**
- Modify: `backend/app/services/booking.py` (`user_orders`), `backend/app/services/org_orders.py:_conditions`, `backend/sql/queries/order_ledger.sql`, `backend/app/services/org_events.py:cancel_event`, `backend/app/services/manage.py` (danh sách đơn gần đây `:426-436`), `frontend/src/utils/status.js`
- Test: `backend/tests/test_api_orders_list.py`, `test_api_org_orders.py`, `test_api_org_cancel.py`, `test_api_admin_cancel.py`, `test_sql_queries.py`, `frontend/src/utils/status.test.js`

**Interfaces:**
- Produces: `user_orders` chỉ trả `paid/refunded/cancelled`; `_conditions` với `status="all"` thêm `Order.status.notin_(("pending","expired"))`; `order_ledger.sql` tương tự; `cancel_event` gọi `_expire_pending_orders(db, event_id) -> int` (đổi `pending → expired` + `release_orders`) **trước** `_refund_paid_orders`.

- [ ] **Step 1: Tests:** `test_pending_order_not_in_my_orders`; `test_pending_and_expired_not_in_org_ledger_all`; `test_pending_not_in_revenue_reports_or_balance` (một đơn `pending` không đổi `balances()` hay `revenue_series`); `test_cancel_event_expires_pending_without_refund` (`refundedOrders` không đếm đơn pending, kho trả lại); `status.test.js`: nhãn cho `pending` = "Đang giữ chỗ", `expired` = "Hết hạn".
- [ ] **Step 2:** FAIL. **Step 3:** sửa theo Interfaces; chạy `grep -rn "Order.status" backend/app` và xác nhận không còn truy vấn đếm đơn mà thiếu lọc. **Step 4:** PASS toàn bộ file kể trên + `pytest -q` (bộ đầy đủ không giảm so với 833 trước đó).

### Task H8: Kiểm thử đồng thời thật (2 kết nối)
**Files:**
- Test: `backend/tests/test_hold_concurrency.py` (mới), dùng `tests/concurrency.race`

**Interfaces:** Consumes `race(engine, fn_a, fn_b, module=booking, monkeypatch=…)` và móc `booking._after_lock`.

- [ ] **Step 1: Tests:**
  - `test_confirm_vs_expire_exactly_one_wins`: đơn `pending` đã quá hạn 1 giây, A = `confirm_order`, B = `release_expired`; khẳng định hoặc (A ok, đơn `paid`, B trả `[]`) hoặc (B trả `[id]`, A 409) — **không** có trường hợp `paid` mà kho đã hoàn; `tier_stock.sold` khớp trạng thái.
  - `test_expire_then_other_user_takes_last_ticket`: hạng còn 1 vé; đơn của A hết hạn; B giữ được 1 vé sau khi `release_expired`; kho `sold == capacity`.
  - `test_two_tabs_same_user_quota`: hai `hold_order` cùng user, cùng suất, cùng lúc với `max_per_order` đủ cho một đơn → sau cùng chỉ **một** đơn `pending` còn sống, kho trừ một lần.
- [ ] **Step 2:** chạy → FAIL nếu chưa đúng; **Step 3:** sửa `booking.py` nếu thiếu `_after_lock()` ở đúng chỗ (sau UPDATE của `confirm_order` và của `release_expired`). **Step 4:** PASS, chạy 5 lần liên tiếp để chắc không chập chờn: `for i in 1 2 3 4 5; do pytest tests/test_hold_concurrency.py -q; done`.

---

## Phần B — Backend: Bảng câu hỏi

### Task Q1: Migration 0019 — câu hỏi và câu trả lời
**Files:**
- Create: `backend/alembic/versions/0019_checkout_questions.py`, `backend/app/models/questions.py`
- Modify: `backend/app/models/__init__.py`
- Test: `backend/tests/test_schema_questions.py`, `test_migrations.py::test_0019_upgrade_on_populated_db`

**Interfaces:**
- Produces: bảng `event_questions(event_id FK events ON DELETE CASCADE, id varchar(30), kind varchar(10) CHECK IN ('consent','text','choice'), label text NOT NULL, help text, required bool DEFAULT true, options jsonb NULL, sort_order int, PRIMARY KEY (event_id, id))`, CHECK `kind <> 'choice' OR jsonb_typeof(options) = 'array'`; bảng `order_answers(order_id FK orders ON DELETE CASCADE, question_id varchar(30), event_id int, value text NOT NULL, label_snapshot text NOT NULL, PRIMARY KEY (order_id, question_id), FOREIGN KEY (event_id, question_id) REFERENCES event_questions ON DELETE RESTRICT)`. Models `EventQuestion`, `OrderAnswer`.

- [ ] **Step 1: Tests:** chèn câu `choice` thiếu `options` → `IntegrityError`; xoá câu hỏi đã có câu trả lời → `IntegrityError` (RESTRICT); xoá sự kiện chưa có đơn → cascade xoá câu hỏi; `test_0019…` nâng DB đang có dữ liệu mà không mất đơn.
- [ ] **Step 2:** FAIL. **Step 3:** viết migration + model. **Step 4:** PASS.

### Task Q2: Dịch vụ + API dựng câu hỏi (BTC)
**Files:**
- Create: `backend/app/services/questions.py`
- Modify: `backend/app/routers/organizer.py`, `backend/app/controllers/organizer_controller.py`, `backend/app/routers/catalog.py` + controller (xuất công khai)
- Test: `backend/tests/test_api_questions.py`

**Interfaces:**
- Produces:
  - `DEFAULT_QUESTION = {"id": "terms", "kind": "consent", "label": "Bạn đã đọc và đồng ý Điều khoản và điều kiện của chương trình?", "required": True}`
  - `list_for_event(db, event_id: int) -> list[EventQuestion]` — nếu sự kiện chưa có câu nào thì chèn `DEFAULT_QUESTION` (ON CONFLICT DO NOTHING) rồi trả danh sách theo `sort_order`.
  - `replace_for_event(db, organizer_id: int, event_id: int, items: list[QuestionIn]) -> list[EventQuestion]` — chỉ chủ sự kiện; giữ `id` cũ (tạo `id` mới cho câu mới); tối đa 12 câu, `label` ≤ 200, `choice` có 2–8 lựa chọn; câu bị bỏ mà đã có câu trả lời → 409 `"Câu hỏi này đã có người trả lời, không xoá được"`; sắp xếp theo thứ tự gửi.
  - `GET /api/organizer/events/{id}/questions`, `PUT /api/organizer/events/{id}/questions` (role organizer) và `GET /api/events/{slug}/questions` (công khai, chỉ sự kiện `approved`) → `{"questions":[{id,kind,label,help,required,options}]}`.

- [ ] **Step 1: Tests:** mặc định có câu `terms`; PUT thêm / sửa / đổi thứ tự; PUT bỏ câu đã có trả lời → 409; BTC khác → 404; `choice` thiếu lựa chọn → 400; công khai không thấy sự kiện chưa duyệt (404).
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** PASS.

### Task Q3: Lưu câu trả lời và kiểm tra khi xác nhận
**Files:**
- Modify: `backend/app/services/booking.py` (`save_answers`, `confirm_order`), `backend/app/routers/orders.py`, controller, schema
- Test: `backend/tests/test_api_hold.py`, `backend/tests/test_api_answers.py` (mới)

**Interfaces:**
- Produces: `save_answers(db, user, order_id: str, buyer: Any, answers: Any) -> Order` — đơn phải `pending` còn hạn (nếu không 409/410 như H5); kiểm `buyer` bằng `validate_buyer`-tương đương cho tên/email/điện thoại (không cần method) và ghi vào `buyer_name/email/phone`; thay toàn bộ `order_answers` của đơn bằng `answers: {questionId: value}` (bỏ id lạ → 400; `consent` chỉ nhận `"true"`; `choice` phải nằm trong `options`). Route `POST /api/orders/{id}/answers` body `{buyer:{name,email,phone}, answers:{…}}` → 200 `{"hold": HoldJson}`. `confirm_order` bổ sung: thiếu câu `required` → 400 `"Vui lòng trả lời: <label>"`.

- [ ] **Step 1: Tests:** lưu rồi `GET hold` trả `answers` và `buyer`; confirm thiếu câu bắt buộc → 400 và đơn vẫn `pending`; confirm đủ → `paid`, `order_answers` còn nguyên với `label_snapshot`; sửa nhãn câu hỏi sau khi trả lời không đổi `label_snapshot`; `consent` giá trị khác `"true"` → 400.
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** PASS.

### Task Q4: Sổ đơn của BTC hiện câu trả lời
**Files:**
- Modify: `backend/app/services/org_orders.py` (`list_orders`), `backend/sql/queries/order_ledger.sql` nếu cần
- Test: `backend/tests/test_api_org_orders.py`

**Interfaces:** Produces: mỗi dòng của `GET /api/organizer/orders` có thêm `answers: [{label, value}]` (một truy vấn gộp theo danh sách mã đơn của trang, không N+1).

- [ ] **Step 1: Test:** đơn có 2 câu trả lời → dòng sổ đơn có đủ, đúng thứ tự `sort_order`; số truy vấn của trang không tăng theo số đơn (đếm bằng event `before_cursor_execute`, tối đa +1 so với trước).
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** PASS.

---

## Phần C — Frontend

### Task F1: Tầng API và hook
**Files:**
- Create: `frontend/src/services/checkout.js`, `frontend/src/hooks/useCheckoutHold.js`, `frontend/src/hooks/useHoldCountdown.js`
- Modify: `frontend/src/hooks/index.js`
- Test: `frontend/src/hooks/useHoldCountdown.test.js`, `frontend/src/hooks/useCheckoutHold.test.jsx`

**Interfaces:**
- Produces:
  - `checkout.js`: `holdOrder(payload) → {hold}`, `getHold(id)`, `saveAnswers(id, {buyer, answers})`, `confirmOrder(id, {method, coupon})`, `cancelHold(id)`, `getQuestions(slug)`.
  - `useHoldCountdown(expiresAt: string, serverNow: string) → { minutes, seconds, done }` — tính độ lệch `Date.parse(serverNow) - Date.now()` một lần lúc nhận, đích = `Date.parse(expiresAt) - offset`; dùng `useCountdown`.
  - `useCheckoutHold(orderId) → { hold, status: 'loading'|'ready'|'expired'|'error', error, reload, setHold }` — `getHold`; 410 → `'expired'`.

- [ ] **Step 1: Tests:** đồng hồ lùi đúng khi đồng hồ máy khách lệch +5 phút (fake timers: `serverNow` cho biết còn 14:59 thì hiển thị `14:59` dù `Date.now()` lệch); `done` khi `expiresAt` ≤ `serverNow`; `useCheckoutHold` map 410 → `'expired'`.
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** `npx vitest run src/hooks --maxWorkers=2` PASS.

### Task F2: Hook chặn rời trang và hộp thoại
**Files:**
- Create: `frontend/src/hooks/useLeaveGuard.js`, `frontend/src/components/booking/LeaveOrderDialog.jsx`
- Test: `frontend/src/hooks/useLeaveGuard.test.jsx`

**Interfaces:**
- Produces: `useLeaveGuard({ enabled: boolean, onConfirm: (target: string) => Promise<void> | void }) → { open: boolean, request(target: string): void, stay(): void, leave(): Promise<void> }`. Khi `enabled`: (1) bắt `click` pha capture trên `document` cho thẻ `<a href>` nội bộ (cùng origin, không `target="_blank"`, không phím bổ trợ) → `preventDefault`, `request(href)`; (2) bắt `popstate` → `history.pushState(null, '', location.href)` để giữ trang rồi `request(BACK)`; (3) `beforeunload` đặt `returnValue`. `leave()` gọi `onConfirm(target)` rồi tắt chặn. Tắt hết listener khi `enabled=false` hoặc unmount. `LeaveOrderDialog({ open, onStay, onLeave, busy })` hiển thị đúng chữ: tiêu đề **"Hủy đơn hàng?"**, "Bạn có chắc chắn muốn tiếp tục?", hai ý (mất vị trí đã chọn; đơn đang thanh toán hoặc đã thanh toán thành công cũng có thể bị huỷ), nút **"Hủy đơn"** (viền đỏ) và **"Ở lại"** (xanh), nền mờ.

- [ ] **Step 1: Tests (RTL):** bấm `<a href="/ve-cua-toi">` khi `enabled` → `open === true` và URL không đổi; `stay()` đóng hộp; `leave()` gọi `onConfirm("/ve-cua-toi")` đúng một lần; `window.dispatchEvent(new PopStateEvent('popstate'))` → mở hộp với đích `BACK`; liên kết ngoài / `target=_blank` / ctrl+click không bị chặn; `enabled=false` thì không chặn gì; dialog render đúng hai nút và tiêu đề.
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** PASS.

### Task F3: Trang Bảng câu hỏi và Thanh toán theo mã đơn
**Files:**
- Create: `frontend/src/pages/Booking/CheckoutShell.jsx` (đầu trang tên sự kiện + đồng hồ + cột "Thông tin đặt vé" + `LeaveOrderDialog`), `QuestionPage.jsx`, `PaymentPage.jsx`
- Modify: `frontend/src/routes/AppRoutes.jsx` (thêm `/dat-ve/:orderId/cau-hoi`, `/dat-ve/:orderId/thanh-toan` trong `PublicSite`), `frontend/src/pages/Booking/BookingPage.jsx` (`goPayment` gọi `holdOrder` rồi `navigate`; bỏ `holdUntil`/`useCountdown`/step 2 cũ; step 3 "thành công" giữ nguyên), `frontend/src/context/OrdersProvider.jsx` (thêm `addOrder(order)` để đơn xác nhận vào danh sách)
- Test: `frontend/src/pages/Booking/QuestionPage.test.jsx`, `PaymentPage.test.jsx`, cập nhật `BookingPage.test.jsx`, `BookingLimits.test.jsx`
- **Không sửa** `components/booking/PaymentStep.jsx` (còn dùng bởi mua lại vé).

**Interfaces:**
- Consumes: `useCheckoutHold`, `useHoldCountdown`, `useLeaveGuard` (F1–F2), `getQuestions`, `saveAnswers`, `confirmOrder`.
- Produces: `QuestionPage` — render từng câu theo `kind` (consent = nút radio, text = ô nhập, choice = chọn), Email / Số điện thoại / Họ tên cố định bắt buộc, nút "Tiếp tục" bị khoá tới khi trả lời đủ câu bắt buộc → `saveAnswers` → `navigate('/dat-ve/:id/thanh-toan')`. `PaymentPage` — mã khuyến mãi, phương thức `qr|wallet|card`, tóm tắt đơn, ô đồng ý điều kiện → `confirmOrder`; thành công: `addOrder`, tắt chặn rời trang, hiển thị vé (dùng lại `ETicket`); lỗi 409 → thông báo + về `/su-kien/:slug/dat-ve`. `CheckoutShell` bật `useLeaveGuard({enabled: status==='ready' && !paid, onConfirm: async (t) => { await cancelHold(id); navigate(t === BACK ? slugPath : t) }})`; "Chọn lại vé" gọi `request(slugPath)`; hết giờ → toast "Hết thời gian giữ vé, vui lòng chọn lại" rồi về chọn vé.

- [ ] **Step 1: Tests:** (a) chọn vé xong ở `BookingPage` → gọi `holdOrder` rồi điều hướng tới `/dat-ve/<id>/cau-hoi`; (b) `QuestionPage`: nút Tiếp tục khoá tới khi tick đủ consent bắt buộc, gọi `saveAnswers` đúng thân; (c) tải lại trang (mount với `orderId`) vẫn hiện đúng câu trả lời đã lưu; (d) `PaymentPage`: thành công hiển thị vé; 409 → quay về chọn vé; (e) hết giờ (fake timers) → thông báo và điều hướng; (f) bấm "Chọn lại vé" → hộp "Hủy đơn hàng?", "Hủy đơn" gọi `cancelHold` rồi điều hướng, "Ở lại" không gọi gì.
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt; cập nhật hai file test cũ cho luồng mới. **Step 4:** `npx vitest run --maxWorkers=2` toàn bộ PASS (không giảm so với 216) và `npx vite build` OK.

### Task F4: BTC dựng bảng câu hỏi
**Files:**
- Create: `frontend/src/pages/Organizer/create/QuestionsEditor.jsx`, `frontend/src/hooks/useEventQuestions.js`
- Modify: wizard tạo / sửa sự kiện (`frontend/src/pages/Organizer/create/…`: thêm bước "Bảng câu hỏi"); `useOrgOrders`/bảng sổ đơn hiện `answers`
- Test: `frontend/src/pages/Organizer/create/QuestionsEditor.test.jsx`

**Interfaces:**
- Produces: `useEventQuestions(eventId) → { questions, loading, save(items) }` (GET/PUT `/organizer/events/{id}/questions`); khi tạo mới sự kiện, wizard gọi `save` **sau** `POST` tạo sự kiện thành công. `QuestionsEditor({ value, onChange, lockedIds })` thêm / sửa nhãn, loại, bắt buộc, lựa chọn, sắp xếp lên-xuống, xoá (nút xoá khoá với câu đã có trả lời — lỗi 409 từ máy chủ hiện thông báo).

- [ ] **Step 1: Tests:** thêm câu `choice` cần ≥ 2 lựa chọn mới cho lưu; đổi thứ tự cập nhật `sort`; lỗi 409 khi xoá hiện thông báo; draft giữ khi tải lại (dùng `useDraftState` như wizard).
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** PASS + build OK.

---

## Task Z: Hoàn tất
- [ ] **Docs:** thêm mục vào `docs/FRONTEND_FEATURES_GUIDE.md` (API giữ chỗ, mã lỗi 409/410, trạng thái UI loading/empty/error/hết giờ), cập nhật `docs/specs/…-design.md` nếu quyết định lệch (migration chia 0018 + 0019, `options` cho câu `choice`, 410 cho đọc đơn hết hạn), cập nhật bộ Postman nếu `test_postman_collection.py` yêu cầu.
- [ ] **Tổng kiểm:** `pytest -q` (toàn bộ PASS, không thấp hơn 833) · `npx vitest run --maxWorkers=2` · `npx vite build`.
- [ ] **Hỏi người dùng** trước khi: sao lưu và `alembic upgrade head` DB dev (0017 → 0019), xuất lại `database/schema.sql`, rebuild Docker (cũng đang thiếu bản "một hạng mỗi đơn"), khởi động lại backend :8001. Chỉ làm sau khi được đồng ý.
- [ ] **Kiểm tay trên trình duyệt** (người dùng thực hiện, Claude theo dõi log): giữ vé → đếm giờ → hộp "Hủy đơn hàng?" → hết giờ → thanh toán thành công; lưu ý bước này chưa được kiểm trong trình duyệt thật trước đó.
- [ ] Cập nhật ledger tiến độ và ghi chú tiến độ dự án trong bộ nhớ.
