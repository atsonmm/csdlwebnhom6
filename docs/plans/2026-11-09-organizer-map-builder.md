# BTC tự tạo sơ đồ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BTC khai báo hạng giá + khu / khu ghế, máy chủ sinh sơ đồ; 5 sơ đồ cũ thành mẫu.
**Architecture:** `map_builder.py` (thuần: validate spec → hình vẽ) + `org_maps.py` (lưu / khoá / nhân bản / quyền) + router; frontend `MapBuilder.jsx` + `MapPricing` đọc `maps` / `templates`.
**Tech Stack:** FastAPI, SQLAlchemy, Alembic, pytest · React, Vitest.
**Spec:** `docs/specs/2026-11-09-organizer-map-builder-design.md`

## Global Constraints
- KHÔNG `git add` / `commit`. Python chạy với `PATH=…PostgreSQL/18/bin PSYCOPG_IMPL=python`. File tiếng Việt dài: Write vào scratchpad rồi `cp`.
- Câu lỗi copy đúng từ spec. JSON sơ đồ sinh ra phải đúng dạng `catalog.get_map`.

## Review Focus
- Sửa / xoá sơ đồ đang có sự kiện dùng → 409, không mất ghế đã bán. → Task 2 `test_locked_map_put_delete_409`.
- BTC A dùng / sửa sơ đồ của BTC B → 404 / 400. → Task 2 `test_other_organizer_map_404`, Task 3 `test_cannot_use_other_or_template_map`.
- Sự kiện cũ dùng mẫu vẫn sửa được. → Task 3 `test_legacy_template_event_still_editable`.
- Sơ đồ ghế 2.001 ghế → 400 dù từng khu hợp lệ. → Task 1 `test_seat_total_limit`.
- Khách đặt ghế trên sơ đồ tự tạo → đúng mã ghế, chặn trùng. → Task 3 `test_booking_on_built_seat_map`.

---
### Task 1: `map_builder.py` (thuần) — validate spec + sinh hình vẽ
Files: Create `backend/app/services/map_builder.py` (`validate_spec(raw) -> dict`, `build(spec) -> Built` gồm `view_box, decor, groups, zones | seats`), `backend/tests/test_map_builder.py`.
- [ ] Tests: zones ≤ 4 / hàng, hạng mới xuống hàng, sân khấu trên cùng, ink theo màu; seats hàng A…, số ghế, mã `K1-A1`, nhãn hàng 2 bên; mọi câu lỗi giới hạn; tổng 2.000 ghế.
- [ ] FAIL → cài → PASS.

### Task 2: Migration 0012 + API sơ đồ của BTC
Files: Create `alembic/versions/0012_organizer_maps.py`, `backend/tests/test_api_venue_maps_builder.py`; Modify `models/catalog.py` (VenueMap), `services/org_maps.py` (`list_for(db, org_id)`, `save(db, org_id, spec, map_id=None)`, `delete`, `duplicate`, `clone_map(db, src_id, org_id, name=None)`), `routers/organizer.py`, `controllers/organizer_controller.py`, `schemas/organizer.py`.
- [ ] Tests: list (maps / templates / locked / events), preview không ghi CSDL, create → `/api/maps/{id}` trả hình vẽ, PUT đổi được khi chưa dùng, 409 khi đã dùng, DELETE, duplicate, 404 sơ đồ người khác, 403 khách; migration khớp model.
- [ ] FAIL → cài → PASS; `alembic upgrade head` dev.

### Task 3: Sự kiện chỉ dùng sơ đồ của mình + sửa test cũ
Files: Modify `services/org_maps.py` (`tiers_for_map(..., organizer_id, current_map_id)`), `services/manage.py`, `services/org_events.py`; tests `test_api_org_maps.py`, `test_api_org_edit_maps.py`, `test_api_admin_preview.py` (dùng `clone_map` cho BTC thử), mới trong `test_api_venue_maps_builder.py`.
- [ ] Tests: `test_cannot_use_other_or_template_map`, `test_legacy_template_event_still_editable`, `test_booking_on_built_seat_map`.
- [ ] FAIL → cài → toàn bộ pytest xanh.

### Task 4: Frontend — MapBuilder + bước 2
Files: Create `frontend/src/pages/Organizer/create/MapBuilder.jsx`, `MapBuilder.test.jsx`; Modify `components/MapPricing.jsx` (danh sách của tôi / mẫu, nút tạo / sửa / nhân bản / xem mẫu), `MapPricing.test.jsx`.
- [ ] Tests: thêm hạng + khu → gọi preview, hiện sơ đồ; lưu → POST, chọn sơ đồ mới; sơ đồ khoá → "Nhân bản để sửa" gọi duplicate; mẫu chỉ xem.
- [ ] FAIL → cài → `npx vitest run`, `npm run build`.

### Task 5: Tài liệu + Docker + kiểm tra cuối
- [ ] Guide 2.8, `schema.sql`, README (0001…0012); toàn bộ pytest / vitest / build; khởi động lại backend dev; build lại Docker.
