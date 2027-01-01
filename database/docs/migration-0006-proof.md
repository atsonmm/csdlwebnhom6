# Biên bản chạy migration 0006 trên CSDL đã có dữ liệu

Minh chứng học phần mục III.6. Mô tả thay đổi, kiểm tra dữ liệu cũ và phương án hạ phiên bản: [migration-0006.md](migration-0006.md).

- Thời điểm: 2027-01-01 21:08:56 +0700
- CSDL: `ticketnow_mig` · PostgreSQL 18.7 · Windows 11
- Lệnh: `cd backend && .venv/Scripts/python.exe -m alembic upgrade 0006` (sinh bởi script ghi biên bản, chạy 4.19 s)
- Phiên bản: `0005` → `0006`
- Kết luận: **số dòng và phân bố trạng thái KHÔNG đổi**

## Số dòng trước / sau

| Bảng | Trước | Sau |
|---|---:|---:|
| `users` | 60 | 60 |
| `organizers` | 0 | 0 |
| `events` | 41 | 41 |
| `shows` | 45 | 45 |
| `ticket_tiers` | 214 | 214 |
| `tier_stock` | 201 | 201 |
| `seat_holds` | 850 | 850 |
| `orders` | 60 | 60 |
| `order_items` | 60 | 60 |
| `tickets` | 120 | 120 |

## Trạng thái sự kiện / đơn trước → sau

| Bảng | Trạng thái | Trước | Sau |
|---|---|---:|---:|
| events | `approved` | 41 | 41 |
| orders | `paid` | 54 | 54 |
| orders | `refunded` | 6 | 6 |

## Cột mới (đều cho phép NULL, dữ liệu cũ để NULL)

| Bảng | Cột | Kiểu | NULL |
|---|---|---|---|
| events | `cancel_reason` | text | YES |
| events | `cancelled_at` | timestamp with time zone | YES |
| events | `cancelled_by` | character varying | YES |
| orders | `refunded_at` | timestamp with time zone | YES |

Dòng cũ có giá trị ở cột mới: events = 0, orders = 0 (mong đợi 0, 0).

## Ràng buộc sau nâng cấp

- `ck_events_cancel_fields`: `CHECK ((((status)::text = 'cancelled'::text) = ((cancelled_at IS NOT NULL) AND (cancelled_by IS NOT NULL) AND (cancel_reason IS NOT NULL))))`
- `ck_events_cancelled_by`: `CHECK (((cancelled_by)::text = ANY ((ARRAY['organizer'::character varying, 'admin'::character varying])::text[])))`
- `ck_events_status`: `CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[])))`
- `ck_orders_refunded_at`: `CHECK (((refunded_at IS NULL) OR ((status)::text = 'refunded'::text)))`

## Đầu ra Alembic

```
INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.
INFO  [alembic.runtime.migration] Will assume transactional DDL.
INFO  [alembic.runtime.migration] Running upgrade 0005 -> 0006, event_cancel: huỷ sự kiện (status 'cancelled' + lý do/thời điểm/người huỷ) và thời điểm hoàn tiền của đơn
```
