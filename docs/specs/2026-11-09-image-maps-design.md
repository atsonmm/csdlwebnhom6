# Sơ đồ bằng ảnh do BTC tải lên + vùng bấm trên ảnh — thiết kế

> 2026-11-09 · thay phần "máy chủ tự sinh hình vẽ" của `2026-11-09-organizer-map-builder-design.md` · người dùng chọn: ảnh + chọn khu; mẫu = 8 ảnh mới + 5 mẫu cũ; thêm vùng bấm (khung chữ nhật, xoay được) · Không `git add` / `commit`.

## Mục đích
BTC chỉ khai báo tên sơ đồ, **ảnh sơ đồ tự tải lên**, hạng giá, khu (tên, hạng, sức chứa) và — tuỳ chọn — **đánh dấu vùng của từng khu trên ảnh**. Khách xem ảnh, bấm thẳng vào vùng để chọn khu (hoặc chọn trong danh sách), +/− số lượng. API đặt vé không đổi (đặt theo mã khu).

## CSDL — migration 0013
- `venue_maps.image_url text NULL` (ảnh sơ đồ: `/api/uploads/…` của BTC, hoặc `/map-templates/…` của mẫu).
- Nạp 8 **mẫu ảnh** (organizer_id NULL, kind `zones`, không có khu): ảnh tĩnh ở `frontend/public/map-templates/<tên>.jpg` (Vite / nginx phục vụ). 5 mẫu vẽ tay giữ nguyên.

## Toạ độ vùng bấm
Hệ toạ độ ảnh rộng **1000**, cao `H = round(1000 × cao / rộng)` (trình duyệt đo kích thước thật khi tải ảnh, gửi `imageWidth`, `imageHeight`). Vùng: `{x, y, w, h, rotate}` (đơn vị của hệ trên, `rotate` −45…45 độ quanh tâm khung). Lưu ở `map_zones.shape = {"type": "rect", …}`; khu chưa đánh dấu `{"type": "none"}`. `venue_maps.view_box = "0 0 1000 H"`, `decor = {"image": {"width": W, "height": H}}`.

## Spec của trình tạo (POST / PUT `/organizer/venue-maps`)
`{name, imageUrl, imageWidth, imageHeight, groups:[{label,color,maxPerOrder,perks}], zones:[{label, group, capacity, area: {x,y,w,h,rotate} | null}]}` (kind luôn `zones`).
Lỗi 400 mới: `Vui lòng tải ảnh sơ đồ` (thiếu / không phải ảnh của sàn), `Kích thước ảnh không hợp lệ` (50–10.000 px), `Khu “<tên>”: vùng trên ảnh không hợp lệ` (w, h ≥ 10; nằm trong ảnh; rotate −45…45). Tối đa **60 khu** (sơ đồ sân vận động thật có nhiều khu). Các lỗi hạng giá / khu giữ như cũ. Bỏ `POST /organizer/venue-maps/preview` và kiểu tạo sơ đồ ghế (kiểu "Sơ đồ ghế" chỉ còn cho sự kiện cũ).

## Đọc ra
`GET /api/maps/{id}` thêm `imageUrl`; danh sách `/organizer/venue-maps` thêm `imageUrl`. Upload thêm `kind=map`.

## Frontend
- `MapBuilder`: tên → tải ảnh (xem trước, đo kích thước) → hạng giá → khu; chọn khu rồi **kéo chuột trên ảnh để vẽ khung**, kéo khung để di chuyển, thanh trượt xoay, "Xoá vùng".
- `ImageZoneMap` (khách / xem trước): ảnh + SVG phủ cùng viewBox; vùng còn vé viền sáng khi rê / đang chọn, vùng hết vé phủ xám; bấm → chọn khu (giống ZoneMap). Dùng ở trang đặt vé, `MapView` (bước 2, xem trước Admin).
- "Xem sơ đồ mẫu": mẫu ảnh hiện `<img>`; mẫu vẽ tay hiện SVG như cũ.
- Bước 2 sự kiện mới: "Loại vé" | "Sơ đồ khu (ảnh)"; sự kiện cũ dạng ghế vẫn hiện "Sơ đồ ghế".

## Kiểm thử
pytest: validate (ảnh, kích thước, vùng, 60 khu), lưu / đọc vùng, mẫu ảnh có trong `templates`, đặt vé trên sơ đồ ảnh; Vitest: vẽ / xoay vùng, gửi đúng toạ độ, bấm vùng trên trang đặt vé chọn đúng khu, vùng hết vé không bấm được; `npm run build`.
