# Sơ đồ chỗ ngồi vector bấm chọn (mức 3) — 2026-11-11

## Mục tiêu
Người mua bấm trực tiếp vào khu / ghế trên sơ đồ, thấy ngay chỗ còn / hết. Ban tổ chức (BTC) tự dựng sơ đồ đúng địa điểm.

## Quyết định của người dùng
- Mức 3 (như Ticketmaster): khu vẽ đa giác tự do, hàng ghế cong, sửa từng ghế (bỏ ghế làm lối đi, ghế xe lăn).
- Một sơ đồ GỘP được khu đứng + khu ngồi (`venue_maps.kind` / `events.layout` = `mixed`).
- BTC tự dựng (không phải admin). KHÔNG có sơ đồ mẫu (người dùng bỏ hẳn sau khi thử: tự dựng thực tế hơn); 8 mẫu ảnh cũ bị xoá.
- Claude làm cả giao diện, giữ dễ thay: logic ở `useMapEditor.js` / `venueGeometry.js`, component chỉ hiển thị.

## Cách làm
| Phần | Nội dung |
|---|---|
| CSDL (migration 0014) | `map_zones.kind` standing/seated, `map_seats.seat_type` standard/accessible, `ticket_tiers.seated`, thêm `mixed` vào CHECK của `venue_maps.kind` và `events.layout`; backfill theo dữ liệu cũ; xoá 8 mẫu ảnh |
| Spec v3 | `{version, name, imageUrl?, height, groups, decor, zones}` — khu đứng: `points` + `capacity`; khu ngồi: `seating` (x, y, rotation, rows × seatsPerRow / rowCounts, spacing, rowGap, curve, rowStart, numberStart, numberStep, reverse, removed, accessible) |
| Sinh ghế | `backend/app/services/venue_geometry.py` (nguồn sự thật) ↔ `frontend/src/utils/venueGeometry.js` (xem trước khi kéo thả) |
| Hạng vé | khu đứng → 1 hạng / khu (có `tier_stock`); ghế → 1 hạng / nhóm giá, `seated = true` (đã bán = `seat_holds`) |
| Đặt vé | sự kiện `mixed`: một đơn gồm `items` (khu đứng) và/hoặc `seats`; giữ ghế (INSERT … ON CONFLICT) + trừ kho có điều kiện trong CÙNG transaction → ghế bị lấy thì cả đơn rollback (test 2+ kết nối thật) |
| API sơ đồ | `GET /api/maps/{id}` trả `format: "vector"`, `viewBox`, `decor`, `rowLabels`, `zones[*].kind`, `seats[*].type` |
| Giới hạn thân request | POST/PUT `/api/organizer/venue-maps` tối đa 512 KB (còn lại 20 KB) |
| Giao diện | `VenueMap.jsx` (người mua + xem trước), `MapBuilder.jsx` + `mapBuilder/` (trình dựng), `MapPricing.jsx` (Loại vé / Sơ đồ chỗ, Tự dựng / Sửa / Nhân bản) |

## Ngoài phạm vi / để sau
- Sơ đồ ảnh kiểu cũ (0013) vẫn hiển thị và bán được; "Nhân bản" sao chép nguyên trạng, không mở trong trình dựng mới.
- 5 sơ đồ catalog cũ (arena, nha-hat-lon…) giữ cho sự kiện có sẵn; BTC không chọn / sao chép được.
