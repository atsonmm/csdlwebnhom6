# Chợ vé bán lại — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chợ vé sang tay thật: khách đăng bán vé của mình (giá ≤ giá gốc), khách khác mua và nhận vé mã mới.

**Architecture:** Bảng `resale_listings` + `resale_listing_tickets` (migration 0016); service mới
`backend/app/services/resale.py` (đăng / gỡ / mua trong một transaction, khoá dòng tin `FOR UPDATE`); mua tạo
`orders.kind='resale'` + vé mới, vé cũ `transferred_at`. Frontend: trang người bán `/ban-lai-ve`, trang bán lại của sự
kiện `/su-kien/:slug/ban-lai`, logic trong hook `useResale*`, component mỏng.

**Tech Stack:** FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL 18; React 19 + Vite + Tailwind v4; pytest, Vitest.

**Spec:** `docs/specs/2026-11-11-resale-market-design.md`

## Global Constraints

- Giá bán lại: `10000 ≤ price ≤ min(tickets.price)` của vé trong tin; câu lỗi "Giá bán lại không được cao hơn giá gốc {vnd}".
- Một tin = cùng suất + cùng hạng vé, 1–10 vé; mã tin `RSL` + 9 chữ số.
- Vé đăng bán được: của chính user, đơn `paid` (`kind` bất kỳ — vé mua lại vẫn bán lại được), `checked_in_at IS NULL`, `transferred_at IS NULL`, không nằm trong tin `listed`, suất chưa bắt đầu, sự kiện không `cancelled`.
- Tin của suất đã bắt đầu = đóng (tính lúc đọc), vé trong đó không còn bị khoá.
- Doanh thu / số đơn / khách / phí / rút tiền chỉ tính `orders.kind = 'primary'`; vé hiệu lực = `tickets.transferred_at IS NULL`.
- Lỗi API dạng `{error}`; tranh chấp → 409 "Vé vừa được người khác mua"; đăng trùng vé → 409 "Vé đã nằm trong tin bán khác".
- Số ghế hiển thị dạng `A-1` (`seatCode` trong `frontend/src/utils/format.js`).
- **KHÔNG git add / commit** (luật của người dùng). Đường dẫn "Tài liệu" là NFD: ghi file qua scratchpad rồi `cp` bằng glob `T*`, hoặc sửa bằng python chạy trong thư mục đó.
- Chạy backend test: `cd backend && PATH="/c/Program Files/PostgreSQL/18/bin:$PATH" PSYCOPG_IMPL=python .venv/Scripts/python.exe -m pytest -o addopts="" -q -p no:warnings`. Frontend: `cd frontend && npx vitest run`.

## Review Focus

- Người bán soát vé ở cổng **trong lúc** tin đang mở → cổng phải từ chối (R4 test `test_checkin_rejects_listed_ticket`).
- Người mua mua lẻ ghế đã bị người khác mua cùng tin trong lúc đang thanh toán → 409, không tạo đơn rỗng (R3 race test 1).
- Người bán gỡ tin đúng lúc có người mua → chỉ một bên thắng, không có vé vừa `cancelled` vừa `sold` (R3 race test 2).
- Báo cáo ban tổ chức sau một lần bán lại: doanh thu, số vé bán, số dư rút tiền, top khách **không đổi** (R5 test).
- Vé mua lại được đem bán lại lần nữa (chuỗi 2 lần) → giá trần vẫn là giá gốc của vé (R2 test `test_relist_bought_ticket_cap_is_face_price`).

---

### Task R1: Migration 0016 + models

**Files:**
- Create: `backend/alembic/versions/0016_resale.py`, `backend/app/models/resale.py`
- Modify: `backend/app/models/sales.py` (Order.kind, Ticket.transferred_at), `backend/app/models/catalog.py` (bỏ `resale_count`, bỏ `"resale"` khỏi danh sách section), `backend/app/models/__init__.py`, `backend/app/seed.py:84` (bỏ resale_count; bỏ slot `resale` khi nạp home), `backend/app/services/catalog.py:85` + `backend/app/schemas/catalog.py:40` (resale_count → tính thật ở R4; tạm trả 0)
- Test: `backend/tests/test_schema_resale.py`, `backend/tests/test_migrations.py`

**Interfaces — Produces:**
- `ResaleListing(id str12, seller_id int, event_id int, show_id str13, tier_id str60, price int, allow_partial bool, status str, created_at, closed_at)` — CHECK status IN ('listed','sold','cancelled'), CHECK price > 0, FK (event_id, show_id)→shows, FK (event_id, tier_id)→ticket_tiers, FK seller_id→users; index `ix_resale_listings_browse (event_id, show_id, status, price)`.
- `ResaleListingTicket(listing_id, ticket_code, status, buyer_order_id, new_ticket_code)` — PK (listing_id, ticket_code); FK listing (CASCADE), FK tickets.code ×2, FK orders.id; CHECK `(status = 'sold') = (buyer_order_id IS NOT NULL AND new_ticket_code IS NOT NULL)`; unique partial index `uq_resale_ticket_listed (ticket_code) WHERE status = 'listed'`.
- `Order.kind` varchar(10) NOT NULL server_default 'primary', CHECK `ck_orders_kind` IN ('primary','resale'); `Ticket.transferred_at` timestamptz null.

- [ ] **Step 1: Test** `test_schema_resale.py`: chèn tin + vé hợp lệ OK; chèn 2 dòng `listed` cùng ticket_code ở 2 tin → IntegrityError; dòng `sold` thiếu buyer_order_id → IntegrityError; `price = 0` → IntegrityError; `orders.kind = 'x'` → IntegrityError.
- [ ] **Step 2:** Chạy → FAIL (bảng chưa có).
- [ ] **Step 3:** Viết models + migration 0016 (upgrade: thêm cột/bảng/index, xoá home_slots section 'resale', đổi CHECK section, drop `events.resale_count` + `ck_events_resale`; downgrade đảo lại với resale_count default 0). Sửa seed/catalog cho khớp.
- [ ] **Step 4:** Thêm test vào `test_migrations.py`: upgrade 0015 → 0016 trên DB có đơn cũ ⇒ mọi đơn cũ `kind='primary'`, cột `resale_count` không còn; `test_models_match_migrations` vẫn PASS.
- [ ] **Step 5:** Chạy toàn bộ pytest → PASS (sửa các test/fixture còn dùng `resale_count` / section `resale`).

### Task R2: Đăng bán, gỡ tin, "của tôi"

**Files:**
- Create: `backend/app/services/resale.py`, `backend/app/routers/resale.py`, `backend/app/controllers/resale_controller.py`, `backend/app/schemas/resale.py`
- Modify: `backend/app/main.py` (include router)
- Test: `backend/tests/test_api_resale_sell.py`

**Interfaces — Consumes:** R1 models. **Produces:**
- `resale.create_listing(db, user, ticket_codes: list[str], price: int, allow_partial: bool) -> ResaleListing`
- `resale.cancel_listing(db, user, listing_id: str) -> ResaleListing` (khoá dòng tin `FOR UPDATE`, gọi `_after_lock()` sau khoá)
- `resale.mine(db, user) -> dict` = `{"eligible": [{orderId, slug, title, showId, start, tierId, tierName, color, tickets:[{code, seat, row, num, price}]}], "listings": [listing_json + {"soldQty", "earned"}], "earnedTotal": int}`
- `resale.listing_json(db, listings, viewer_id) -> list[dict]`: `{id, tier:{id,name,color}, allowPartial, qty (còn bán), soldQty, seats:[{code,row,num}], showId, start, price, originalPrice, discountPct, status, mine}`
- `def _after_lock() -> None: pass` (móc cho test tranh chấp, như các service khác)
- Routes: `GET /api/resale/mine`, `POST /api/resale/listings` (201 `{listing}`), `DELETE /api/resale/listings/{id}` (200 `{listing}`), body `{ticketCodes, price, allowPartial}`.

- [ ] **Step 1: Test** (dùng `make_customer`, `insert_order` trong `tests/booking_helpers.py`):
  `test_list_own_tickets_ok` (201, mã `^RSL\d{9}$`, vé hiện `listed`); `test_price_above_face_400` (lỗi đúng câu Global Constraints); `test_price_below_min_400`; `test_not_my_ticket_400`; `test_checked_in_ticket_400`; `test_mixed_tiers_400` ("Các vé trong một tin phải cùng suất và cùng hạng vé"); `test_more_than_10_400`; `test_ticket_already_listed_409`; `test_show_started_400`; `test_cancel_listing_frees_tickets` (gỡ → có thể đăng lại); `test_cancel_other_users_listing_404`; `test_mine_lists_eligible_and_earned`; `test_relist_bought_ticket_cap_is_face_price` (viết ở R3 khi có mua, đánh dấu skip tới R3).
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt service + router + controller (controller commit/rollback như `orders_controller.create`).
- [ ] **Step 4:** Chạy → PASS.

### Task R3: Mua tin (transaction + tranh chấp)

**Files:**
- Modify: `backend/app/services/resale.py`, `backend/app/routers/resale.py`, `backend/app/controllers/resale_controller.py`
- Test: `backend/tests/test_api_resale_buy.py`, `backend/tests/test_resale_concurrency.py`

**Interfaces — Consumes:** `booking.new_order_id`, `booking._new_ticket_codes`, `booking.orders_json`, kiểm tra người nhận/phương thức giống `booking.create_order` (tách hàm `booking.validate_buyer(body) -> tuple[name, email, phone, method]` và dùng lại ở cả hai). **Produces:**
- `resale.buy(db, user, listing_id: str, qty: int | None, ticket_codes: list[str] | None, method, buyer) -> Order`
- Route `POST /api/resale/listings/{id}/buy` body `{qty?, ticketCodes?, method, buyer}` → 201 `{order}` (orders_json).

Thứ tự trong `buy`: khoá tin `FOR UPDATE` → `_after_lock()` → kiểm tra (tin `listed`, suất chưa bắt đầu, không phải người bán → 400 "Không thể mua tin của chính bạn", mua cả tin khi `allow_partial=false` → 400 "Tin này chỉ bán cả {n} vé") → `UPDATE … WHERE status='listed' AND ticket_code = ANY(:codes) RETURNING` (thiếu → 409) → tạo Order(kind='resale', subtotal=total=price×n, discount 0) + OrderItem(price=listing.price) + vé mới (cùng tier/seat, `price` = giá gốc vé cũ) → vé cũ `transferred_at=now()` → `seat_holds.order_id` → đơn mới → dòng tin `sold` + buyer_order_id + new_ticket_code → tin hết vé `status='sold', closed_at=now()`.

- [ ] **Step 1: Test** `test_buy_whole_listing` (đơn kind resale, vé mã mới, vé cũ transferred, tier_stock không đổi); `test_buy_partial_qty`; `test_buy_partial_specific_seats` (seat_holds.order_id đổi); `test_partial_not_allowed_400`; `test_buy_own_listing_400`; `test_buy_cancelled_listing_409`; `test_relist_bought_ticket_cap_is_face_price` (bỏ skip).
- [ ] **Step 2: Test tranh chấp** (`tests/concurrency.race`, module=`app.services.resale`): (1) hai người mua cùng 1 vé cuối → một 201, một 409; (2) người bán gỡ tin vs người mua → đúng một bên thành công, không dòng nào vừa cancelled vừa sold; (3) đăng cùng một vé ở hai tin cùng lúc → một 201, một 409 (unique index).
- [ ] **Step 3:** Chạy → FAIL. **Step 4:** Cài đặt. **Step 5:** Chạy → PASS.

### Task R4: Danh sách công khai, số vé bán lại, Vé của tôi, soát vé

**Files:**
- Modify: `backend/app/services/resale.py` (`event_listings`), `backend/app/routers/catalog.py` + `catalog_controller.py`, `backend/app/services/catalog.py` (resaleCount thật), `backend/app/services/booking.py:orders_json`, `backend/app/services/checkin.py`, `database/docs/hieu-nang.md`
- Test: `backend/tests/test_api_resale_browse.py`, `backend/tests/test_api_checkin.py`, `backend/tests/test_api_orders_list.py`

**Produces:**
- `resale.event_listings(db, slug, show, tier, sort, partial, viewer_id) -> dict` = `{event:{slug,title,posterUrl,venue,address,city,start,startTime,endTime}, shows:[{id,start,startTime}], tiers:[{id,name,color}], listings:[listing_json…]}`; chỉ tin `listed` có vé `listed`, suất chưa bắt đầu; `sort` ∈ `price_asc` (mặc định) | `price_desc` | `newest`; `partial=1` → chỉ tin cho mua lẻ.
- `GET /api/events/{slug}/resale` (công khai, đọc user nếu có cookie để set `mine`).
- `resale.resale_counts(db, event_ids) -> dict[int, int]` dùng cho `resaleCount` ở chi tiết + danh sách sự kiện.
- `orders_json`: đơn thêm `"kind"`; mỗi vé thêm `"transferredAt"` và `"resale": {"status": "listed", "listingId", "price"} | None`.
- `checkin.check_in`: vé `transferred_at` → 409 "Vé đã chuyển nhượng cho người khác"; vé trong tin `listed` (suất chưa bắt đầu) → 409 "Vé đang được đăng bán lại"; đếm progress chỉ vé `transferred_at IS NULL`.

- [ ] **Step 1: Test** browse: lọc suất / hạng / partial, 3 kiểu sắp xếp, `originalPrice` + `discountPct` (2.200.000 / 2.500.000 → 12), tin hết hạn không hiện, `mine=true` cho người bán; `resaleCount` chi tiết sự kiện = số vé listed; orders list có `resale.status='listed'`; `test_checkin_rejects_listed_ticket`, `test_checkin_rejects_transferred_ticket`, `test_checkin_accepts_new_resale_ticket`.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt → **Step 4:** PASS.
- [ ] **Step 5:** Chạy EXPLAIN ANALYZE truy vấn danh sách trên `ticketnhip_large` (nếu có tin) hoặc dev DB, ghi mục "Bán lại" vào `database/docs/hieu-nang.md` (index `ix_resale_listings_browse` được dùng).

### Task R5: Báo cáo không tính bán lại + huỷ sự kiện

**Files:**
- Modify: `backend/app/services/manage.py`, `org_reports.py`, `org_orders.py`, `org_events.py`, `withdrawals.py`, `stock.py` (nếu đếm vé), `checkin.py`, `backend/sql/queries/*.sql` (8 file), view trong `database/schema.sql` nếu có tính doanh thu, `backend/app/perf_bench.py`
- Test: `backend/tests/test_resale_reports.py`

Cách làm: grep `Order.status`, `status = 'paid'`, `orders o` trong các file trên; mọi tổng tiền / đếm đơn / khách thêm `kind = 'primary'`; mọi đếm vé thêm `transferred_at IS NULL`. Sổ đơn ban tổ chức (`org_orders`) liệt kê cả đơn resale với `"kind"` để giao diện gắn nhãn "Bán lại", nhưng tổng tiền ở đầu sổ chỉ cộng primary. Huỷ sự kiện (`org_events` cancel + admin cancel): mọi tin `listed` của sự kiện → `cancelled` (cả dòng vé), đơn resale `paid` → `refunded` như đơn thường.

- [ ] **Step 1: Test** `test_reports_unchanged_after_resale`: chụp số liệu (organizer stats, report theo kỳ, tier sell-through, top customers, withdrawal balance, admin overview, check-in progress total) → bán lại 2 vé → chụp lại → bằng nhau (riêng check-in total không đổi vì vé cũ bị loại, vé mới được tính). `test_cancel_event_closes_listings_and_refunds_resale`.
- [ ] **Step 2:** FAIL → **Step 3:** sửa → **Step 4:** chạy toàn bộ pytest PASS.

### Task R6: Dữ liệu demo, tài liệu, Postman

**Files:**
- Modify: `backend/app/seed.py` (`--demo`: tạo 6–10 tin từ đơn khach1..5 qua `resale.create_listing`, giá 85–100% giá gốc, trộn mua lẻ / không; bán 1 tin cho khách khác qua `resale.buy`), `docs/FRONTEND_FEATURES_GUIDE.md` (mục "Bán lại vé": 5 API, JSON, lỗi, trạng thái giao diện loading/empty/error/409), Postman collection (theo `tests/test_postman_collection.py`), `database/schema.sql` (export lại sau khi dev DB lên 0016 — **hỏi người dùng trước khi upgrade dev DB**), ERD nếu script tự sinh.
- Test: `backend/tests/test_seed.py` (demo có ≥1 tin listed, giá ≤ gốc), `test_postman_collection.py` PASS.

- [ ] Step 1 test → Step 2 cài → Step 3 PASS.

### Task R7: Frontend — trang người bán `/ban-lai-ve`

**Files:**
- Create: `frontend/src/hooks/useResale.js`, `frontend/src/pages/Resale/SellerResalePage.jsx`, `frontend/src/components/resale/ResaleListingCard.jsx`, `frontend/src/pages/Resale/SellerResalePage.test.jsx`
- Modify: `frontend/src/constants/navigation.js` (`mainNav` = `[{label:'Bán lại vé', href:'/ban-lai-ve'}, {label:'Tạo sự kiện',…}, {label:'Vé của tôi',…}]`; `moreNav` bỏ mục `/#ban-lai-ve`), `frontend/src/routes/AppRoutes.jsx`

**Produces:**
- `useResaleMine()` → `{data, loading, error, reload, createListing({ticketCodes, price, allowPartial}), cancelListing(id)}`
- `useEventResale(slug, filters)` → `{data, loading, error, reload, buy(listingId, body)}` (dùng ở R8)
- `<ResaleListingCard listing onBuy? mine? />` — thẻ tối theo mẫu: chấm màu + tên khu (tối đa 2 dòng, không cắt "…"), nhãn "Mua lẻ" / "Mua cả tin", mã RSL, số lượng, ghế `A-1, A-2`, suất, giá mỗi vé, giá gốc gạch ngang + "−12%" (bằng gốc → "bằng giá gốc"), nút "Mua" hoặc "Tin của bạn".

Trang: LoginGate khi chưa đăng nhập; mục "Vé có thể bán lại" (nhóm sự kiện → suất → hạng, tick vé, ô giá gợi ý = giá gốc, chặn ngay khi > gốc với câu báo giống API, công tắc "Cho mua lẻ", nút "Đăng bán"); "Tin đang bán" (thẻ + "Gỡ tin"); "Đã bán" (+ tiền nhận); tổng "Đã nhận từ bán lại".

- [ ] **Step 1: Test** (mock `api` như các test trang khác): link "Bán lại vé" đứng trước "Tạo sự kiện" trong header; nhập giá > gốc → nút Đăng bán khoá + câu báo; đăng bán gọi POST đúng body; gỡ tin gọi DELETE; 409 hiện toast lỗi.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt → **Step 4:** PASS.

### Task R8: Frontend — trang bán lại của sự kiện + mục trên thanh danh mục

**Files:**
- Create: `frontend/src/pages/Resale/EventResalePage.jsx`, `frontend/src/components/resale/ResaleBuyDialog.jsx`, `frontend/src/pages/Resale/EventResalePage.test.jsx`
- Modify: `frontend/src/components/layout/header/CategoryBar.jsx` (+ prop/route detection), `frontend/src/routes/AppRoutes.jsx` (`/su-kien/:slug/ban-lai`), `frontend/src/pages/Event/EventPage.jsx` + `components/event/EventHero.jsx` (ô "N vé đang bán lại" → Link tới trang mới), `frontend/src/pages/Home/HomePage.jsx` (bỏ `ResaleMarket`), xoá `components/sections/ResaleMarket.jsx`, `components/cards/ResaleCard.jsx`, `toResaleCard` trong `utils/cards.js` + test/fixture liên quan.

Thanh danh mục: khi `pathname` khớp `^/su-kien/([^/]+)(/ban-lai)?$` thêm pill cuối "Vé bán lại" (kèm số nếu `resaleCount > 0`, active khi đang ở `/ban-lai`) → `/su-kien/:slug/ban-lai`; nơi khác không hiện.

Trang: thẻ sự kiện kiểu vé xé (poster phải, nhãn "Bán lại vé", tên, giờ, địa điểm) → thanh "Danh sách vé bán lại" + chọn suất + bộ lọc (khu, chỉ mua lẻ, sắp xếp) → lưới `ResaleListingCard` (4 cột ≥xl, 2 cột sm, 1 cột điện thoại) trên nền tối → trống: câu báo + nút "Mua vé thường" nếu sự kiện còn bán. "Mua" → `ResaleBuyDialog` (số lượng hoặc tick ghế khi mua lẻ, tổng tiền) → bước thanh toán dùng lại `PaymentStep` (không ô mã giảm giá) → hoàn tất dùng lại `ETicket`. 409 → toast "Vé vừa được người khác mua" + reload.

- [ ] **Step 1: Test**: pill "Vé bán lại" có ở `/su-kien/x`, không có ở `/`; lọc/sắp xếp gửi đúng query; thẻ hiện giá gốc gạch + "−12%"; mua lẻ chọn 1 trong 2 vé → POST `{qty:1,…}`; mua ghế → `{ticketCodes:[…]}`; 409 → reload; trang chủ không còn "Bán lại vé".
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt → **Step 4:** PASS.

### Task R9: Frontend — Vé của tôi

**Files:** Modify `frontend/src/pages/MyTickets/MyTicketsPage.jsx` (+ `components/booking/ETicket.jsx` nếu QR vẽ ở đó); Test `MyTicketsPage.test.jsx`.

Vé `resale.status='listed'` → ẩn QR, nhãn "Đang bán lại · RSL…", link "Quản lý tin" → `/ban-lai-ve`; vé `transferredAt` → ẩn QR, nhãn "Đã bán lại"; đơn `kind='resale'` → nhãn "Mua lại".

- [ ] Step 1 test (3 trạng thái) → Step 2 FAIL → Step 3 cài → Step 4 PASS.

### Task Z: Kiểm tra cuối

- [ ] Toàn bộ pytest PASS (con số mới), `npx vitest run` PASS, `npx vite build` OK.
- [ ] Hỏi người dùng rồi mới `alembic upgrade head` dev DB (0015 → 0016), `python -m app.seed --demo`-phần bán lại (chỉ thêm tin, không reset), export `database/schema.sql`; khởi động lại backend :8001.
- [ ] Cập nhật memory + báo cáo người dùng (link trang thử, tài khoản demo).
