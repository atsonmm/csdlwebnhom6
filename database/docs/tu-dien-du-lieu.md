# Từ điển dữ liệu

Mô tả từng cột của CSDL TicketNow (migration 0033). Sơ đồ quan hệ xem [`erd.png`](erd.png), lược đồ đầy đủ xem [`../schema.sql`](../schema.sql).

- **Bắt buộc:** cột không được để trống (`NOT NULL`).
- **Khoá:** PK là khoá chính, FK là khoá ngoại kèm bảng được tham chiếu.
- Tiền tính bằng đồng, lưu số nguyên.

## Tài khoản và đăng nhập

### `users`

Mọi tài khoản: khách, Ban tổ chức và quản trị.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã tài khoản. |
| `name` | text | có |  | Họ tên hiển thị. |
| `email` | varchar(254) |  | UNIQUE | Email đăng nhập. |
| `phone` | varchar(20) |  | UNIQUE | Số điện thoại đăng nhập. |
| `password_hash` | text | có |  | Mật khẩu đã băm (scrypt), không lưu mật khẩu gốc. |
| `role` | varchar(10) | có |  | Vai trò: `customer`, `organizer`, `admin`. |
| `created_at` | timestamptz | có |  | Thời điểm tạo dòng. |
| `locked_at` | timestamptz |  |  | Lúc bị Admin khoá. Trống là đang hoạt động. |
| `locked_reason` | text |  |  | Lý do khoá. |
| `google_sub` | varchar(255) |  | UNIQUE | Mã tài khoản Google đã liên kết. Trống là chưa liên kết. |
| `avatar_url` | text |  |  | Đường dẫn ảnh đại diện. |
| `birth_date` | date |  |  | Ngày sinh, không bắt buộc. |
| `gender` | varchar(6) |  |  | Giới tính: `male`, `female`, `other`. |

Quy tắc đáng chú ý:

- Phải có ít nhất email hoặc số điện thoại.
- Chỉ được ghi lý do khoá khi tài khoản đang bị khoá.

### `sessions`

Phiên đăng nhập đang còn hiệu lực.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `token_hash` | varchar(64) | có | PK | SHA-256 của token phiên. Token gốc chỉ nằm trong cookie. |
| `user_id` | integer | có | FK → `users` | Chủ phiên. |
| `expires_at` | timestamptz | có |  | Hạn của phiên. |

### `password_resets`

Yêu cầu đặt lại mật khẩu.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `token_hash` | varchar(64) | có | PK | SHA-256 của mã trong liên kết đặt lại. |
| `user_id` | integer | có | FK → `users` | Tài khoản cần đặt lại. |
| `expires_at` | timestamptz | có |  | Hạn dùng liên kết. |
| `used` | boolean | có |  | Đã dùng hay chưa. Mỗi liên kết dùng một lần. |
