# Ban tổ chức tự tạo sơ đồ khu / ghế (form tự sinh sơ đồ) — thiết kế

> 2026-11-09 · người dùng duyệt phương án "Form tự sinh sơ đồ" · Không `git add` / `commit`.

## Mục đích
Mỗi sự kiện có địa điểm riêng; 5 sơ đồ có sẵn (Arena, Nhà hát lớn, Hội trường, Nhà hát 2 tầng, Sân khấu kịch) chỉ là **mẫu tham khảo**. BTC tự khai báo hạng giá + khu (hoặc khu ghế: số hàng × số ghế); máy chủ tự sinh hình vẽ; khách chọn trên sơ đồ như hiện tại (không đổi luồng đặt vé).

## CSDL — migration 0012
- `venue_maps`: `organizer_id integer NULL FK organizers(user_id) ON DELETE CASCADE` (NULL = mẫu của sàn), `created_at timestamptz DEFAULT now()`, `spec jsonb NULL` (input của trình tạo — để mở lại sửa; mẫu = NULL); chỉ mục `organizer_id`.
- `map_groups`, `map_zones`, `map_seats` giữ nguyên.

## Sinh hình vẽ (máy chủ là nguồn duy nhất) — `app/services/map_builder.py`
- **Sơ đồ khu** (rộng 800): sân khấu (decor `stage`, rect) ở trên; khu xếp theo thứ tự hạng giá rồi thứ tự nhập, mỗi hạng bắt đầu hàng mới, tối đa 4 khu / hàng, chia đều bề rộng; cao 90, cách 16. `ink` (chữ tối) theo độ sáng của màu.
- **Sơ đồ ghế**: mỗi khu ghế là một khối `rows × seatsPerRow` (pitch 28, bán kính 10), tối đa 3 khối / hàng khối; hàng A…Z (≤ 26), ghế 1…n; nhãn hàng hai bên khối, tên khu phía trên; mã ghế `K<i>-<hàng><số>`; sân khấu ở trên.
- Kết quả có đúng dạng `GET /api/maps/{id}` (ZoneMap / SeatMap dùng thẳng).

## Giới hạn & câu lỗi (400)
- Tên sơ đồ 2–60: `Vui lòng nhập tên sơ đồ (2–60 ký tự)`; kind: `Loại sơ đồ không hợp lệ`.
- Hạng giá 1–8: `Cần từ 1 đến 8 hạng giá`; tên 1–30 `Hạng giá <i>: nhập tên (1–30 ký tự)`; trùng `Tên hạng giá bị trùng: <tên>`; màu `#rrggbb` `Hạng giá “<tên>”: màu không hợp lệ`; tối đa / đơn 1–20 (mặc định 10) `Hạng giá “<tên>”: tối đa mỗi đơn từ 1 đến 20`; hạng không có khu `Hạng giá “<tên>” chưa có khu nào`.
- Khu 1–30: `Cần từ 1 đến 30 khu`; tên 1–30 `Khu <i>: nhập tên (1–30 ký tự)`; trùng `Tên khu bị trùng: <tên>`; sức chứa 1–50.000 `Khu “<tên>”: sức chứa từ 1 đến 50.000`; hạng sai `Khu “<tên>”: hạng giá không hợp lệ`.
- Khu ghế 1–12: `Cần từ 1 đến 12 khu ghế`; số hàng 1–26 `Khu “<tên>”: số hàng từ 1 đến 26`; ghế / hàng 1–40 `Khu “<tên>”: số ghế mỗi hàng từ 1 đến 40`; tổng ≤ 2.000 `Sơ đồ tối đa 2.000 ghế (đang có <n>)`.

## API (vai trò organizer)
- `GET /organizer/venue-maps` → `{maps: [sơ đồ của tôi …], templates: [5 mẫu]}`; mỗi sơ đồ: `id, kind, name, capacity, groups[{id,label,color,capacity,maxPerOrder,perks}], spec, events (số sự kiện đang dùng), locked, mine`. `maps` gồm cả mẫu mà sự kiện của BTC đang dùng (để sửa sự kiện cũ).
- `POST /organizer/venue-maps/preview` body = spec → `{map: <JSON như /api/maps/{id}>, capacity}` (không lưu).
- `POST /organizer/venue-maps` → 201 `{map}`; `PUT /organizer/venue-maps/{id}` → 200; `DELETE …/{id}` → 200 `{deleted: true}`; `POST …/{id}/duplicate` → 201 bản sao "<tên> (bản sao)".
- Không phải của mình / không có → 404 `Không tìm thấy sơ đồ`; PUT / DELETE sơ đồ đang gắn với sự kiện → 409 `Sơ đồ đang được dùng cho sự kiện, hãy nhân bản để sửa`.
- Spec: `{kind, name, groups:[{label,color,maxPerOrder,perks}], zones:[{label,group,capacity}] | sections:[{name,rows,seatsPerRow,group}]}` (`group` = chỉ số hạng giá).
- Tạo / sửa sự kiện: chỉ dùng được sơ đồ của chính BTC, hoặc sơ đồ sự kiện đó đang dùng (sự kiện cũ dùng mẫu) — khác → 400 `Sơ đồ không hợp lệ`.

## Frontend
- Bước 2: "Sơ đồ của tôi" (chọn theo loại), nút "+ Tạo sơ đồ mới", "Sửa sơ đồ" (của mình, chưa khoá), "Nhân bản để sửa" (đã khoá), "Xem sơ đồ mẫu".
- `MapBuilder` toàn màn hình: trái = form (tên, hạng giá, khu / khu ghế), phải = xem trước gọi API preview (trễ 400 ms) bằng ZoneMap / SeatMap của khách; Lưu → chọn luôn sơ đồ vừa lưu.

## Kiểm thử
pytest: thuật toán (vị trí, ≤ 4 khu / hàng, hàng A…, mã ghế), giới hạn, quyền sở hữu, khoá 409, nhân bản, tạo sự kiện chỉ với sơ đồ của mình, luồng đặt vé trên sơ đồ tự tạo; test cũ dùng mẫu → nhân bản mẫu cho BTC thử. Vitest: trình tạo + bước 2. `npm run build`.
