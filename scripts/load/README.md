# Thử tải (k6)

**Chỉ chạy với bản Docker trên máy mình.** Địa chỉ trong kịch bản là tên dịch vụ nội bộ (`frontend`, `backend`), không phải web thật.
Dội request vào web thật có thể làm sập web và vi phạm quy định của nhà cung cấp máy chủ.

`<mạng>` là mạng của compose, xem bằng `docker network ls` (thường là `ticketnow_default`).

| Kịch bản | Việc | Lệnh (chạy trong thư mục này) |
|---|---|---|
| `khach_thuong.js` | 5 khách xem trang chủ, trang sự kiện, số vé còn lại; chạy cùng lúc với kịch bản dưới để đo khách thường có bị ảnh hưởng không | `docker run --rm --network <mạng> -v "$PWD:/s" grafana/k6 run /s/khach_thuong.js` |
| `doi_request.js` | Một IP dội request. `-e V=200` số kết nối, `-e K=ne` dùng URL ngẫu nhiên để né bộ nhớ đệm. Mở nhiều container = nhiều IP | `docker run --rm --network <mạng> -e V=200 -v "$PWD:/s" grafana/k6 run /s/doi_request.js` |
| `tranh_ve.js` | 300 khách vào hàng chờ, giữ và trả tiền cho cùng một hạng vé. Gọi thẳng backend vì mọi khách giả chung một IP | nạp dữ liệu ở dưới, rồi `docker run --rm --network <mạng> -e CK=tn_session -v "$PWD:/s" grafana/k6 run /s/tranh_ve.js` |

Dữ liệu cho `tranh_ve.js` (suất `20270112-2000` là ngày của dữ liệu mẫu, đổi trong kịch bản nếu đã dời ngày):

```sql
-- hạng svip-1 còn đúng 100 vé (bán sẵn 10)
UPDATE ticket_tiers SET capacity = 110 WHERE event_id = (SELECT id FROM events WHERE slug = 'da-quang-live-show') AND id = 'svip-1';
UPDATE tier_stock SET capacity = 110, sold = 0 WHERE event_id = (SELECT id FROM events WHERE slug = 'da-quang-live-show') AND tier_id = 'svip-1';
INSERT INTO users (name, email, password_hash) SELECT 'Khách Thử', 'tai' || g || '@example.com', 'x' FROM generate_series(1, 300) g;
INSERT INTO sessions SELECT encode(sha256(('tai-' || substr(email, 4, position('@' IN email) - 4))::bytea), 'hex'), id, now() + interval '1 day'
  FROM users WHERE email LIKE 'tai%@example.com';
```

Kết quả đo ngày 01/01/2027: `docs/KIEM_THU_BAO_MAT.md`, mục "Chống DoS và quá tải".
