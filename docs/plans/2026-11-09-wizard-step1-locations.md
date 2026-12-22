# Wizard bước 1 (Tỉnh/Phường CSDL, logo BTC, mẫu mô tả) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bước 1 wizard có Tỉnh/Phường chọn từ CSDL, số nhà riêng, khối Ban tổ chức có logo, mẫu mô tả.
**Architecture:** Migration 0010 nạp 2 bảng địa giới từ bản chụp JSON; form sự kiện suy ra `city` / `address` từ mã; hồ sơ BTC nhận logo; frontend tải danh sách qua 2 API công khai.
**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 18, pytest · React 19, Vitest.
**Spec:** `docs/specs/2026-11-09-wizard-step1-locations-design.md`

## Global Constraints
- KHÔNG `git add` / `git commit` (bỏ mọi bước commit).
- Python: `PATH="/c/Program Files/PostgreSQL/18/bin:$PATH" PSYCOPG_IMPL=python backend/.venv/Scripts/python.exe`.
- Câu lỗi copy đúng từ spec; `short_name` Hồ Chí Minh = `TP.HCM`.
- File tiếng Việt dài: ghi qua scratchpad rồi `cp` (heredoc Bash làm hỏng chuỗi).

## Review Focus
- Phường của tỉnh khác (mã hợp lệ nhưng sai tỉnh) → 400, và CSDL cũng chặn (FK ghép). → Task 1 `test_ward_of_other_province_rejected_by_fk`, Task 3 `test_ward_not_in_province_400`.
- Sửa sự kiện cũ (city chữ, không có provinceCode) ở mức limited → vẫn lưu được. → Task 3 `test_legacy_event_without_province_still_editable`.
- Mẫu mô tả gửi nguyên (còn `[…]`) → chặn ở giao diện. → Task 4 `validateStep` test.
- Đổi tỉnh ở frontend → phường cũ bị xoá (không gửi phường tỉnh khác). → Task 5 test.
- Online → không gửi / không lưu tỉnh phường. → Task 3 `test_online_clears_location`.

---

### Task 1: Bản chụp địa giới + migration 0010 + model
**Files:** Create `backend/seed/locations_2025.json`, `backend/alembic/versions/0010_locations_logo.py`, `backend/app/models/locations.py` (Province, Ward), `backend/tests/test_locations_schema.py`; Modify `backend/app/models/__init__.py`, `catalog.py` (Event), `users.py` (Organizer).
- [ ] Test: `test_seeded_counts` (34 / 3321, `short_name` của mã 79 = "TP.HCM", mã 1 = "Hà Nội"), `test_ward_of_other_province_rejected_by_fk`, `test_ward_needs_province_check`, `test_models_match_migrations` (có sẵn).
- [ ] FAIL → migration + model → PASS; `alembic upgrade head` CSDL dev.

### Task 2: API địa giới
**Files:** Create `backend/app/services/locations.py` (`provinces(db) -> list[dict]`, `wards(db, code:str) -> list[dict]`, `resolve(db, province_code, ward_code) -> (Province, Ward|None)`), `backend/app/routers/locations.py`, `backend/tests/test_api_locations.py`; Modify `main.py`.
- [ ] Test: danh sách 34, sắp theo tên, có `shortName`; phường của Hà Nội (mã 1) chứa "Phường Ba Đình"; mã sai ("abc", "99") → 404 `Không tìm thấy tỉnh / thành phố`.
- [ ] FAIL → cài → PASS.

### Task 3: Form sự kiện + hồ sơ BTC + logo
**Files:** Modify `schemas/manage.py` (OrgEventIn: `provinceCode, wardCode, street, organizer`; `OrganizerProfileIn`), `services/manage.py` (validate, create, event_form, organizer_me, `validated_organizer`, `apply_organizer`), `services/org_events.py`, `services/uploads.py` (KINDS + "logo"), `services/catalog.py` + `schemas/catalog.py` (OrganizerOut.logo_url), `routers/manage.py` + controller (`PATCH /organizer/profile`); Test `backend/tests/test_api_event_location.py`.
- [ ] Tests: `test_create_with_province_ward_street` (city "Hà Nội", address "12 Tràng Tiền, Phường Hoàn Kiếm", form trả mã), `test_bad_province_400`, `test_ward_not_in_province_400`, `test_street_required_with_province`, `test_online_clears_location`, `test_legacy_event_without_province_still_editable`, `test_limited_can_change_ward_street`, `test_organizer_block_saved_and_public_logo`, `test_profile_patch_and_validation`, `test_upload_logo_kind`.
- [ ] FAIL → cài → PASS → toàn bộ pytest xanh.

### Task 4: Frontend dữ liệu (hook + payload)
**Files:** Create `frontend/src/hooks/useLocations.js`; Modify `pages/Organizer/create/payload.js` (+ `DESCRIPTION_TEMPLATE`), `payload.test.js`.
- [ ] Tests: payload có tỉnh → `provinceCode/wardCode/street`, không `city`; sự kiện cũ không tỉnh → `city/address`; `organizer` gửi khi có tên; validateStep(0): thiếu tỉnh, thiếu số nhà, mô tả còn `[` của mẫu, tên BTC thiếu, thông tin BTC > 500.
- [ ] FAIL → cài → PASS.

### Task 5: Frontend bước 1 + trang sự kiện
**Files:** Modify `create/StepInfo.jsx`, `create/EventWizard.jsx` (nhận `organizer`), `OrganizerDashboard.jsx` (truyền `data.organizer`), `components/event/EventSections.jsx` (logo), tests `EventWizard.test.jsx`, `OrganizerDashboard.test.jsx`, `EventPage.test.jsx`.
- [ ] Tests: chọn tỉnh → tải phường → POST có mã; đổi tỉnh xoá phường; "Dùng mẫu" điền mẫu + "Hoàn tác"; upload logo `kind=logo`; trang sự kiện hiện logo.
- [ ] FAIL → cài → PASS; `npx vitest run`, `npm run build`.

### Task 6: Tài liệu + Docker + kiểm tra cuối
- [ ] Guide mục 2.7, `database/schema.sql`, `database/README.md` (0001…0010); toàn bộ pytest, vitest, build; khởi động lại backend dev, build lại Docker.
