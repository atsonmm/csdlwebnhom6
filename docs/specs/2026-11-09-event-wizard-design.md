# Wizard tạo sự kiện 4 bước (kiểu Ticketbox) — thiết kế full-stack

> Ngày: 2026-11-09 · Yêu cầu của người dùng: "nâng cấp TRỌN GÓI (Backend + CSDL + Frontend)", tham khảo ảnh `WeB/bantochucticketbox/`.
> Ràng buộc cứng: KHÔNG `git add` / `git commit`. pytest phải xanh 100 %, `npm run build` phải qua.

## Mục đích

Form "Tạo sự kiện mới" hiện là một trang dài. Ban tổ chức (BTC) cần một luồng từng bước giống Ticketbox:
1. **Thông tin sự kiện**: poster 720×958, banner 1280×720 (upload thật), tên, Offline/Online, tỉnh/thành, địa chỉ, mô tả.
2. **Thời gian & Loại vé**: ngày giờ diễn, thêm / sửa / xoá hạng vé động (tên, giá, số lượng, tối đa mỗi đơn) — hoặc chọn sơ đồ khu / ghế có sẵn.
3. **Cài đặt**: giờ mở bán, giờ đóng bán, điều khoản.
4. **Thông tin nhận tiền**: ngân hàng, số tài khoản, chủ tài khoản, chi nhánh.

Mọi thứ nhập ở 4 bước đều được lưu trong PostgreSQL và hiện lại (trang sự kiện, form sửa, hộp rút tiền).

**Không làm:** bước "Thông tin đăng ký" / câu hỏi, nhiều suất diễn, vé miễn phí (giá tối thiểu vẫn 10.000 ₫), số vé tối thiểu mỗi đơn, ảnh cho từng hạng vé, hoá đơn đỏ.

## Đối chiếu đặc tả với mã thật (quyết định của Claude)

| Đặc tả | Thực tế | Quyết định |
|---|---|---|
| `ticket_types.max_per_order` | Bảng là `ticket_tiers`, **đã có** `max_per_order` (CHECK > 0), booking đã dùng | Không thêm cột; API nhận `tiers[*].maxPerOrder` (1–20, mặc định 6) |
| `PUT /organizer/events` | Sửa là `PATCH /organizer/events/{id}` | Giữ PATCH |
| Upload ảnh | Middleware `json_only` chặn mọi request không phải JSON, tối đa 20 KB | Miễn riêng đường dẫn upload, giới hạn 2 MB |
| Kiểm tra ảnh | Không có Pillow trong venv | Kiểm tra chữ ký byte đầu file (JPEG/PNG/WebP), không thêm thư viện |

## CSDL — migration `0009_event_wizard`

- `events`: `poster_url text NULL`, `banner_url text NULL`, `is_online boolean NOT NULL DEFAULT false`,
  `terms_and_conditions text NULL`, `ticket_sale_end_at timestamptz NULL`.
  CHECK `ck_events_sale_window`: `ticket_sale_end_at IS NULL OR sale_start IS NULL OR ticket_sale_end_at > sale_start`.
- `organizers`: `bank_name`, `bank_account_number`, `bank_account_holder`, `bank_branch` (đều `text NULL`).
  CHECK `ck_organizers_bank_account`: `bank_account_number IS NULL OR bank_account_number ~ '^[0-9]{6,20}$'`.
- Chạy trên CSDL **có dữ liệu** (dev, Docker) — cột mới đều NULL / có mặc định nên không phải điền lại dữ liệu cũ.

## Backend

- **`POST /api/organizer/upload?kind=poster|banner`** (vai trò organizer, `multipart/form-data`, trường `file`):
  - ≤ 2 MB; byte đầu phải là JPEG / PNG / WebP → lưu `<uuid hex>.<jpg|png|webp>` vào `settings.upload_dir`
    (mặc định `<repo>/.data/uploads`, ngoài `backend/`); trả `201 {"url": "/api/uploads/<tên>"}`.
  - Lỗi: 400 `Chỉ nhận ảnh JPG, PNG hoặc WebP`, 400 `Thiếu tệp ảnh`, 400 `Loại ảnh không hợp lệ` (kind), 413 `Ảnh tối đa 2 MB`.
  - Chống CSRF: cookie phiên SameSite=Lax nên form trang khác không gửi kèm phiên.
- **`GET /api/uploads/<tên>`**: phục vụ file tĩnh (mount StaticFiles) — Vite proxy và nginx đã chuyển `/api` sẵn.
- **Form sự kiện** (`OrgEventIn`, dùng cho POST và PATCH) nhận thêm:
  `posterUrl`, `bannerUrl` (null hoặc đúng mẫu `/api/uploads/<32 hex>.(jpg|png|webp)` — không nhận URL ngoài),
  `isOnline` (bool), `terms` (≤ 4000 ký tự), `saleEnd` (`YYYY-MM-DDTHH:mm` giờ VN; sau giờ mở bán / sau hiện tại, không muộn hơn giờ diễn),
  `tiers[*].maxPerOrder` (1–20), `payout` `{bankName, accountNumber, accountHolder, branch}` (tuỳ chọn; có thì phải hợp lệ; lưu lên dòng `organizers`).
- **Sửa ở mức `limited`** (đã duyệt): đổi được poster, banner, điều khoản, giờ đóng bán (nếu còn ở tương lai), tối đa/đơn, ngân hàng; KHÔNG đổi Online/Offline.
- **Đọc ra:**
  - `GET /api/events/{slug}` và xem trước của Admin thêm `posterUrl`, `bannerUrl`, `isOnline`, `terms`, `saleEndsAt`.
  - `GET /api/organizer/events/{id}` → `form` có đủ trường mới.
  - `GET /api/organizer/me` → `organizer.payout`.
- **Đặt vé sau giờ đóng bán** → 409 `Đã hết thời gian bán vé`.
- **Docker:** volume `./.data/uploads:/data/uploads`, biến `UPLOAD_DIR`; `.env.example` cập nhật.

## Frontend (`frontend/src/pages/Organizer/create/`)

- `EventWizard.jsx` (state + điều hướng; dùng cho Tạo và Sửa), `Stepper.jsx`, `StepInfo.jsx`, `StepTickets.jsx`, `StepSettings.jsx`, `StepPayout.jsx`, `ImageDrop.jsx`, `payload.js` (hàm thuần: state ↔ form API, kiểm tra từng bước).
- Thanh bước phía trên kiểu Ticketbox, phong cách TicketNhịp (viền đen 2px, bóng cứng, vàng mù tạt / cam cà chua). Nút "Tiếp tục" chỉ kiểm tra bước hiện tại; bấm bước đã qua để quay lại; bước cuối là "Gửi sàn duyệt" / "Lưu thay đổi".
- Bước 2 giữ `MapPricing` (Loại vé / Sơ đồ khu / Sơ đồ ghế); với "Loại vé": thẻ hạng vé thêm / sửa / xoá, tối đa 8.
- Upload thật qua `upload()` mới trong `services/api.js` (FormData).
- Trang sự kiện hiện banner (nếu có) và mục "Điều khoản"; hộp Rút tiền điền sẵn ngân hàng đã lưu.

## Kiểm thử

- pytest: migration (models khớp migration), upload (đúng / sai loại / quá lớn / không phải BTC), form mới (tạo, sửa limited, URL ảnh lạ, saleEnd sai, maxPerOrder, payout), booking sau giờ đóng bán, JSON công khai có khoá mới.
- Vitest: `payload.js`, luồng wizard (đi qua 4 bước → POST đúng body), sửa test cũ của form tạo sự kiện.
- `npm run build`; toàn bộ pytest + vitest xanh.
