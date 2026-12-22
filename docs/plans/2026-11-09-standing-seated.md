# Khu đứng / chỗ ngồi (ảnh chỉ để xem) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** BTC tạo sơ đồ khu đứng hoặc chỗ ngồi (ảnh + khu), người mua nhìn ảnh và chọn khu / ghế trong danh sách, lưới ghế.
**Spec:** `docs/specs/2026-11-09-standing-seated-design.md`
**Global Constraints:** không git add/commit; câu lỗi đúng spec; luồng đặt vé zones / seats giữ nguyên.

### Task 1: Backend — spec 2 loại, sinh ghế, get_map
Files: `services/map_builder.py`, `services/org_maps.py`, `services/catalog.py`, tests `test_map_builder.py`, `test_api_venue_maps_builder.py`.
- [ ] Tests đỏ (spec seats, ghế sinh ra, 5.000 ghế, đặt ghế, 409 trùng ghế) → cài → toàn bộ pytest xanh.

### Task 2: Frontend — trình tạo 2 loại, bỏ vùng bấm, nhãn tab
Files: `create/MapBuilder.jsx` (+test), `components/MapPricing.jsx` (+test), `components/MapView.jsx`.
- [ ] Tests đỏ → cài → xanh.

### Task 3: Frontend — trang đặt vé: danh sách khu đứng, lưới ghế chỗ ngồi
Files: `components/booking/TicketPickers.jsx`, `pages/Booking/BookingPage.jsx` (+test), xoá `ImageZoneMap.jsx`.
- [ ] Tests đỏ → cài → `npx vitest run`, `npm run build`.

### Task 4: Tài liệu + Docker + kiểm tra cuối
- [ ] Guide 2.10; pytest / vitest / build; khởi động lại backend dev; build lại Docker.
