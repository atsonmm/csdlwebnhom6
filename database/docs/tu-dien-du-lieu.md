# Từ điển dữ liệu

Mô tả từng cột của CSDL TicketNow (migration 0037). Sơ đồ quan hệ xem [`erd.png`](erd.png), lược đồ đầy đủ xem [`../schema.sql`](../schema.sql).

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
| `totp_secret` | varchar(64) |  |  | Khoá xác thực 2 lớp của Quản trị. |
| `totp_enabled_at` | timestamptz |  |  | Lúc bật xác thực 2 lớp. Trống là chưa bật, kể cả khi đã có khoá (đang cài dở). |
| `totp_last_step` | bigint |  |  | Nhịp 30 giây của mã dùng gần nhất, để một mã không dùng được hai lần. |
| `email_verified_at` | timestamptz |  |  | Lúc xác minh email. Trống là chưa xác minh. |

Quy tắc đáng chú ý:

- Phải có ít nhất email hoặc số điện thoại.
- Chỉ được ghi lý do khoá khi tài khoản đang bị khoá.
- Bật xác thực 2 lớp thì phải có khoá.
- Chỉ tài khoản có email mới có thời điểm xác minh.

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

### `notifications`

Thông báo trên web của từng tài khoản (chuông thông báo).

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã thông báo. |
| `user_id` | integer | có | FK → `users` | Người nhận. |
| `title` | text | có |  | Tiêu đề. |
| `body` | text | có |  | Nội dung. |
| `link` | text | có |  | Đường dẫn trang mở ra khi bấm vào. |
| `dedup_key` | varchar(60) |  |  | Khoá chống gửi trùng. |
| `created_at` | timestamptz | có |  | Lúc tạo. |
| `read_at` | timestamptz |  |  | Lúc đọc. Trống là chưa đọc. |

Quy tắc đáng chú ý:

- Một tài khoản không nhận hai thông báo cùng `dedup_key`.
- Thông báo quá 90 ngày được tự xoá.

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
| `edited_at` | timestamptz |  |  | Lúc người gửi sửa hồ sơ khi còn chờ duyệt. Trống là chưa sửa. |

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

Mã xác nhận gửi qua email trước khi thao tác với tiền, hoặc để xác minh email.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Người xin mã. |
| `purpose` | varchar(20) | có | PK | `withdraw` rút tiền, `payout` đổi tài khoản nhận, `resale_withdraw` rút tiền bán lại, `verify_email` xác minh email. |
| `code_hash` | varchar(64) | có |  | Bản băm của mã. |
| `payload_hash` | varchar(64) | có |  | Bản băm nội dung thao tác, đổi nội dung thì mã không còn dùng được. |
| `attempts` | integer | có |  | Số lần đã nhập, tối đa 5. |
| `created_at` | timestamptz | có |  | Lúc cấp mã. |
| `expires_at` | timestamptz | có |  | Hạn dùng mã (10 phút). |

Quy tắc đáng chú ý:

- Mỗi người chỉ có một mã cho mỗi loại thao tác, xin mã mới thì mã cũ hết dùng.

### `signup_codes`

Mã xác nhận gửi tới email trước khi tạo tài khoản.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `email` | varchar(254) | có | PK | Email đang đăng ký, chữ thường. Chưa có tài khoản nên không trỏ tới `users`. |
| `code_hash` | varchar(64) | có |  | Bản băm của email và mã. |
| `attempts` | integer | có |  | Số lần đã nhập, tối đa 5. |
| `created_at` | timestamptz | có |  | Lúc cấp mã. |
| `expires_at` | timestamptz | có |  | Hạn dùng mã (10 phút). |

Quy tắc đáng chú ý:

- Mỗi email chỉ có một mã; tạo xong tài khoản thì xoá mã trong cùng transaction.

## Sự kiện

### `categories`

Thể loại sự kiện.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | varchar(40) | có | PK | Mã thể loại. |
| `label` | text | có |  | Tên hiển thị. |
| `dot` | text | có |  | Màu chấm đánh dấu thể loại trên giao diện. |
| `sort_order` | integer | có |  | Thứ tự hiển thị. |

### `events`

Sự kiện của sàn hoặc do Ban tổ chức tạo.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã sự kiện. |
| `slug` | varchar(160) | có | UNIQUE | Chuỗi dùng trên đường dẫn. |
| `title` | text | có |  | Tên sự kiện. |
| `search_text` | text | có |  | Chuỗi gộp dùng cho ô tìm kiếm. |
| `category_id` | varchar(40) | có | FK → `categories` | Thể loại. |
| `city` | text | có |  | Tỉnh / thành hiển thị và lọc. |
| `venue` | text | có |  | Tên địa điểm. |
| `address` | text | có |  | Địa chỉ đầy đủ. |
| `layout` | varchar(10) | có |  | Cách chọn chỗ: `list`, `zones`, `seats`, `mixed`. |
| `map_id` | varchar(60) |  | FK → `venue_maps` | Sơ đồ chỗ. |
| `organizer_id` | integer |  | FK → `organizers` | Ban tổ chức. Trống là sự kiện của sàn. |
| `host_name` | text |  |  | Tên đơn vị hiển thị. |
| `host_bio` | text |  |  | Giới thiệu đơn vị hiển thị. |
| `description` | text[] | có |  | Các đoạn mô tả. |
| `notes` | text[] | có |  | Các lưu ý. |
| `status` | varchar(10) | có |  | `pending` chờ duyệt, `approved` đã duyệt, `rejected` bị trả lại, `cancelled` đã huỷ. |
| `reject_reason` | text |  |  | Lý do bị trả lại. |
| `sale_start` | timestamptz |  |  | Giờ mở bán. |
| `created_at` | timestamptz | có |  | Thời điểm tạo dòng. |
| `reviewed_at` | timestamptz |  |  | Lúc Admin duyệt hoặc trả lại. |
| `active` | boolean | có |  | Sai là đã ngừng bán nhưng còn giữ vì có đơn. |
| `cancel_reason` | text |  |  | Lý do huỷ, hiện cho khách. |
| `cancelled_at` | timestamptz |  |  | Lúc huỷ. |
| `cancelled_by` | varchar(10) |  |  | Ai huỷ: `organizer`, `admin`. |
| `poster_url` | text |  |  | Ảnh poster. |
| `banner_url` | text |  |  | Ảnh bìa. |
| `is_online` | boolean | có |  | Sự kiện trực tuyến hay không. |
| `terms_and_conditions` | text |  |  | Điều khoản của Ban tổ chức. |
| `ticket_sale_end_at` | timestamptz |  |  | Giờ đóng bán, phải sau giờ mở bán. |
| `province_code` | smallint |  | FK → `wards`, `provinces` | Mã tỉnh / thành. |
| `ward_code` | integer |  | FK → `wards` | Mã phường / xã. |
| `street` | text |  |  | Số nhà, tên đường. |
| `intro_images` | text[] | có |  | Ảnh trong phần giới thiệu, theo thứ tự. |
| `queue_limit` | integer | có |  | Số người được mua cùng lúc (1 đến 1000). |
| `contact_email` | varchar(254) |  |  | Email nhận câu hỏi của khách, không hiện cho khách. Trống thì trang sự kiện không có nút Liên hệ Ban tổ chức. |

Quy tắc đáng chú ý:

- Bán theo danh sách (`list`) thì không có sơ đồ, các kiểu còn lại bắt buộc có.
- Sự kiện đã huỷ phải đủ lý do, thời điểm và người huỷ.
- Phường / xã phải thuộc đúng tỉnh (khoá ngoại ghép).

## Suất diễn và hạng vé

### `shows`

Các suất của một sự kiện.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `event_id` | integer | có | PK; FK → `events` | Sự kiện. |
| `id` | varchar(13) | có | PK | Mã suất dạng `YYYYMMDD-HHMM`. |
| `starts_at` | timestamptz | có |  | Giờ bắt đầu. |
| `end_time` | time | có |  | Giờ kết thúc. |
| `active` | boolean | có |  | Sai là đã bỏ suất nhưng còn giữ vì có đơn. |

Quy tắc đáng chú ý:

- Khoá chính gồm cả sự kiện và mã suất.

### `ticket_tiers`

Hạng vé của sự kiện.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `event_id` | integer | có | PK; FK → `events` | Sự kiện. |
| `id` | varchar(60) | có | PK | Mã hạng trong sự kiện. |
| `name` | text | có |  | Tên hạng. |
| `price` | integer | có |  | Giá một vé (đồng). |
| `capacity` | integer | có |  | Sức chứa mỗi suất. |
| `max_per_order` | integer | có |  | Số vé tối đa mỗi đơn. |
| `perks` | text | có |  | Quyền lợi. |
| `group_id` | varchar(60) |  |  | Nhóm tương ứng trên sơ đồ. |
| `sort_order` | integer | có |  | Thứ tự hiển thị. |
| `active` | boolean | có |  | Sai là đã ngừng bán hạng này. |
| `seated` | boolean | có |  | Đúng là bán theo ghế, sai là bán theo số lượng. |

Quy tắc đáng chú ý:

- Giá và sức chứa không âm, giới hạn mỗi đơn lớn hơn 0.

## Địa giới hành chính

### `provinces`

Tỉnh / thành phố sau sáp nhập 01/07/2025.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `code` | smallint | có | PK | Mã tỉnh. |
| `name` | text | có |  | Tên đầy đủ. |
| `short_name` | text | có | UNIQUE | Tên ngắn, dùng cho `events.city`. |
| `division_type` | text | có |  | Loại đơn vị. |

### `wards`

Phường / xã / đặc khu.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `code` | integer | có | PK | Mã phường / xã. |
| `province_code` | smallint | có | FK → `provinces` | Thuộc tỉnh nào. |
| `name` | text | có |  | Tên. |
| `division_type` | text | có |  | Loại đơn vị. |

## Sơ đồ chỗ

### `venue_maps`

Sơ đồ của một địa điểm.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | varchar(60) | có | PK | Mã sơ đồ. |
| `kind` | varchar(10) | có |  | `zones` theo khu, `seats` theo ghế, `mixed` cả hai. |
| `name` | text | có |  | Tên sơ đồ. |
| `view_box` | text |  |  | Khung toạ độ của hình vẽ SVG. |
| `decor` | jsonb | có |  | Hình trang trí như sân khấu, lối đi. |
| `organizer_id` | integer |  | FK → `organizers` | Ban tổ chức sở hữu. Trống là sơ đồ mẫu. |
| `created_at` | timestamptz | có |  | Thời điểm tạo dòng. |
| `spec` | jsonb |  |  | Dữ liệu của trình dựng sơ đồ, để mở lại sửa. |
| `image_url` | text |  |  | Ảnh sơ đồ nếu dùng ảnh. |

### `map_groups`

Nhóm giá trên sơ đồ.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `map_id` | varchar(60) | có | PK; FK → `venue_maps` | Sơ đồ. |
| `id` | varchar(60) | có | PK | Mã nhóm trong sơ đồ. |
| `label` | text | có |  | Tên nhóm. |
| `color` | text | có |  | Màu tô. |
| `ink` | boolean | có |  | Kiểu màu chữ trên nền nhóm. |
| `max_per_order` | integer |  |  | Số vé tối đa mỗi đơn. |
| `perks` | text | có |  | Quyền lợi. |
| `sort_order` | integer | có |  | Thứ tự hiển thị. |
| `min_age` | smallint |  |  | Độ tuổi tối thiểu. Trống là không giới hạn. |
| `policy` | text | có |  | Chính sách của hạng, hiện khi chọn vé. |

### `map_zones`

Khu vực trên sơ đồ.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `map_id` | varchar(60) | có | PK; FK → `venue_maps`, `map_groups` | Sơ đồ. |
| `id` | varchar(60) | có | PK | Mã khu. |
| `label` | text | có |  | Tên khu. |
| `group_id` | varchar(60) | có | FK → `map_groups` | Thuộc nhóm giá nào. |
| `capacity` | integer | có |  | Sức chứa. |
| `shape` | jsonb | có |  | Hình dạng và vị trí. |
| `text` | jsonb | có |  | Chữ vẽ trên khu. |
| `sort_order` | integer | có |  | Thứ tự vẽ. |
| `kind` | varchar(8) | có |  | `standing` khu đứng, `seated` khu ngồi. |

Quy tắc đáng chú ý:

- Sức chứa lớn hơn 0.

### `map_seats`

Từng ghế trên sơ đồ.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `map_id` | varchar(60) | có | PK; FK → `venue_maps`, `map_groups` | Sơ đồ. |
| `id` | varchar(30) | có | PK | Mã ghế. |
| `section` | varchar(20) | có |  | Khu chứa ghế. |
| `row_label` | varchar(10) | có |  | Tên hàng. |
| `num` | integer | có |  | Số ghế trong hàng. |
| `group_id` | varchar(60) | có | FK → `map_groups` | Thuộc nhóm giá nào. |
| `label` | text | có |  | Nhãn ghế. |
| `x` | float8 | có |  | Toạ độ ngang. |
| `y` | float8 | có |  | Toạ độ dọc. |
| `sort_order` | integer | có |  | Thứ tự vẽ. |
| `seat_type` | varchar(12) | có |  | `standard` ghế thường, `accessible` ghế xe lăn. |

## Trang chủ, lưu và theo dõi

### `home_slots`

Sự kiện được đặt ở các khu trên trang chủ.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `section` | varchar(30) | có | PK | Khu trên trang chủ. |
| `position` | integer | có | PK | Vị trí trong khu. |
| `event_id` | integer | có | FK → `events` | Sự kiện được đặt. |
| `meta` | jsonb | có |  | Phần trang trí của ô. |

### `saved_events`

Sự kiện khách đã lưu.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Người lưu. |
| `event_id` | integer | có | PK; FK → `events` | Sự kiện. |
| `created_at` | timestamptz | có |  | Lúc lưu. |

### `organizer_follows`

Ban tổ chức khách đang theo dõi.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Người theo dõi. |
| `organizer_id` | integer | có | PK; FK → `organizers` | Ban tổ chức. |
| `created_at` | timestamptz | có |  | Lúc bấm theo dõi. |

### `sale_reminders`

Lời nhắc khi sự kiện mở bán.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Người nhờ nhắc. |
| `event_id` | integer | có | PK; FK → `events` | Sự kiện. |
| `created_at` | timestamptz | có |  | Lúc đặt lời nhắc. |
| `sent_at` | timestamptz |  |  | Lúc gửi email. Trống là chưa gửi. |

## Đơn hàng và vé

### `coupons`

Mã giảm giá.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `code` | varchar(30) | có | PK | Mã nhập khi thanh toán. |
| `amount` | integer | có |  | Số tiền giảm (đồng). |
| `min_order` | integer | có |  | Giá trị đơn tối thiểu. |
| `active` | boolean | có |  | Còn dùng được hay không. |

### `orders`

Đơn hàng.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | varchar(20) | có | PK | Mã đơn. |
| `user_id` | integer | có | FK → `users` | Người đặt. |
| `event_id` | integer | có | FK → `shows` | Sự kiện. |
| `show_id` | varchar(13) | có | FK → `shows` | Suất. |
| `subtotal` | integer | có |  | Tiền vé trước giảm. |
| `discount` | integer | có |  | Số tiền giảm. |
| `coupon_code` | varchar(30) |  | FK → `coupons` | Mã giảm giá đã dùng. |
| `total` | integer | có |  | Số tiền phải trả. |
| `method` | varchar(10) |  |  | `qr`, `wallet`, `card`. |
| `buyer_name` | text |  |  | Tên người nhận vé. |
| `buyer_email` | varchar(254) |  |  | Email nhận vé. |
| `buyer_phone` | varchar(20) |  |  | Số điện thoại. |
| `status` | varchar(10) | có |  | `pending` giữ chỗ, `paid` đã trả, `refunded` đã hoàn, `cancelled` đã huỷ, `expired` hết hạn. |
| `created_at` | timestamptz | có |  | Lúc đặt. |
| `refunded_at` | timestamptz |  |  | Lúc hoàn tiền. |
| `kind` | varchar(10) | có |  | `primary` mua từ Ban tổ chức, `resale` mua lại từ khách khác, `gift` đơn 0 đồng của người được tặng vé. |
| `refund_amount` | integer |  |  | Số tiền thực hoàn, không vượt `total`. |
| `expires_at` | timestamptz |  |  | Hạn giữ chỗ. |

Quy tắc đáng chú ý:

- `total = subtotal - discount` và không âm.
- Đơn đang giữ chỗ phải có hạn giữ.
- Đơn đã qua bước giữ chỗ phải đủ thông tin người mua và cách trả tiền.

### `order_items`

Dòng đơn: mỗi hạng vé một dòng.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `order_id` | varchar(20) | có | PK; FK → `orders` | Đơn hàng. |
| `tier_id` | varchar(60) | có | PK; FK → `ticket_tiers` | Hạng vé. |
| `event_id` | integer | có | FK → `orders`, `ticket_tiers` | Sự kiện. |
| `price` | integer | có |  | Giá tại lúc mua. |
| `qty` | integer | có |  | Số lượng, lớn hơn 0. |

Quy tắc đáng chú ý:

- Vé và đơn phải cùng một sự kiện (khoá ngoại ghép).

### `tickets`

Vé điện tử, mỗi vé một mã check-in.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `code` | varchar(20) | có | PK | Mã trên vé, dùng để soát. |
| `order_id` | varchar(20) | có | FK → `orders` | Đơn sinh ra vé. |
| `event_id` | integer | có | FK → `orders`, `ticket_tiers` | Sự kiện. |
| `tier_id` | varchar(60) | có | FK → `ticket_tiers` | Hạng vé. |
| `price` | integer | có |  | Giá vé. |
| `seat_id` | varchar(30) |  |  | Ghế, nếu bán theo ghế. |
| `checked_in_at` | timestamptz |  |  | Lúc soát vé. Trống là chưa vào cổng. |
| `transferred_at` | timestamptz |  |  | Lúc bán lại thành công, vé này hết hiệu lực. |

### `ticket_gifts`

Vé đã tặng: mã cũ hết hiệu lực, người nhận có mã mới trong đơn loại `gift`.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `ticket_code` | varchar(20) | có | PK; FK → `tickets` | Mã vé cũ của người tặng. |
| `new_ticket_code` | varchar(20) | có | UNIQUE; FK → `tickets` | Mã vé mới của người nhận. |
| `from_contact` | varchar(254) | có |  | Liên hệ của người tặng, chụp lại lúc tặng. |
| `to_email` | varchar(254) | có |  | Email người nhận. |
| `created_at` | timestamptz | có |  | Lúc tặng. |

Quy tắc đáng chú ý:

- Mỗi vé cũ chỉ tặng một lần, mỗi mã mới chỉ sinh từ một vé.
- Xoá vé thì dòng tặng vé bị xoá theo.

### `refund_requests`

Yêu cầu hoàn tiền một đơn: khách gửi, Admin chuyển khoản rồi duyệt hoặc từ chối.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã yêu cầu. |
| `order_id` | varchar(20) | có | FK → `orders` | Đơn xin hoàn. |
| `reason` | varchar(20) | có |  | `date_changed` đổi lịch, `event_changed` sự kiện thay đổi, `payment_error` lỗi thanh toán, `other` lý do khác. |
| `detail` | text |  |  | Mô tả thêm. |
| `amount` | integer | có |  | Số tiền hoàn (đồng), lớn hơn 0. |
| `bank_name` | text | có |  | Ngân hàng nhận tiền. |
| `account_no` | varchar(20) | có |  | Số tài khoản nhận. |
| `account_name` | text | có |  | Tên chủ tài khoản. |
| `status` | varchar(10) | có |  | `pending` chờ duyệt, `paid` đã chuyển tiền, `rejected` từ chối, `cancelled` khách rút lại hoặc sự kiện huỷ. |
| `note` | text |  |  | Ghi chú khi xử lý. |
| `created_at` | timestamptz | có |  | Lúc gửi. |
| `processed_at` | timestamptz |  |  | Lúc xử lý xong. |
| `processed_by` | integer |  | FK → `users` | Admin xử lý. |

Quy tắc đáng chú ý:

- Mỗi đơn chỉ có một yêu cầu đang chờ.
- Yêu cầu đang chờ thì chưa có thời điểm xử lý; các trạng thái khác bắt buộc có.
- Từ chối thì phải ghi chú.
- Xoá đơn thì yêu cầu bị xoá theo.

## Giữ chỗ

### `tier_stock`

Kho vé theo từng suất và hạng.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `event_id` | integer | có | PK; FK → `shows`, `ticket_tiers` | Sự kiện. |
| `show_id` | varchar(13) | có | PK; FK → `shows` | Suất. |
| `tier_id` | varchar(60) | có | PK; FK → `ticket_tiers` | Hạng vé. |
| `capacity` | integer | có |  | Tổng số vé. |
| `presold` | integer | có |  | Đã bán trước khi có hệ thống. |
| `sold` | integer | có |  | Đã bán qua hệ thống. |

Quy tắc đáng chú ý:

- `presold + sold` không vượt `capacity`, nhờ vậy không bán quá vé.

### `seat_holds`

Ghế đã bị giữ hoặc đã bán của một suất.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `event_id` | integer | có | PK; FK → `shows`, `orders` | Sự kiện. |
| `show_id` | varchar(13) | có | PK; FK → `shows` | Suất. |
| `seat_id` | varchar(30) | có | PK | Ghế. |
| `order_id` | varchar(20) |  | FK → `orders` | Đơn đang giữ. Trống là ghế đã bán sẵn. |

Quy tắc đáng chú ý:

- Khoá chính gồm sự kiện, suất, ghế: hai đơn không thể lấy cùng một ghế.

### `event_queue`

Phòng chờ của sự kiện đông người mua.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | bigint | có | PK | Số thứ tự xếp hàng. |
| `event_id` | integer | có | FK → `events` | Sự kiện. |
| `user_id` | integer | có | FK → `users` | Người chờ. |
| `state` | varchar(7) | có |  | `waiting` đang xếp hàng, `active` đang mua. |
| `last_seen_at` | timestamptz | có |  | Lần cuối trang còn mở. |
| `ahead_at_join` | integer | có |  | Số người đứng trước lúc vào hàng. |
| `pick_until` | timestamptz |  |  | Hạn chọn vé. |
| `expires_at` | timestamptz |  |  | Lúc trả lại chỗ. |

Quy tắc đáng chú ý:

- Mỗi người chỉ có một chỗ cho mỗi sự kiện.

## Thanh toán chuyển khoản

### `bank_transactions`

Mỗi khoản tiền vào do SePay báo về.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã dòng. |
| `provider_id` | bigint | có | UNIQUE | Mã giao dịch phía SePay. |
| `order_id` | varchar(20) |  | FK → `orders` | Đơn khớp được, nếu có. |
| `amount` | bigint | có |  | Số tiền nhận. |
| `content` | varchar(500) | có |  | Nội dung chuyển khoản. |
| `reference` | varchar(100) |  |  | Mã tham chiếu ngân hàng. |
| `status` | varchar(10) | có |  | `matched` đã ra vé, `short` thiếu tiền, `late` quá hạn, `duplicate` trả trùng, `unknown` không rõ đơn. |
| `received_at` | timestamptz | có |  | Lúc nhận báo. |
| `resolution` | varchar(10) |  |  | `refunded` đã hoàn tay, `ignored` không phải tiền vé. |
| `resolved_at` | timestamptz |  |  | Lúc Admin xử lý. |
| `resolved_by` | integer |  | FK → `users` | Admin xử lý. |
| `resolution_note` | varchar(300) |  |  | Ghi chú. |

Quy tắc đáng chú ý:

- `provider_id` là duy nhất nên SePay gửi lại cũng không sinh vé hai lần.
- Khoản đã ra vé thì không được đánh dấu hoàn tiền hay bỏ qua.

## Bán lại vé

### `resale_listings`

Tin bán lại vé của khách.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | varchar(12) | có | PK | Mã tin. |
| `seller_id` | integer | có | FK → `users` | Người bán. |
| `event_id` | integer | có | FK → `shows`, `ticket_tiers` | Sự kiện. |
| `show_id` | varchar(13) | có | FK → `shows` | Suất. |
| `tier_id` | varchar(60) | có | FK → `ticket_tiers` | Hạng vé. |
| `price` | integer | có |  | Giá mỗi vé. |
| `allow_partial` | boolean | có |  | Cho mua lẻ một phần số vé hay không. |
| `status` | varchar(10) | có |  | `listed` đang bán, `sold` đã bán, `cancelled` đã gỡ. |
| `created_at` | timestamptz | có |  | Lúc đăng. |
| `closed_at` | timestamptz |  |  | Lúc đóng tin. Trống là đang bán. |
| `fee_pct` | smallint | có |  | Phần trăm phí người bán chịu (0 đến 50). |

Quy tắc đáng chú ý:

- Một tin gồm các vé cùng suất, cùng hạng. Giá không cao hơn giá gốc (kiểm ở backend).

### `resale_listing_tickets`

Từng vé trong một tin.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `listing_id` | varchar(12) | có | PK; FK → `resale_listings` | Tin bán. |
| `ticket_code` | varchar(20) | có | PK; FK → `tickets` | Vé đem bán. |
| `status` | varchar(10) | có |  | `listed`, `held` đang có người giữ, `sold`, `cancelled`. |
| `buyer_order_id` | varchar(20) |  | FK → `orders` | Đơn của người mua lại. |
| `new_ticket_code` | varchar(20) |  | FK → `tickets` | Vé mới cấp cho người mua. |
| `held_order_id` | varchar(20) |  | FK → `orders` | Đơn đang giữ vé này. |

Quy tắc đáng chú ý:

- Một vé chỉ nằm trong một tin đang mở (`uq_resale_ticket_listed`).

### `resale_earnings`

Tiền bán lại sàn giữ hộ người bán.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã dòng. |
| `listing_id` | varchar(12) | có | FK → `resale_listings` | Tin bán. |
| `order_id` | varchar(20) | có | FK → `orders`; UNIQUE | Đơn mua lại. |
| `seller_id` | integer | có | FK → `users` | Người bán. |
| `event_id` | integer | có | FK → `events` | Sự kiện. |
| `qty` | integer | có |  | Số vé. |
| `gross` | integer | có |  | Tiền người mua trả. |
| `fee` | integer | có |  | Phí sàn. |
| `net` | integer | có |  | Người bán nhận. |
| `created_at` | timestamptz | có |  | Thời điểm tạo dòng. |

Quy tắc đáng chú ý:

- Mỗi đơn mua lại chỉ có một dòng.
- `net = gross - fee`.

### `seller_payout_accounts`

Tài khoản ngân hàng nhận tiền bán lại vé, lưu một lần cho mỗi người bán.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `user_id` | integer | có | PK; FK → `users` | Người bán. |
| `bank_name` | text | có |  | Tên ngân hàng. |
| `bank_account_number` | text | có |  | Số tài khoản, 6 đến 20 chữ số. |
| `bank_account_holder` | text | có |  | Tên chủ tài khoản. |
| `updated_at` | timestamptz | có |  | Lần lưu gần nhất. |

Quy tắc đáng chú ý:

- Yêu cầu rút tiền chụp lại tài khoản lúc gửi, nên đổi tài khoản không làm đổi yêu cầu cũ.

### `resale_withdrawals`

Yêu cầu rút tiền bán lại của khách.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã yêu cầu. |
| `user_id` | integer | có | FK → `users` | Người rút. |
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

- Từ chối thì phải ghi lý do.

## Câu hỏi khi đặt vé

### `event_questions`

Câu hỏi Ban tổ chức đặt cho người mua.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `event_id` | integer | có | PK; FK → `events` | Sự kiện. |
| `id` | varchar(30) | có | PK | Mã câu hỏi. |
| `kind` | varchar(10) | có |  | `consent` đồng ý, `text` nhập chữ, `choice` chọn một, `multi` chọn nhiều. |
| `label` | text | có |  | Nội dung hỏi. |
| `help` | text |  |  | Gợi ý thêm. |
| `required` | boolean | có |  | Bắt buộc trả lời hay không. |
| `options` | jsonb |  |  | Các lựa chọn. |
| `sort_order` | integer | có |  | Thứ tự. |

Quy tắc đáng chú ý:

- Câu chọn một hoặc nhiều phải có danh sách lựa chọn.

### `order_answers`

Câu trả lời theo đơn.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `order_id` | varchar(20) | có | PK; FK → `orders` | Đơn hàng. |
| `question_id` | varchar(30) | có | PK; FK → `event_questions` | Câu hỏi. |
| `event_id` | integer | có | FK → `orders`, `event_questions` | Sự kiện. |
| `value` | text | có |  | Câu trả lời. |
| `label_snapshot` | text | có |  | Nội dung câu hỏi tại lúc trả lời. |

Quy tắc đáng chú ý:

- Câu hỏi đã có người trả lời thì không xoá được.

## Quản trị

### `admin_audit_log`

Nhật ký thao tác của Admin.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã dòng. |
| `admin_id` | integer |  | FK → `users` | Admin thực hiện. |
| `action` | varchar(30) | có |  | Loại thao tác, ví dụ duyệt sự kiện, khoá tài khoản. |
| `target_type` | varchar(20) | có |  | Loại đối tượng bị tác động. |
| `target_id` | varchar(40) | có |  | Mã đối tượng. |
| `summary` | text | có |  | Mô tả ngắn. |
| `created_at` | timestamptz | có |  | Lúc thực hiện. |

Quy tắc đáng chú ý:

- Chỉ nhận các loại thao tác trong danh sách của ràng buộc `ck_admin_audit_action`.

### `event_reports`

Khách báo cáo sự kiện vi phạm để Admin xem và xử lý.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `id` | integer | có | PK | Mã báo cáo. |
| `event_id` | integer | có | FK → `events` | Sự kiện bị báo cáo. |
| `user_id` | integer | có | FK → `users` | Người gửi báo cáo. |
| `reason` | varchar(20) | có |  | `scam` lừa đảo, `wrong_info` sai thông tin, `inappropriate` nội dung không phù hợp, `copyright` vi phạm bản quyền, `other` lý do khác. |
| `detail` | text |  |  | Mô tả thêm, tối đa 1000 ký tự. |
| `created_at` | timestamptz | có |  | Lúc gửi. |
| `resolved_at` | timestamptz |  |  | Lúc Admin đánh dấu đã xử lý. Trống là đang chờ. |
| `resolved_by` | integer |  | FK → `users` | Admin đã xử lý. |

Quy tắc đáng chú ý:

- Mỗi tài khoản chỉ báo cáo một sự kiện một lần.
- Chọn lý do `other` thì phải mô tả ít nhất 10 ký tự (kiểm tra ở backend).
- Đánh dấu đã xử lý không tự gỡ sự kiện.
- Xoá sự kiện hoặc tài khoản người gửi thì báo cáo bị xoá theo.

### `rate_counters`

Bộ đếm hạn mức gọi API và khoá đăng nhập, chung cho mọi tiến trình backend.

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `key` | varchar(64) | có | PK | SHA-256 của tên hạn mức kèm IP hoặc tài khoản, nên không lộ IP hay email. |
| `hits` | integer | có |  | Số lần đã gọi, hoặc số lần đăng nhập sai. |
| `until` | timestamptz | có |  | Lúc hết cửa sổ đếm, hoặc lúc hết khoá đăng nhập. |

- Dòng hết hạn quá một ngày được vòng dọn nền xoá.

### `uploaded_files`

Ảnh người dùng đã tải lên, để giới hạn tổng dung lượng mỗi tài khoản (200 MB, kiểm tra ở backend).

| Cột | Kiểu | Bắt buộc | Khoá | Ý nghĩa |
|---|---|---|---|---|
| `name` | varchar(40) | có | PK | Tên file do máy chủ sinh. |
| `user_id` | integer |  | FK → `users` | Người tải lên. Trống khi tài khoản đã bị xoá. |
| `bytes` | integer | có |  | Dung lượng, lớn hơn 0. |
| `created_at` | timestamptz | có |  | Lúc tải lên. |

- Ảnh tải lên trước migration 0037 không có trong bảng nên không tính vào hạn mức.

## View

### `v_event_sales`

Số vé bán và doanh thu theo sự kiện, suất, hạng. Chỉ tính đơn `paid` loại `primary`.

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| `event_id` | integer | Sự kiện. |
| `show_id` | varchar(13) | Suất. |
| `tier_id` | varchar(60) | Hạng vé. |
| `sold` | bigint | Số vé đã bán. |
| `revenue` | bigint | Doanh thu (đồng). |

### `v_daily_revenue`

Doanh thu và số vé theo Ban tổ chức và ngày, dùng trong báo cáo của Ban tổ chức.

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| `organizer_id` | integer | Ban tổ chức. |
| `day` | date | Ngày đặt đơn theo giờ Việt Nam. |
| `revenue` | bigint | Doanh thu (đồng). |
| `tickets` | bigint | Số vé bán trong ngày. |
