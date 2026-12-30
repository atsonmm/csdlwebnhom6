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

## Ban tổ chức

### `organizers`

Hồ sơ của đơn vị tổ chức. Mỗi tài khoản có tối đa một hồ sơ.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Tài khoản sở hữu, đồng thời là mã Ban tổ chức. |
| `org_name` | text | có |  | Tên đơn vị. |
| `phone` | varchar(20) | có |  | Số điện thoại liên hệ. |
| `description` | text |  |  | Giới thiệu đơn vị. |
| `created_at` | timestamptz | có |  | Thời điểm tạo dòng. |
| `bank_name` | text |  |  | Ngân hàng nhận tiền. |
| `bank_account_number` | text |  |  | Số tài khoản nhận tiền. |
| `bank_account_holder` | text |  |  | Tên chủ tài khoản. |
| `bank_branch` | text |  |  | Chi nhánh. |
| `logo_url` | text |  |  | Logo dùng cho mọi sự kiện của đơn vị. |

Quy tắc đáng chú ý:

- Số tài khoản ngân hàng gồm 6 đến 20 chữ số.

### `organizer_applications`

Hồ sơ xin làm Ban tổ chức, chờ Admin duyệt.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã hồ sơ. |
| `user_id` | integer | có | FK → `users` | Người nộp. |
| `status` | varchar(10) | có |  | `pending` chờ duyệt, `approved` đã duyệt, `rejected` bị trả lại. |
| `kind` | varchar(10) | có |  | `individual` cá nhân, `company` doanh nghiệp. |
| `org_name` | text | có |  | Tên đơn vị đăng ký. |
| `tax_code` | varchar(14) |  |  | Mã số thuế. |
| `category_id` | varchar(40) | có | FK → `categories` | Thể loại sự kiện chính. |
| `description` | text | có |  | Giới thiệu hoạt động. |
| `website` | text |  |  | Trang web hoặc trang mạng xã hội. |
| `logo_url` | text |  |  | Logo đơn vị. |
| `contact_name` | text | có |  | Người liên hệ. |
| `contact_title` | text |  |  | Chức vụ người liên hệ. |
| `phone` | varchar(20) | có |  | Số điện thoại liên hệ. |
| `email` | text | có |  | Email liên hệ. |
| `province_code` | smallint | có | FK → `provinces` | Tỉnh / thành. |
| `address` | text | có |  | Địa chỉ chi tiết. |
| `bank_name` | text | có |  | Ngân hàng nhận tiền. |
| `bank_account_number` | text | có |  | Số tài khoản nhận tiền. |
| `bank_account_holder` | text | có |  | Tên chủ tài khoản. |
| `bank_branch` | text |  |  | Chi nhánh. |
| `reject_reason` | text |  |  | Lý do trả lại. |
| `created_at` | timestamptz | có |  | Lúc nộp. |
| `decided_at` | timestamptz |  |  | Lúc Admin xử lý. Trống là đang chờ. |
| `decided_by` | integer |  | FK → `users` | Admin xử lý. |

Quy tắc đáng chú ý:

- Mỗi tài khoản chỉ có một hồ sơ đang chờ (`uq_org_applications_one_pending`).
- Doanh nghiệp bắt buộc có mã số thuế, cá nhân thì không có.
- Hồ sơ bị trả lại phải có lý do.

## Rút tiền

### `withdrawals`

Yêu cầu rút tiền bán vé của Ban tổ chức.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã yêu cầu. |
| `organizer_id` | integer | có | FK → `organizers` | Ban tổ chức rút tiền. |
| `amount` | integer | có |  | Số tiền (đồng). |
| `bank_name` | text | có |  | Ngân hàng nhận. |
| `account_no` | varchar(20) | có |  | Số tài khoản nhận. |
| `account_name` | text | có |  | Tên chủ tài khoản. |
| `status` | varchar(10) | có |  | `pending` chờ xử lý, `paid` đã chuyển, `rejected` từ chối. |
| `note` | text |  |  | Ghi chú của Admin, bắt buộc khi từ chối. |
| `created_at` | timestamptz | có |  | Lúc gửi yêu cầu. |
| `processed_at` | timestamptz |  |  | Lúc xử lý. Trống là đang chờ. |
| `processed_by` | integer |  | FK → `users` | Admin xử lý. |

Quy tắc đáng chú ý:

- Số tiền lớn hơn 0. Kiểm tra số dư nằm ở backend, có khoá dòng Ban tổ chức.

### `money_codes`

Mã xác nhận gửi qua email trước khi thao tác với tiền.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Người xin mã. |
| `purpose` | varchar(20) | có | PK | `withdraw` rút tiền, `payout` đổi tài khoản nhận, `resale_withdraw` rút tiền bán lại. |
| `code_hash` | varchar(64) | có |  | Bản băm của mã. |
| `payload_hash` | varchar(64) | có |  | Bản băm nội dung thao tác, đổi nội dung thì mã không còn dùng được. |
| `attempts` | integer | có |  | Số lần đã nhập, tối đa 5. |
| `created_at` | timestamptz | có |  | Lúc cấp mã. |
| `expires_at` | timestamptz | có |  | Hạn dùng mã (10 phút). |

Quy tắc đáng chú ý:

- Mỗi người chỉ có một mã cho mỗi loại thao tác, xin mã mới thì mã cũ hết dùng.
