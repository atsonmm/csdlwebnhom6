# Sơ đồ khu đứng / sơ đồ chỗ ngồi (ảnh chỉ để xem) — thiết kế

> 2026-11-09 · thay phần vùng bấm của `2026-11-09-image-maps-design.md` theo yêu cầu người dùng:
> "mỗi sự kiện chỉ bán vé đứng theo khu, hoặc chỉ bán vé chọn chỗ ngồi theo khu"; "BTC chỉ gửi sơ đồ ảnh, không tương tác với sơ đồ nữa — người mua nhìn sơ đồ và chọn khu hoặc ghế"; bỏ chữ "(ảnh)". Không `git add` / `commit`.

## Kiểu bán vé (bước 2)
`Loại vé` | `Khu đứng` | `Chỗ ngồi` — khớp `events.layout` `list` | `zones` | `seats` (luồng đặt vé sẵn có, không đổi).

## Sơ đồ của BTC (spec POST / PUT `/organizer/venue-maps`)
`{kind: "zones" | "seats", name, imageUrl, imageWidth?, imageHeight?, groups:[…], zones:[…]}`
- `zones` (khu đứng): mỗi khu `{label, group, capacity}`.
- `seats` (chỗ ngồi): mỗi khu `{label, group, rows (1–26), seatsPerRow (1–40)}` → máy chủ sinh ghế hàng A…, ghế 1…n; mã ghế `<mã khu>-<hàng><số>` (mã khu ≤ 16 ký tự), `section` = mã khu, nhãn "<khu> · Hàng B · Ghế 2"; tổng ≤ 5.000 ghế (`Sơ đồ tối đa 5.000 ghế (đang có <n>)`).
- Không còn vùng bấm (`area` gửi lên bị bỏ qua); ảnh chỉ để xem. `imageWidth/Height` tuỳ chọn.
- Lỗi mới: `Khu “<tên>”: số hàng từ 1 đến 26`, `Khu “<tên>”: số ghế mỗi hàng từ 1 đến 40`.
- Sơ đồ ảnh đã tạo trước đó = khu đứng.

## Đọc ra
`GET /api/maps/{id}` (sơ đồ ảnh): `imageUrl`, `groups`, `zones [{id, label, group, cap, rows?, seatsPerRow?}]`, và với chỗ ngồi `seats [{id, row, num, section, group, label}]`.

## Phía khách
- Khu đứng: ảnh sơ đồ (phóng to được) + danh sách khu (hạng, giá, còn vé) → chọn khu, +/− số lượng.
- Chỗ ngồi: ảnh sơ đồ + danh sách khu (còn bao nhiêu ghế) → bấm khu mở **lưới ghế** của khu (○ trống, ● đang chọn, ✕ đã bán) → chọn ghế. Đặt vé = luồng `seats` sẵn có (giữ ghế nguyên tử, 409 khi trùng).

## Kiểm thử
pytest: spec 2 loại, sinh ghế, giới hạn, đặt ghế trên sơ đồ chỗ ngồi ảnh, trùng ghế 409; Vitest: trình tạo 2 loại, danh sách khu đứng, lưới ghế chọn ghế; `npm run build`.
