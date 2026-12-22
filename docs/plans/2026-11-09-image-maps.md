# Sơ đồ ảnh + vùng bấm — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sơ đồ của BTC = ảnh tải lên + khu (+ vùng bấm); khách bấm vùng trên ảnh để chọn khu.
**Architecture:** `map_builder.py` chỉ còn kiểm tra spec ảnh + đổi vùng → `shape`; `org_maps.save` lưu `image_url`; `get_map` trả `imageUrl`; frontend `ImageZoneMap` (ảnh + SVG phủ) dùng chung cho khách / xem trước / trình tạo.
**Tech Stack:** FastAPI, SQLAlchemy, Alembic, pytest · React, Vitest.
**Spec:** `docs/specs/2026-11-09-image-maps-design.md`

## Global Constraints
- KHÔNG `git add` / `commit`. Python: `PATH=…PostgreSQL/18/bin PSYCOPG_IMPL=python`. File tiếng Việt dài: Write scratchpad rồi `cp`.
- Hệ toạ độ ảnh rộng 1000; `rotate` −45…45; tối đa 60 khu; câu lỗi đúng spec.

## Review Focus
- Vùng vượt ra ngoài ảnh / w,h quá nhỏ → 400. → Task 1 test.
- Khu chưa vẽ vùng vẫn bán được qua danh sách. → Task 3 test `zone without area selectable from list`.
- Vùng của khu hết vé không bấm được. → Task 3 test.
- Sự kiện cũ dùng mẫu vẽ tay / sơ đồ ghế vẫn hiện như cũ. → Task 3 (BookingPage tests cũ xanh).
- Ảnh mẫu có trong Docker (frontend public). → Task 4 kiểm tra `/map-templates/*.jpg` 200 trên :8080.

---
### Task 1: Backend — spec ảnh, migration 0013, mẫu ảnh
Files: `backend/app/services/map_builder.py` (viết lại), `services/org_maps.py` (save / summaries / bỏ preview + seats), `services/catalog.py` (`imageUrl`), `services/uploads.py` (`map`), `models/catalog.py` (`image_url`), `alembic/versions/0013_image_maps.py`, routers / controller (bỏ preview), `frontend/public/map-templates/*.jpg` (8 ảnh), tests `test_map_builder.py`, `test_api_venue_maps_builder.py` (viết lại theo spec ảnh).
- [ ] Tests đỏ → cài → toàn bộ pytest xanh; `alembic upgrade head` dev; xoá sơ đồ thử `btc14-1`.

### Task 2: Frontend — `ImageZoneMap` + trình tạo có vẽ vùng
Files: create `frontend/src/components/booking/ImageZoneMap.jsx`; rewrite `pages/Organizer/create/MapBuilder.jsx` (+ test); `components/MapView.jsx` (ảnh); `components/MapPricing.jsx` (bỏ "Sơ đồ ghế" cho sự kiện mới, mẫu ảnh trong hộp mẫu) + test.
- [ ] Tests đỏ → cài → xanh.

### Task 3: Frontend — trang đặt vé bấm vùng trên ảnh
Files: `components/booking/TicketPickers.jsx` (`ImageZoneArea`), `pages/Booking/BookingPage.jsx`, `BookingPage.test.jsx`.
- [ ] Tests: bấm vùng → khu được chọn; khu không vùng chọn qua danh sách; vùng hết vé không bấm được → xanh.

### Task 4: Tài liệu + Docker + kiểm tra cuối
- [ ] Guide 2.9, `schema.sql`, README (0001…0013); toàn bộ pytest / vitest / `npm run build`; khởi động lại backend dev; build lại Docker; ảnh mẫu trả 200.
