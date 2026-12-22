# Wizard bước 1: Tỉnh/Phường trong CSDL, số nhà, khối Ban tổ chức, mẫu mô tả — thiết kế

> Ngày 2026-11-09 · Phương án A (người dùng chọn) · Tham khảo `WeB/bantochucticketbox/Screenshot 2026-11-09 16124x.png` · Không `git add` / `commit`.

## Mục đích
Bước 1 của wizard giống Ticketbox: Tỉnh/Thành và Phường/Xã chọn từ danh sách đơn vị hành chính **sau sáp nhập 01/07/2025** (34 tỉnh, 3.321 phường/xã), ô "Số nhà, tên đường" riêng, khối Ban tổ chức (logo 275×275, tên, thông tin ≤ 500 ký tự), mô tả điền sẵn mẫu + nút "Dùng mẫu". Dữ liệu địa giới nằm trong PostgreSQL để CSDL tự đảm bảo phường thuộc đúng tỉnh.

## CSDL — migration `0010_locations_logo`
- `provinces(code smallint PK, name text, short_name text UNIQUE, division_type text)` — 34 dòng.
  `short_name` = tên bỏ "Thành phố " / "Tỉnh "; riêng Hồ Chí Minh → `TP.HCM` (khớp `events.city` đang dùng để lọc).
- `wards(code integer PK, province_code smallint FK provinces, name text, division_type text, UNIQUE(province_code, code))` — 3.321 dòng; chỉ mục `(province_code, name)`.
- Nạp từ bản chụp `backend/seed/locations_2025.json` (lấy từ `provinces.open-api.vn/api/v2/?depth=2`, 2026-11-09) ngay trong migration.
- `events`: `province_code smallint NULL FK provinces`, `ward_code integer NULL`, `street text NULL`;
  FK ghép `fk_events_ward (province_code, ward_code) → wards(province_code, code)`;
  CHECK `ck_events_ward_needs_province`: `ward_code IS NULL OR province_code IS NOT NULL`.
- `organizers.logo_url text NULL`.
- Chạy trên CSDL có dữ liệu: cột mới NULL → dữ liệu cũ (city dạng chữ) giữ nguyên.

## Backend
- `GET /api/locations/provinces` → `{provinces: [{code, name, shortName}]}` (theo tên).
- `GET /api/locations/provinces/{code}/wards` → `{wards: [{code, name}]}` (theo tên); mã sai / không có → 404 `Không tìm thấy tỉnh / thành phố`.
- Form sự kiện (POST / PATCH) nhận `provinceCode`, `wardCode`, `street`:
  - Offline có `provinceCode` → máy chủ đặt `city = short_name`, `address = "<street>, <tên phường>"` (bỏ phần trống).
  - Lỗi 400: `Tỉnh / thành phố không hợp lệ`; `Phường / xã không thuộc tỉnh / thành đã chọn`; `Vui lòng nhập số nhà, tên đường` (2–80 ký tự).
  - Không có `provinceCode` → như cũ (`city`, `address` dạng chữ) để body cũ và sự kiện cũ vẫn sửa được.
  - Online → bỏ qua và xoá province/ward/street.
  - Mức `limited`: đổi tỉnh = đổi thành phố → 409 cũ; đổi phường / số nhà được (như địa chỉ).
- Khối Ban tổ chức: body sự kiện nhận `organizer: {orgName, description, logoUrl}` (tuỳ chọn, lưu lên hồ sơ BTC trong cùng transaction, như `payout`); thêm `PATCH /api/organizer/profile` cùng body để sửa hồ sơ ngoài wizard.
  Lỗi 400: `Vui lòng nhập tên ban tổ chức (2–80 ký tự)`, `Thông tin ban tổ chức tối đa 500 ký tự`, `Ảnh không hợp lệ`.
- Upload thêm `kind=logo`.
- Đọc ra: `form` thêm `provinceCode`, `wardCode`, `street`; `/organizer/me` → `organizer.logoUrl`; trang sự kiện `organizer.logoUrl`.

## Frontend
- `useLocations.js`: `useProvinces()`, `useWards(provinceCode)` (cache theo mã).
- `StepInfo`: chọn Tỉnh/Thành → tải Phường/Xã → ô "Số nhà, tên đường"; khối Ban tổ chức (ImageDrop `kind=logo` 1:1, tên, thông tin 0/500); mô tả: sự kiện mới điền sẵn mẫu, nút "Dùng mẫu" (có "Hoàn tác"); còn `[…]` của mẫu → lỗi "Thay phần trong [ngoặc vuông] bằng nội dung thật".
- `payload.js`: Draft thêm `provinceCode, wardCode, street, organizer`; payload gửi `provinceCode / wardCode / street` khi có tỉnh, ngược lại `city / address` (sự kiện cũ).
- Trang sự kiện: logo trong mục "Ban tổ chức".

## Kiểm thử
pytest: dữ liệu 34 / 3.321, FK ghép chặn phường sai tỉnh, API locations, form mới, profile, logo; Vitest: payload + bước 1; toàn bộ pytest, vitest, `npm run build`.
