# Biên bản sao lưu & khôi phục (học phần — backup/restore đã chạy thử)

## Công cụ

- Script: `backend/scripts/backup_restore.py`, dùng `pg_dump` / `pg_restore` của PostgreSQL 18. Đường dẫn tới hai lệnh này đặt qua biến `PG_BIN` (mặc định `C:/Program Files/PostgreSQL/18/bin`).
- **`backup`**:
  - đếm `count(*)` thật của mọi bảng trong schema `public` và ghi lại phiên bản `alembic_version`;
  - chạy `pg_dump -Fc --no-owner --no-privileges` (định dạng custom, có nén);
  - ghi kết quả đếm vào file `<bản sao lưu>.counts.json` nằm cạnh bản sao lưu.
- **`restore`**:
  - chạy `pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error` vào CSDL đích. `--clean` giúp chạy lại được trên một CSDL đã có dữ liệu cũ; `--exit-on-error` làm lệnh dừng ngay khi có lỗi thay vì bỏ qua;
  - sau đó so số dòng **từng bảng** với file đếm. Lệnh trả mã thoát 0 khi khớp, 1 khi không khớp.
- **`verify`**: chỉ so số dòng, không khôi phục.
- Bản sao lưu nằm trong `.data/backups/`. Thư mục này đã được gitignore, nên dữ liệu không bị đưa lên GitHub.
- CSDL đích `ticketnow_restore` được tạo trống, do role `ticketnow` sở hữu, bằng `database/create_extra_dbs.sql`.

```bash
cd backend
B=postgresql+psycopg://ticketnow:ticketnow@localhost:5432
.venv/Scripts/python.exe scripts/backup_restore.py backup  --database-url $B/ticketnow
.venv/Scripts/python.exe scripts/backup_restore.py restore --file ../.data/backups/<tên>.dump --database-url $B/ticketnow_restore
```

## Lần chạy ngày 2027-01-01 (migration 0036)

PostgreSQL 18.7 trên server tạm dựng riêng. Cả hai lần đều khôi phục vào `ticketnow_restore`; lần 2 ghi đè dữ liệu của lần 1 (`--clean`). Script trả mã thoát 0 và báo **"KHỚP — mọi bảng giữ nguyên số dòng"** ở cả hai lần.

| | Bộ demo `ticketnow` | Bộ lớn `ticketnow_large` |
|---|---:|---:|
| Tổng số dòng | 5 575 | 533 737 |
| Kích thước `.dump` | 0,2 MB | 9,0 MB |
| Thời gian `pg_dump` | 0,74 s | 4,68 s |
| Thời gian `pg_restore` | 1,8 s | 13,9 s |
| `orders` | 37 | 100 000 |
| `order_items` | 37 | 133 190 |
| `tickets` | 61 | 255 908 |
| `users` | 5 | 12 060 |
| `wards` | 3 321 | 3 321 |

**Kiểm thêm nội dung**, không chỉ số dòng. Mỗi giá trị dưới đây giống nhau giữa CSDL gốc và CSDL khôi phục:

| Chỉ số | `ticketnow` | `ticketnow_large` |
|---|---|---|
| MD5 `orders` | `481dae83c68d34bcd60cf53e4b390e4f` | `889f6bebb39ab19fac8337997293cae1` |
| MD5 `tickets` | `f2f6beed13ce3525e545e6c128efd5cf` | `889abb0ee27b4eb3a368efd8c7df558a` |
| MD5 `users` | `be8d086ed4ee98800da7b07616b31d0e` | `cab8e3ed1e7a02de518d77bad4031ca7` |
| MD5 `events` | `d1834ebe3982dae88249c92ad2edb144` | `b93487c8c2517cb35ec1bf791b83081d` |
| `sum(orders.total)` (₫) | 68 140 000 | 120 387 600 000 |
| Số VIEW / chỉ mục / ràng buộc trong `public` | 2 / 81 / 430 | 2 / 81 / 430 |
| Extension `pg_trgm` | có | có |
| Sequence `users_id_seq` / `events_id_seq` | 5 / 41 | 12060 / 441 |

## Tệp tải lên

Ảnh đại diện, logo, ảnh sự kiện nằm ở `UPLOAD_DIR` (mặc định `.data/uploads`, Docker là `/data/uploads`), **không nằm trong bản dump**, nên phải sao lưu riêng. `backup_restore.py` chỉ lo CSDL.

Thử ngày 2027-01-01 với bộ demo: lưu 5 ảnh đại diện qua `uploads.save_image`, nén thư mục thành zip rồi giải nén sang thư mục khác.

- 5/5 tệp có SHA-256 khớp.
- 5/5 `avatar_url` trong CSDL đã khôi phục trỏ tới tệp có thật trong thư mục khôi phục.

## Kết luận & quy trình đề xuất khi triển khai (3 máy ảo)

- Sao lưu và khôi phục bằng `pg_dump -Fc` / `pg_restore` đã chạy thử thành công ở hai quy mô: 5 575 dòng và 533 737 dòng. Dữ liệu, view, chỉ mục, ràng buộc, extension và sequence đều được giữ nguyên.
- Trên máy ảo CSDL, chạy `backup` theo lịch, ví dụ hằng đêm bằng cron hoặc Task Scheduler. Chép bản `.dump` cùng file `.counts.json` sang ổ hoặc máy lưu trữ riêng, kèm bản nén của thư mục tệp tải lên.
- Khi cần khôi phục:
  1. tạo CSDL trống;
  2. chạy `restore`;
  3. chỉ trỏ ứng dụng sang CSDL mới khi lệnh trả mã thoát 0.
- Trước mỗi lần migrate CSDL dev hay production, sao lưu trước. Lần nâng dev 0006 → 0008 ngày 2026-11-08 đã có bản sao lưu `ticketnow_20261108-173112.dump` (ở 0006).
