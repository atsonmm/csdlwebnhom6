# Wizard tạo sự kiện 4 bước — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BTC tạo / sửa sự kiện qua wizard 4 bước (Thông tin → Thời gian & Vé → Cài đặt → Nhận tiền); mọi trường được lưu trong PostgreSQL, ảnh upload thật.

**Architecture:** Migration 0009 thêm cột vào `events` và `organizers`; `manage.validate_event_form` nhận thêm trường và dùng chung cho POST / PATCH; endpoint multipart `POST /api/organizer/upload` lưu file vào `settings.upload_dir`, phục vụ ở `/api/uploads`. Frontend tách wizard ra `pages/Organizer/create/`, hàm thuần `payload.js` chuyển state ↔ JSON API.

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 18, pytest · React 19, Vite, Tailwind v4, Vitest.

**Spec:** `docs/specs/2026-11-09-event-wizard-design.md`

## Global Constraints

- TUYỆT ĐỐI KHÔNG `git add` / `git commit` — bỏ mọi bước commit; thay bằng "chạy test".
- Chạy Python: `PATH="/c/Program Files/PostgreSQL/18/bin:$PATH" PSYCOPG_IMPL=python backend/.venv/Scripts/python.exe …` (Smart App Control chặn DLL).
- Lỗi API luôn `{"error": "<câu tiếng Việt>"}`; câu lỗi copy đúng từ spec.
- Ảnh: ≤ 2 MB (`2 * 1024 * 1024`), JPEG / PNG / WebP theo byte đầu; URL hợp lệ khớp `^/api/uploads/[0-9a-f]{32}\.(jpg|png|webp)$`.
- `maxPerOrder` 1–20, mặc định 6 (`TIER_MAX_PER_ORDER`); `terms` ≤ 4000 ký tự; tài khoản 6–20 chữ số; tên ngân hàng / chủ TK 2–60; chi nhánh ≤ 60.
- Phong cách UI: viền đen 2px, `shadow-hard*`, `bg-mustard` / `bg-tomato`, nhãn `font-mono` viết hoa.
- Ghi file trong thư mục "Tài liệu" (NFD) qua `cp` / script với glob `Ta*`, không gõ đường dẫn NFC.

## Review Focus

- Upload file giả đuôi `.jpg` nhưng nội dung là HTML/SVG → phải 400 (không phục vụ nội dung do người dùng điều khiển dưới domain sàn). → Task 2 `test_upload_rejects_disguised_html`.
- `posterUrl` là URL ngoài / `javascript:` / đường dẫn `../` → 400, không lưu. → Task 3 `test_rejects_foreign_image_url`.
- Sửa sự kiện đã duyệt mà đổi Online ⇄ Offline → 409 (người mua đã dựa vào địa điểm). → Task 3 `test_limited_cannot_toggle_online`.
- `saleEnd` trước giờ mở bán hoặc sau giờ diễn → 400; khách đặt sau giờ đóng bán → 409. → Task 3 + Task 4.
- Đi qua wizard rồi quay lại bước 1 → dữ liệu bước 2–4 vẫn còn, ảnh đã upload không mất. → Task 7 `keeps data when going back`.

---

### Task 1: Migration 0009 + model

**Files:**
- Create: `backend/alembic/versions/0009_event_wizard.py`
- Modify: `backend/app/models/catalog.py` (Event), `backend/app/models/users.py` (Organizer)
- Test: `backend/tests/test_migrations.py` (đã có `test_models_match_migrations`), mới `backend/tests/test_event_wizard_schema.py`

**Interfaces:** Produces `Event.poster_url: str|None`, `Event.banner_url: str|None`, `Event.is_online: bool`, `Event.terms_and_conditions: str|None`, `Event.ticket_sale_end_at: datetime|None`; `Organizer.bank_name|bank_account_number|bank_account_holder|bank_branch: str|None`; CHECK `ck_events_sale_window`, `ck_organizers_bank_account`.

- [ ] Step 1: Test `test_sale_window_check` (INSERT/UPDATE event với `ticket_sale_end_at <= sale_start` → IntegrityError) và `test_bank_account_check` (`bank_account_number='12ab'` → IntegrityError).
- [ ] Step 2: Chạy → FAIL (cột chưa có).
- [ ] Step 3: Viết migration (revision "0009", down_revision "0008"; downgrade xoá CHECK rồi cột) + cột model.
- [ ] Step 4: `pytest tests/test_migrations.py tests/test_event_wizard_schema.py` → PASS.
- [ ] Step 5: `alembic upgrade head` trên CSDL dev (đang có dữ liệu) → `alembic current` = 0009.

### Task 2: Upload ảnh

**Files:**
- Create: `backend/app/services/uploads.py`, `backend/tests/test_api_upload.py`
- Modify: `backend/app/config/settings.py` (`upload_dir: Path = BACKEND_DIR.parent / ".data" / "uploads"`), `backend/app/middlewares/request_guard.py` (miễn `/api/organizer/upload`: chỉ kiểm Content-Length ≤ 2 MB + 64 KB), `backend/app/routers/organizer.py` + `controllers/organizer_controller.py`, `backend/app/main.py` (mount `StaticFiles(directory=settings.upload_dir, check_dir=False)` ở `/api/uploads`, tạo thư mục khi khởi động), `backend/tests/conftest.py` (upload_dir → tmp_path)

**Interfaces:** Produces `uploads.save_image(data: bytes) -> str` (trả URL `/api/uploads/<hex>.<ext>`), `uploads.URL_RE` (regex Global Constraints), `POST /api/organizer/upload?kind=poster|banner` → 201 `{"url"}`.

- [ ] Step 1: Tests: `test_upload_png_returns_url_and_file_served` (201, GET url → 200 cùng byte), `test_upload_rejects_disguised_html` (400 `Chỉ nhận ảnh JPG, PNG hoặc WebP`), `test_upload_too_big_413` (`Ảnh tối đa 2 MB`), `test_upload_missing_file_400` (`Thiếu tệp ảnh`), `test_upload_bad_kind_400` (`Loại ảnh không hợp lệ`), `test_upload_requires_organizer` (khách → 403), `test_other_posts_still_json_only` (POST /api/orders multipart → 415).
- [ ] Step 2: Chạy → FAIL.
- [ ] Step 3: Cài đặt; chữ ký: JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF????WEBP`.
- [ ] Step 4: `pytest tests/test_api_upload.py` → PASS.

### Task 3: Form sự kiện nhận trường mới (POST + PATCH + đọc lại)

**Files:**
- Modify: `backend/app/schemas/manage.py` (OrgEventIn: `posterUrl, bannerUrl, isOnline, terms, saleEnd, payout: Any`), `backend/app/services/manage.py` (`validate_event_form`, `_validated_tiers` nhận `maxPerOrder`, `create_org_event`, `event_form`, `organizer_me` → `organizer.payout`), `backend/app/services/org_events.py` (`_full_edit`, `_limited_edit`)
- Test: mới `backend/tests/test_api_event_wizard.py`

**Interfaces:**
- Consumes: `uploads.URL_RE`.
- Produces: `validate_event_form` trả thêm khoá `poster_url, banner_url, is_online, terms, sale_end, payout (dict|None)`; `event_form()` trả thêm `posterUrl, bannerUrl, isOnline, terms, saleEnd ("YYYY-MM-DDTHH:mm"|"")`, `tiers[*].maxPerOrder`; `GET /organizer/me` → `organizer.payout = {bankName, accountNumber, accountHolder, branch} | null`; helper `manage.apply_payout(db, user_id, payout)`.

- [ ] Step 1: Tests:
  - `test_create_with_all_wizard_fields_roundtrip` (POST đủ trường → GET /organizer/events/{id} `form` trả lại y nguyên; `tiers[0].maxPerOrder == 4`; /organizer/me `payout` khớp)
  - `test_rejects_foreign_image_url` (param: `https://evil.vn/a.jpg`, `javascript:alert(1)`, `/api/uploads/../x.jpg` → 400 `Ảnh không hợp lệ`)
  - `test_sale_end_validation` (trước mở bán → 400 `Giờ đóng bán phải sau giờ mở bán`; sau giờ diễn → 400 `Giờ đóng bán không được muộn hơn giờ diễn`)
  - `test_max_per_order_range` (0, 21 → 400 `Loại vé “X”: tối đa mỗi đơn từ 1 đến 20`)
  - `test_payout_validation` (STK `12ab` → 400 `Số tài khoản chỉ gồm 6–20 chữ số`; thiếu tên NH → 400 `Vui lòng nhập tên ngân hàng`)
  - `test_terms_too_long` (4001 → 400 `Điều khoản tối đa 4000 ký tự`)
  - `test_online_event_defaults_city` (`isOnline: true`, city "" → lưu city "Online")
  - `test_limited_can_change_media_terms_maxperorder` và `test_limited_cannot_toggle_online` (409 `Sự kiện đã duyệt không thể đổi hình thức Online / Offline`)
  - `test_old_payload_still_works` (body cũ không có trường mới → 201, `isOnline` false, ảnh null)
- [ ] Step 2: Chạy → FAIL.
- [ ] Step 3: Cài đặt. Online: city rỗng → "Online"; venue vẫn bắt buộc (tên nền tảng). saleEnd: parse như `parse_sale_start`; phải > max(sale_start, now) khi tạo / khi đổi; ≤ show_start.
- [ ] Step 4: `pytest tests/test_api_event_wizard.py tests/test_api_org_events*.py tests/test_api_manage*.py` → PASS.

### Task 4: Công khai trường mới + chặn đặt sau giờ đóng bán

**Files:**
- Modify: `backend/app/schemas/catalog.py` (EventDetail: `poster_url, banner_url: str|None`, `is_online: bool`, `terms: str|None`, `sale_ends_at: str|None`), `backend/app/services/catalog.py` (`build_event_detail`), `backend/app/services/booking.py` (`create_order`: sau `ticket_sale_end_at` → 409 `Đã hết thời gian bán vé`)
- Test: mới `backend/tests/test_api_event_wizard_public.py`

- [ ] Step 1: Tests `test_public_detail_has_wizard_fields`, `test_booking_after_sale_end_409` (đặt `ticket_sale_end_at` = now − 1 phút bằng UPDATE → POST /orders 409).
- [ ] Step 2: FAIL → Step 3 cài đặt → Step 4 chạy TOÀN BỘ pytest → 0 failed.

### Task 5: Docker + tài liệu backend

**Files:** `docker-compose.yml` (backend: `UPLOAD_DIR: /data/uploads`, volume `./.data/uploads:/data/uploads`), `.env.example`, `docs/FRONTEND_FEATURES_GUIDE.md` (mục mới 2.6 hợp đồng API), `database/schema.sql` (xuất lại bằng pg_dump --schema-only như cũ).

- [ ] Step 1: Sửa file; `docker compose config` hợp lệ.

### Task 6: Frontend — `upload()` + `payload.js`

**Files:**
- Modify: `frontend/src/services/api.js` (`upload(path, file) -> Promise<data>` dùng FormData, lỗi như `api`)
- Create: `frontend/src/pages/Organizer/create/payload.js`, `payload.test.js`

**Interfaces:** Produces
- `emptyDraft() -> Draft`
- `draftFromForm(form, payout) -> Draft` (form = `detail.form` của API)
- `buildPayload(draft) -> object` (body POST/PATCH; layout list → `tiers` có `maxPerOrder`, sơ đồ → `mapId, prices` và `tiers: []`; `payout` chỉ gửi khi đủ)
- `validateStep(step: 0..3, draft, ctx) -> { [field]: message }`
- Draft = `{ posterUrl, bannerUrl, title, category, isOnline, city, venue, address, description, date, startTime, endTime, seating: {layout, mapId, prices}, tiers: [{id?, name, price, quantity, maxPerOrder, perks, sold?}], saleStart, saleEnd, terms, payout: {bankName, accountNumber, accountHolder, branch} }`

- [ ] Step 1: Tests: roundtrip `buildPayload(draftFromForm(form))` giữ đủ khoá; số tiền "2.500.000" → 2500000; online → city "Online"; validateStep(0) báo thiếu tên / mô tả < 20; validateStep(1) báo thiếu giá nhóm sơ đồ; validateStep(3) STK sai.
- [ ] Step 2: FAIL → Step 3 cài đặt → Step 4 `npx vitest run src/pages/Organizer/create` PASS.

### Task 7: Frontend — wizard 4 bước thay `CreateEventForm`

**Files:**
- Create trong `frontend/src/pages/Organizer/create/`: `EventWizard.jsx` (props `{ eventId?, initial?, mode='full', canEditSaleStart=true, payout, onDone, onCancel }`), `Stepper.jsx`, `ImageDrop.jsx` (kéo-thả / chọn, preview, gọi `upload('/organizer/upload?kind=…')`), `StepInfo.jsx`, `StepTickets.jsx` (dùng `MapPricing`; thẻ hạng vé + "Tạo loại vé mới", tối đa 8), `StepSettings.jsx`, `StepPayout.jsx`, `EventWizard.test.jsx`
- Modify: `frontend/src/pages/Organizer/OrganizerDashboard.jsx` (bỏ `CreateEventForm`, dùng `EventWizard` cho `create` / `edit`), `OrganizerDashboard.test.jsx` (sửa test tạo / sửa theo wizard)

- [ ] Step 1: Tests `EventWizard.test.jsx`: đi đủ 4 bước → `api('/organizer/events', {method:'POST', body})` với body đúng; "Tiếp tục" ở bước 1 khi thiếu tên → hiện lỗi, không sang bước; `keeps data when going back`; sửa (limited) khoá tên / Online; upload gọi `upload` và hiện preview.
- [ ] Step 2: FAIL → Step 3 cài đặt → Step 4 `npx vitest run` toàn bộ PASS.

### Task 8: Hiện lại ở trang khách + hộp rút tiền; kiểm tra cuối

**Files:** `frontend/src/components/event/EventHero.jsx` (banner nếu có), `frontend/src/components/event/EventSections.jsx` (mục "Điều khoản" nếu có `terms`; "Online" thay địa chỉ), `frontend/src/pages/Organizer/components/WithdrawalsView.jsx` (`WithdrawDialog` nhận `defaults` = payout), `OrganizerDashboard.jsx` truyền `data.organizer.payout`.

- [ ] Step 1: Test `EventPage.test.jsx` thêm `shows banner and terms when present`; `WithdrawalsView.test.jsx` thêm `prefills saved bank`.
- [ ] Step 2: FAIL → cài đặt → PASS.
- [ ] Step 3: Kiểm tra cuối: toàn bộ pytest (0 failed), `npx vitest run`, `npm run build`, khởi động lại backend dev (:8001), build lại image Docker + `docker compose up -d`.
