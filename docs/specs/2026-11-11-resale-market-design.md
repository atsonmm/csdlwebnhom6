# Chợ vé bán lại (resale) — thiết kế

Ngày: 2026-11-11 · Trạng thái: chờ duyệt

## 1. Mục đích

Thay phần "bán lại vé" đang là **dữ liệu giả** (cột `events.resale_count` cố định, khối "Bán lại vé" trên trang chủ
lấy từ `home_slots` section `resale`) bằng một **chợ vé sang tay thật**: khách đã mua vé đăng bán lại, khách khác mua,
vé được chuyển nhượng với mã check-in mới.

Lý do: thông báo môn học cấm dữ liệu giả trên giao diện; đồng thời chuyển nhượng vé là chỗ thể hiện tốt phần chấm
CSDL (ràng buộc, transaction, tranh chấp đồng thời thật với 2 kết nối, index + EXPLAIN).

Mẫu tham khảo: trang resale của Ticketbox (`WeB/bantochucticketbox/Screenshot 2026-11-11 095154.png`, `…095158.png`):
thẻ sự kiện (poster + giờ + địa điểm) phía trên, lưới thẻ tin bán lại phía dưới (khu + chấm màu, nhãn Bán lẻ / Không bán
lẻ, mã RSL…, số lượng, suất diễn, giá mỗi vé), nút chọn suất + Bộ lọc.

## 2. Mục tiêu / không làm / tránh

Mục tiêu
- Người bán đăng bán vé của mình, gỡ tin, xem tiền đã bán được.
- Người mua xem tin bán lại **của một sự kiện**, lọc / sắp xếp, mua (cả tin hoặc mua lẻ), nhận vé mã mới.
- Hai người mua cùng lúc một vé → chỉ một người được, người kia nhận 409.

Không làm
- Phí sàn (miễn phí), ví / rút tiền cho người bán (tiền bán lại chỉ hiển thị, thanh toán vẫn mô phỏng như đặt vé thường).
- Trả giá, đấu giá, chat giữa người mua và người bán.
- Trang "chợ chung" liệt kê mọi sự kiện có vé bán lại.

Tránh (coi là hỏng dù chạy được)
- Giá bán lại **cao hơn giá gốc** lọt qua được.
- Một vé vừa đang đăng bán vừa soát vé vào cổng được, hoặc cả mã cũ lẫn mã mới đều vào được.
- Doanh thu / số vé đã bán của ban tổ chức bị cộng thêm do bán lại.

## 3. Quyết định của người dùng

- Làm **chợ bán lại thật** (không chỉ giao diện).
- **Giá bán lại ≤ giá gốc** của vé (giá trên vé `tickets.price`).
- **Người bán**: thêm mục **"Bán lại vé"** trên header, nằm **bên trái "Tạo sự kiện"** → trang người bán.
- **Người mua**: mục **"Vé bán lại"** trên thanh danh mục (cạnh Tất cả · Nhạc sống · …) **chỉ hiện khi đang ở một sự
  kiện cụ thể** (trang sự kiện / trang vé bán lại của sự kiện), dẫn tới trang vé bán lại của sự kiện đó. **Không** hiện
  ở trang chủ; khối "Bán lại vé" giả trên trang chủ bị bỏ.
- Đồng ý các đề xuất: vé đang đăng bán bị **khoá** (ẩn QR, cổng từ chối), tin tự đóng khi suất diễn bắt đầu, không
  phí, người bán thấy "Đã bán lại · nhận X ₫", bán lại không tính vào doanh thu ban tổ chức.
- Mô hình dữ liệu: **cách 1** (bảng tin bán riêng; mua xong tạo đơn mới + vé mới, vé cũ ghi "đã chuyển nhượng").

## 4. Các cách đã cân nhắc

1. **Bảng tin bán + đơn mới khi mua (đã chọn)** — giữ lịch sử, "Vé của tôi" hai bên đúng, báo cáo chỉ cần lọc đơn bán
   lại; tranh chấp xử lý bằng khoá dòng tin + UPDATE có điều kiện.
2. Chuyển thẳng vé sang đơn người mua (đổi `order_id`, mã) — ít bảng nhưng mất lịch sử, khó đối soát.
3. Một bảng tin bán, danh sách vé trong cột mảng — không có khoá ngoại / ràng buộc từng vé, khó khoá khi mua lẻ.

## 5. Dữ liệu (migration 0016, chạy trên DB đã có dữ liệu)

`resale_listings` — một tin bán
| cột | kiểu | ghi chú |
|---|---|---|
| id | varchar(12) PK | `RSL` + 9 chữ số ngẫu nhiên |
| seller_id | FK users | |
| event_id, show_id | FK shows | suất của các vé |
| tier_id | FK ticket_tiers(event_id, id) | **một tin = một hạng vé** (một khu) → thẻ có đúng một màu / tên khu |
| price | int, CHECK > 0 | giá mỗi vé; ≤ giá gốc kiểm ở service (mọi vé trong tin cùng hạng) |
| allow_partial | bool | true = cho mua lẻ |
| status | `listed` / `sold` / `cancelled` | `sold` khi hết vé trong tin |
| created_at, closed_at | timestamptz | |

`resale_listing_tickets` — vé trong tin
| cột | kiểu | ghi chú |
|---|---|---|
| listing_id, ticket_code | PK; FK listings, FK tickets | |
| status | `listed` / `sold` / `cancelled` | |
| buyer_order_id | FK orders, null | đơn bán lại đã mua vé này |
| new_ticket_code | FK tickets, null | vé mới của người mua |

Ràng buộc: CHECK `(status = 'sold') = (buyer_order_id IS NOT NULL AND new_ticket_code IS NOT NULL)`;
**unique index một phần** `(ticket_code) WHERE status = 'listed'` → một vé không thể nằm ở hai tin đang mở.

Cột thêm
- `orders.kind` varchar(10) NOT NULL DEFAULT `'primary'`, CHECK IN (`primary`, `resale`). Đơn bán lại: không mã giảm
  giá, discount 0, total = giá × số vé.
- `tickets.transferred_at` timestamptz null — vé cũ đã chuyển nhượng (không còn hiệu lực).
- Bỏ `events.resale_count` (số giả); bỏ dòng `home_slots` section `resale` và giá trị `resale` trong CHECK section.

Index: `resale_listings (event_id, show_id, status, price)` cho trang danh sách; ghi EXPLAIN ANALYZE vào
`database/docs/hieu-nang.md`. Đếm vé đang bán lại của một sự kiện = COUNT vé `listed` thuộc tin `listed` của suất chưa
bắt đầu (dùng cho số "N vé bán lại" ở trang sự kiện).

## 6. Quy tắc nghiệp vụ

Đăng bán (người bán)
- Chỉ vé của **chính mình** (đơn `paid`, thuộc user), **chưa soát** (`checked_in_at` null), **chưa chuyển nhượng**,
  không nằm trong tin đang mở, suất **chưa bắt đầu**, sự kiện không bị huỷ.
- Mọi vé trong một tin **cùng suất và cùng hạng vé** (có thể đến từ nhiều đơn của cùng người bán).
- Giá mỗi vé: 10.000 ₫ ≤ giá ≤ giá gốc thấp nhất của các vé trong tin. Sai → 400 với câu báo rõ ("Giá bán lại không
  được cao hơn giá gốc 2.500.000 ₫").
- Tin có từ 1 đến 10 vé.

Khoá vé đang bán
- Vé `listed`: "Vé của tôi" ẩn QR, hiện nhãn "Đang bán lại · RSL…"; soát vé ở cổng trả lỗi "Vé đang được đăng bán lại".
- Vé đã chuyển nhượng (`transferred_at` có giá trị): ẩn QR, nhãn "Đã bán lại · nhận X ₫"; cổng trả lỗi "Vé đã chuyển
  nhượng cho người khác".

Gỡ tin: người bán gỡ bất cứ lúc nào; các vé còn `listed` → `cancelled`, tin → `cancelled` (vé đã bán giữ nguyên).

Hết hạn: tin của suất đã bắt đầu coi như đóng — không hiện, không mua được (tính lúc đọc, không cần job), và vé
trong tin đó **hết bị khoá** (người bán vẫn vào cổng được bằng vé của mình).

Mua (người mua)
- Không mua tin của chính mình (400). Phải đăng nhập.
- `allow_partial = false` → phải mua **tất cả vé còn lại** trong tin. `true` → chọn số lượng 1..còn lại; hạng bán theo
  ghế thì chọn **đúng ghế** (danh sách ghế của tin, hiển thị kiểu A-1).
- Thanh toán mô phỏng như đặt vé thường (qr / wallet / card + thông tin người nhận), không dùng mã giảm giá.
- Kết quả: đơn `kind = 'resale'` cho người mua; mỗi vé mua → một vé **mã mới** (cùng tier, seat, `price` = giá gốc
  của vé để vé in giữ giá trị gốc — *quyết định của người viết, xem §10*); vé cũ `transferred_at = now()`;
  dòng `resale_listing_tickets` → `sold` + buyer_order_id + new_ticket_code; tin hết vé → `sold`.
- Ghế: `seat_holds.order_id` chuyển sang đơn của người mua (ghế vẫn tính là đã bán, kho không đổi).
- Kho (`tier_stock`) **không đổi**.

Tranh chấp (transaction, một lần commit)
1. `SELECT … FROM resale_listings WHERE id = :id FOR UPDATE` (người mua cùng tin xếp hàng tại đây).
2. Kiểm tra tin còn `listed`, suất chưa bắt đầu; lấy vé `listed` cần mua (theo số lượng hoặc theo ghế).
3. `UPDATE resale_listing_tickets SET status='sold', … WHERE listing_id=:id AND ticket_code = ANY(:codes)
   AND status='listed' RETURNING ticket_code` — thiếu dòng → rollback, **409** "Vé vừa được người khác mua".
4. Tạo đơn + vé mới, đánh dấu vé cũ, chuyển seat_holds, commit.
- Đăng bán đồng thời cùng một vé: unique index một phần chặn → 409 "Vé đã nằm trong tin bán khác".
- Người bán gỡ tin đúng lúc có người mua: gỡ tin cũng khoá dòng tin `FOR UPDATE` → một trong hai thắng.
- Test pytest với **2 kết nối thật** (thread + barrier) cho cả 3 trường hợp.

Báo cáo / các chỗ khác phải sửa
- Mọi tính doanh thu, số đơn, khách hàng, phí sàn, rút tiền, top khách, 8 truy vấn SQL… của ban tổ chức / admin:
  chỉ tính `orders.kind = 'primary'`.
- Mọi đếm / liệt kê **vé** (sổ đơn, soát vé, vé đã soát, báo cáo theo hạng): vé hiệu lực = `transferred_at IS NULL`;
  vé bán lại (vé mới của người mua) vẫn soát được ở cổng và hiện trong danh sách soát vé của ban tổ chức.
- Sổ đơn của ban tổ chức: đơn bán lại hiện riêng với nhãn "Bán lại" (không cộng tiền).
- Huỷ sự kiện (hoàn tiền mọi đơn `paid`): đóng mọi tin đang mở (`cancelled`); đơn bán lại cũng được hoàn
  (`refunded`). Thanh toán là mô phỏng nên chấp nhận đơn gốc của người bán cũng bị hoàn — ghi rõ là giản lược.

## 7. API (FastAPI, theo layout router → controller → service)

| Method | Path | Ghi chú |
|---|---|---|
| GET | `/api/events/{slug}/resale?show=&tier=&sort=price_asc\|price_desc\|newest&partial=1` | công khai; `{event (thẻ đầu trang), shows, tiers (có tin), listings:[{id, tier{id,name,color}, allowPartial, qty, seats:[label A-1], show, price, originalPrice, discountPct, sellerIsMe}]}` |
| GET | `/api/resale/mine` | đăng nhập; `{eligible:[{orderId, event, show, tier, tickets:[{code, seat, price}]}], listings:[…, soldQty, earned], earnedTotal}` |
| POST | `/api/resale/listings` | `{ticketCodes[], price, allowPartial}` → 201 `{listing}`; 400 / 409 |
| DELETE | `/api/resale/listings/{id}` | chỉ người bán; 404 / 409 (đã đóng) |
| POST | `/api/resale/listings/{id}/buy` | `{qty? , ticketCodes?, method, buyer}` → 201 `{order}` (như POST /orders); 400 / 409 |

- `GET /api/events/{slug}` thêm `resaleCount` tính thật (thay cột cũ) để trang sự kiện hiện "N vé đang bán lại".
- `GET /api/orders` (Vé của tôi): mỗi vé thêm `resale: {status:'listed'|'sold', listingId, price}` nếu có, và đơn có `kind`.
- Lỗi theo dạng `{error}` như các API khác. Ghi tài liệu vào `docs/FRONTEND_FEATURES_GUIDE.md` (mục mới).

## 8. Giao diện

Header (người bán): link **"Bán lại vé"** bên trái "Tạo sự kiện" → `/ban-lai-ve` (cần đăng nhập, chưa đăng nhập thì
LoginGate). Trang gồm:
- "Vé có thể bán lại": nhóm theo sự kiện / suất / hạng; tick vé, nhập giá (gợi ý = giá gốc, hiện giá gốc ngay cạnh,
  chặn ngay trên giao diện khi vượt), bật/tắt "Cho mua lẻ", nút "Đăng bán".
- "Tin đang bán": thẻ giống thẻ người mua thấy + "Gỡ tin"; "Đã bán": tin đã bán / bán một phần với số tiền nhận.
- Tổng "Đã nhận từ bán lại".

Thanh danh mục (người mua): khi URL là `/su-kien/:slug` hoặc `/su-kien/:slug/ban-lai`, thêm mục **"Vé bán lại"** (kèm
số vé nếu > 0) → `/su-kien/:slug/ban-lai`; ở trang khác không hiện. Ô "N vé đang bán lại" sẵn có trên trang sự kiện
(EventHero / EventPage) dùng số thật và cũng dẫn tới trang này.

Trang `/su-kien/:slug/ban-lai` (theo mẫu, có cải tiến):
- Thẻ sự kiện kiểu vé xé (poster phải, nhãn "Bán lại vé", tên, giờ, địa điểm).
- "Danh sách vé bán lại" + chọn suất + bộ lọc: khu (hạng), chỉ tin cho mua lẻ, sắp xếp giá ↑ / ↓ / mới nhất.
- Lưới thẻ: chấm màu + tên khu (không cắt chữ vô nghĩa — xuống dòng tối đa 2 dòng), nhãn "Mua lẻ" / "Mua cả tin",
  mã RSL…, số lượng, ghế (A-1, A-2) nếu là vé ghế, suất, **giá mỗi vé + giá gốc gạch ngang + % rẻ hơn** (bằng giá gốc thì
  ghi "bằng giá gốc"), nút "Mua". Tin của chính mình ghi "Tin của bạn", không có nút mua.
- Trống → câu báo + gợi ý mua vé thường nếu sự kiện còn bán.
- Bấm "Mua" → hộp thoại: chọn số lượng / ghế (nếu mua lẻ), tổng tiền → bước thanh toán (dùng lại PaymentStep +
  thông tin người nhận) → màn hoàn tất với vé điện tử mã mới (dùng lại ETicket). 409 → báo "vừa được người khác mua",
  tải lại danh sách.
- Bám quy ước Q2: logic trong hooks / services (`useResale…`), component trình bày mỏng để nhóm dễ làm lại giao diện.

Bỏ: `components/sections/ResaleMarket.jsx`, `ResaleCard` (nếu không dùng lại) khỏi trang chủ; mục "Bán lại vé" trong
`moreNav` (menu điện thoại) đổi thành link `/ban-lai-ve` của người bán.

Vé của tôi: vé đang bán → nhãn "Đang bán lại" + ẩn QR + link "Quản lý tin"; vé đã chuyển → nhãn "Đã bán lại"; đơn
mua lại → nhãn "Mua lại".

## 9. Dữ liệu demo & kiểm thử

- `python -m app.seed --demo`: tạo vài tin bán lại thật từ đơn của khach1..5 (qua service, đúng luật giá) để các trang
  không trống khi chấm.
- pytest: luật đăng bán (sở hữu, đã soát, đã chuyển, giá > gốc, khác hạng/suất, tin của mình), mua (cả tin / mua lẻ /
  theo ghế), soát vé từ chối vé đang bán + vé đã chuyển, vé mới soát được, báo cáo không đổi sau bán lại, huỷ sự kiện,
  3 test tranh chấp 2 kết nối, migration 0016 trên DB cũ có dữ liệu (cột resale_count bị bỏ, đơn cũ kind = primary).
- vitest: trang người bán (chặn giá > gốc), trang bán lại sự kiện (lọc / sắp xếp, mua lẻ, 409), mục "Vé bán lại" chỉ
  hiện ở trang sự kiện.

## 10. Để người làm tự quyết (đã ghi là quyết định của người viết)

- Vé mới của người mua giữ `price` = giá gốc (để vé in và báo cáo theo hạng không đổi); tiền người mua trả nằm ở
  `order_items.price` / `orders.total` của đơn bán lại.
- Mã RSL: `RSL` + 9 chữ số, sinh lại nếu trùng.
- Giới hạn 1–10 vé mỗi tin; giá tối thiểu 10.000 ₫ (giống luật giá hạng vé).
- Cách hiển thị chi tiết (màu, bo góc) theo phong cách hiện có của dự án, nền tối giống mẫu cho phần danh sách.
