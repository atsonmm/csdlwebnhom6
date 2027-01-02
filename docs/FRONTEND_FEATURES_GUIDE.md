# TicketNow — Bản đồ tính năng Frontend

Tài liệu này liệt kê **toàn bộ tính năng giao diện** của TicketNow theo ba nhóm: đã xong, đang làm, sắp làm. Mỗi tính năng ghi rõ màn hình hoặc component nằm ở đâu, có những nút, form, bảng và trạng thái nào, và gọi API nào. Dùng tài liệu này làm "kim chỉ nam" khi tự thiết kế lại giao diện: giữ nguyên **hợp đồng dữ liệu** (API và trạng thái), còn bố cục, màu sắc, chữ và component thì tuỳ ý thay.

> Cập nhật: 2026-11-09 — giao diện TẠM (bản demo hiện tại) đã nối đủ các API của mục 2 để bấm thử thật; nhóm vẫn thay bằng giao diện mới, giữ nguyên hợp đồng API.
> Trước đó: 2026-11-08, sau Task F4 của plan (phần máy chủ) `docs/plans/2026-11-07-organizer-dashboard-phase-2.md`.
> Mọi API đều có tiền tố `/api`. Frontend gọi qua `api(path, { method, body })` trong `frontend/src/services/api.js`; lỗi luôn có dạng `{"error": "<câu tiếng Việt>"}` và hiện thẳng câu đó cho người dùng.

---

## 0. Trước khi custom: những thứ dùng chung

### 0.1 Bản đồ đường dẫn

| URL | Trang (`frontend/src/pages/`) | Ai dùng |
|---|---|---|
| `/` | `HomePage.jsx` (bộ lọc danh mục / từ khoá giữ trong state của `App.jsx`, không nằm trên URL) | Khách |
| `/su-kien/:slug` | `EventPage.jsx` | Khách |
| `/su-kien/:slug/dat-ve?suat=<mã suất>` | `BookingPage.jsx` | Khách đã đăng nhập |
| `/ve-cua-toi` | `MyTicketsPage.jsx` | Khách đã đăng nhập |
| `/dieu-khoan-su-dung`, `/chinh-sach-bao-mat`, `/chinh-sach-doi-tra` (khai báo trong `frontend/src/constants/policies.js`) | `PolicyPage.jsx` | Mọi người |
| `/ban-to-chuc` | `OrganizerDashboard.jsx` | Vai trò `organizer` |
| `/quan-tri` | `AdminDashboard.jsx` | Vai trò `admin` |
| `*` | `NotFoundPage.jsx` | — |

### 0.2 Nơi đặt "giao diện" để sửa

| Muốn đổi | Sửa ở |
|---|---|
| Màu, font, bóng đổ, bo góc (design token) | `frontend/src/styles/index.css` (khối `@theme` của Tailwind v4: `ink`, `cream`, `paper`, `tomato`, `mustard`, `cobalt`, `forest`, `sand`, `shadow-hard*`…) |
| Nút, khung, tab, toast, ô ảnh giữ chỗ | `frontend/src/components/common/` (`Button`, `Container`, `Section`, `Tabs`, `Toast`, `ImagePlaceholder`, `ScrollRow`, `IconButton`, `LoadError`, `Logo`) |
| Khung bảng điều khiển (sidebar, tiêu đề, menu) | `frontend/src/components/layout/DashboardShell.jsx` |
| Thẻ số liệu, con dấu trạng thái, panel, tab chuyển, biểu đồ cột, thanh tiến độ, bục vinh danh | `frontend/src/components/common/widgets.jsx` (`StatCard`, `Stamp`, `Panel`, `Toggle`, `BarChart`, `Progress`, `Leaderboard`) |
| Nhãn + màu trạng thái đơn / sự kiện (dùng chung 3 giao diện) | `frontend/src/utils/status.js` |
| Tab lọc sự kiện của Ban tổ chức, chữ trên con dấu | `frontend/src/utils/dashboard.js` |
| Định dạng tiền | `frontend/src/utils/format.js` (`formatVND`) |

**Những chi tiết đang mang "chữ ký" của bản thiết kế hiện tại** (nên đổi nếu muốn giao diện mang dấu ấn riêng): con dấu nghiêng `-rotate-3` (`Stamp`), viền đen 2px kèm bóng đổ cứng `shadow-hard`, giấy nhắc việc xoay nghiêng trên bàn làm việc Admin (`StickyNote`), nhãn `font-mono` viết hoa giãn chữ (eyebrow), mép vé răng cưa và cuống vé (`ETicket`), chữ tiêu đề kiểu "sổ cái" ("đây là sổ cái của bạn", "In một xấp vé mới.").

### 0.3 Trạng thái phải hiển thị (lấy từ API, đừng tự tính)

**Đơn hàng** (`orders.status`, nhãn ở `frontend/src/utils/status.js` → `orderStatus()`):

| Giá trị | Nhãn | Màu gợi ý |
|---|---|---|
| `paid` | Đã trả | xanh lá |
| `refunded` | Đã hoàn | đỏ cam |
| `cancelled` | Đã huỷ | xám |
| khác | hiện nguyên chữ, màu xám (không bao giờ hiện "Đã trả") | |

**Sự kiện** (`phase` do máy chủ tính, nhãn ở `STATUS` trong `frontend/src/utils/status.js`):

| `phase` | Nhãn | Ý nghĩa | Sửa được? |
|---|---|---|---|
| `pending` | Chờ duyệt | BTC đã gửi, sàn chưa duyệt | sửa toàn bộ |
| `rejected` | Bị trả lại | kèm `rejectReason` | sửa toàn bộ, sửa xong quay về chờ duyệt |
| `upcoming-sale` | Sắp mở bán · dd/MM HH:mm | đã duyệt, chưa tới `saleOpensAt` | sửa giới hạn |
| `on-sale` | Đang bán | | sửa giới hạn |
| `closed` | Đang diễn | suất cuối đã bắt đầu, chưa qua ngày | không |
| `ended` | Đã diễn | đã qua ngày của suất cuối | không |
| `cancelled` | Đã huỷ | kèm `cancelReason`, `cancelledBy` (`organizer` / `admin`) | không |

**Mỗi màn hình có dữ liệu đều cần đủ 3 trạng thái:** đang tải ("Đang tải…"), rỗng (câu báo cụ thể), và lỗi (hiện `error.message` của API). Học phần chấm điểm phần này.

---

## 1. Tính năng ĐÃ HOÀN THÀNH

### 1.1 Tài khoản: đăng ký, đăng nhập, quên và đặt lại mật khẩu

- **UI:** `frontend/src/components/auth/AuthModal.jsx` (hộp thoại 4 bước), `AuthButton.jsx` (nút ở header), `AuthProvider.jsx` (giữ phiên), `LoginGate.jsx` (khối "Đăng nhập để…"), `fields.jsx` (ô nhập dùng chung). Khối đăng nhập / cấm truy cập của dashboard nằm ở `frontend/src/components/layout/Access.jsx` (`SignInScreen`, `ForbiddenScreen`, `FullLoader`, `AccountRow`).
- **Form:**
  - Đăng nhập: email hoặc SĐT, mật khẩu, nút "Tiếp tục" (khi đang gửi: "Đang đăng nhập…").
  - Đăng ký: họ tên, email, mật khẩu (tối thiểu 8 ký tự), nhập lại mật khẩu, nút "Tạo tài khoản" → nhập mã 6 số gửi tới email → "Xác nhận và tạo tài khoản". Không đăng ký mới bằng SĐT được (chưa có SMS); tài khoản cũ dùng SĐT vẫn đăng nhập được.
  - Quên mật khẩu: email hoặc SĐT, nút "Gửi liên kết khôi phục".
  - Đặt lại mật khẩu: mật khẩu mới và nhập lại.
- **Trạng thái:** lỗi dưới từng ô (bỏ trống, mật khẩu không khớp), lỗi từ API (sai mật khẩu, bị khoá tạm vì nhập sai nhiều lần), nút bị khoá trong lúc gửi.
- **API:** `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot`, `POST /auth/reset`. Phiên lưu trong cookie httpOnly `tn_session`, frontend không tự lưu token.

- **Xác minh email (migration 0039):** `user.emailVerified` có trong mọi API trả `user`. `POST /auth/verify-email` không kèm `code` → 202 `{codeSent}` (mã 6 số, hạn 10 phút, 5 lần thử); kèm `code` → `{user}`. Giao diện: `components/auth/VerifyEmail.jsx` (nhãn ở trang tài khoản, dòng nhắc ở Vé của tôi). Đổi email thì phải xác minh lại; chỉ nhắc, không chặn mua vé.

### 1.2 Trang chủ và tìm kiếm

- **UI:** `HomePage.jsx` gồm các khối trong `frontend/src/components/sections/`: `HeroBanner`, `FeaturedEvents`, `TrendingEvents`, `CategoryRow` (mỗi danh mục một hàng), `StarBadges`, `PosterBoard`, `ResaleMarket`, `MemberPasses`, `CouponBanner`, `WeekendSchedule`, `CityExplorer`, `CommunityEvents` (sự kiện của BTC), `BlogSection`, `FilterResults` (kết quả khi đang lọc danh mục hoặc tìm từ khoá). Thẻ sự kiện nằm ở `frontend/src/components/cards/` (`EventCard`, `TicketCard`, `PosterCard`, `SquareEventCard`, `TrendingCard`, `ResaleCard`, `Postcard`, `MemberPass`, `StarBadge`). Header ở `frontend/src/components/layout/header/` (`SearchBar`, `CategoryBar`, `MobileMenu`, `LanguageSwitcher`).
- **Hiển thị:** tên, ngày giờ, địa điểm, giá từ, trạng thái bán (`status`: `coming` = sắp mở bán kèm giờ mở, `on-sale`), số vé đang bán lại.
- **API:** `GET /home` (đủ các khu của trang chủ), `GET /events?q=&category=&city=&organizer=&sort=&limit=`, `GET /categories`.
- ⚠ **Lưu ý cho học phần ("không dùng mock data trong giao diện"):** một số khối vẫn lấy nội dung tĩnh từ `frontend/src/constants/` (`BlogSection`, `CityExplorer`, `MemberPasses`, `StarBadges`, `CouponBanner`, `WeekendSchedule`, menu/footer). Khi thiết kế lại, nên bỏ hoặc chuyển các khối này sang dữ liệu thật.

### 1.3 Trang sự kiện

- **UI:** `EventPage.jsx`, `frontend/src/components/event/EventHero.jsx` (khối đầu trang: giá từ, nút mua, lưu, chia sẻ, nhắc khi mở bán), `EventSections.jsx` (`EventAbout`, `TicketInfo` là lịch diễn kèm bảng giá theo suất, `OrganizerInfo`), thanh mục con dính đầu trang, sidebar mã giảm giá, thanh mua vé cố định trên mobile, khối "Có thể bạn cũng thích".
- **Nút và trạng thái:**
  - "Mua vé ngay": 1 suất thì mua ngay; nhiều suất thì cuộn tới phần lịch diễn.
  - "Đã bán hết vé" khi `soldOut = true`. Máy chủ xét mọi suất còn mở, nên một suất hết nhưng suất khác còn vé thì vẫn mua được.
  - "Sắp mở bán" kèm đồng hồ đếm ngược tới `saleOpensAt`.
  - Suất đã bắt đầu (`shows[*].closed = true`) hiện "ĐÃ DIỄN" và không có nút mua.
  - Số vé còn lại theo hạng lấy theo suất còn mở đầu tiên.
- **API:** `GET /events/{slug}` (có `shows[*].closed`, `soldOut`, `maxPerOrder`, `tiers[*].remaining`, `layout`, `map`), `GET /events/{slug}/availability?show=` (số vé còn lại theo hạng, và `unavailableSeats` với sự kiện bán theo ghế).

### 1.4 Đặt vé và thanh toán

- **UI:** `BookingPage.jsx`, `frontend/src/components/booking/`:
  - `BookingParts.jsx`: `Steps` (thanh 3 bước Chọn vé → Thanh toán → Hoàn tất), `Stepper` (nút −/+ số lượng), `ShowPicker` (chọn suất; suất đã diễn bị khoá và ghi "Đã diễn"), `Summary` (tóm tắt đơn).
  - `TicketPickers.jsx` + `ZoneMap.jsx` / `SeatMap.jsx` / `MapCanvas.jsx`: chọn theo loại vé, theo khu hoặc theo ghế.
  - `PaymentStep.jsx`: thông tin người nhận, phương thức thanh toán, mã giảm giá, đồng hồ giữ vé.
- **Form và nút:**
  - Bước 1: số lượng theo hạng (giới hạn bởi `event.maxPerOrder`, hiện là 10), hoặc chọn khu / ghế trên sơ đồ, nút "Tiếp tục · N vé".
  - Bước 2: họ tên, email, SĐT người nhận; 3 phương thức `qr` / `wallet` / `card`; ô "Mã giảm giá" và nút "Áp dụng"; nút "Thanh toán". Giữ vé 15 phút (`HOLD_MINUTES`), hết giờ thì quay lại bước 1.
  - Bước 3: vé điện tử vừa tạo.
- **Trạng thái:** ghế đã bán bị khoá; khi quá số vé tối đa thì báo "Mỗi đơn tối đa N vé"; mã giảm giá đúng / sai / chưa đủ giá trị đơn tối thiểu; sự kiện chưa mở bán thì hiện "Sự kiện chưa mở bán"; chưa đăng nhập thì hiện `LoginGate`.
- **API:** `GET /maps/{id}` (sơ đồ khu / ghế), `GET /events/{slug}/availability?show=`, `GET /coupons/{code}`, `POST /orders` với body `{slug, showId, items | seats, coupon?, method, buyer}`. Máy chủ tự tính giá, trừ kho và giữ ghế, nên frontend không gửi giá.
- **Chống phe vé (2026-11-11, spec `docs/specs/2026-11-11-one-tier-per-order-design.md`):**
  - Mỗi đơn chỉ **một hạng vé** (một khu vực). Đơn có ≥ 2 hạng (kể cả khu đứng + ghế ở sơ đồ `mixed`) → **400** `Bạn chỉ có thể chọn vé trong 1 khu vực mỗi đơn`.
  - **Hạn mức theo tài khoản:** mỗi tài khoản / suất / hạng giữ tối đa `tier.max` vé, cộng dồn mọi đơn đã trả (vé đã bán lại cho người khác, vé mua lại từ chợ bán lại và đơn đã hoàn không tính). Vượt → **409** `Bạn đã có N vé <hạng> cho suất này — tối đa M vé mỗi tài khoản`. Hạng bán theo ghế cũng áp `tier.max` mỗi đơn.
  - `GET /events/{slug}/availability?show=` khi đã đăng nhập: mỗi `tiers[*]` có thêm `held` (số vé bạn đang giữ). Khách vãng lai không có trường này. UI: số chọn tối đa = `min(tier.max, maxPerOrder) − held`; `held ≥ max` → hiện "Bạn đã mua đủ vé hạng này".
  - UI: chọn vé ở hạng khác thì thay lựa chọn cũ (toast "Bạn chỉ có thể chọn vé trong 1 khu vực — đã đổi sang …"); màn chọn vé và hộp thoại khu có dòng "Lưu ý: Bạn chỉ có thể chọn vé trong 1 khu vực".
  - BTC: "Tối đa mỗi đơn" (loại vé thường và hạng giá của sơ đồ) nhận **1–10**; hạng cũ > 10 được trả về 10.

### 1.5 Vé của tôi

- **UI:** `MyTicketsPage.jsx`, `frontend/src/components/booking/ETicket.jsx` (mỗi đơn một vé: thông tin sự kiện, rồi từng cuống vé có QR và mã check-in), `QrCode.jsx`, `OrdersProvider.jsx` (giữ danh sách đơn).
- **Tab:** "Sắp diễn ra" / "Đã qua".
- **Trạng thái mỗi vé:** "Chưa check-in · hợp lệ", hoặc "Đã check-in lúc HH:mm dd/MM" (giờ soát thật lấy từ cổng).
- **Hành vi:** tải lại danh sách khi mở trang và mỗi lần quay lại tab trình duyệt, để thấy ngay vé vừa được soát hoặc đơn vừa bị hoàn.
- **API:** `GET /orders`. Mỗi đơn có `status`, `refundedAt`, `refundAmount` (số tiền thực hoàn khi `status = refunded` — đơn có vé đã bán lại chỉ được hoàn phần vé còn giữ; `null` khi chưa hoàn), `eventStatus`, `cancelReason`, `cancelledBy`, `tickets[*].checkedInAt`, `tickets[*].seat`.

### 1.5b Trung tâm thông báo (migration 0038)

- **UI:** `components/layout/header/NotificationBell.jsx` (chuông ở đầu trang, chỉ hiện khi đã đăng nhập). Hỏi lại mỗi 60 giây, khi đổi trang và khi quay lại tab.
- **API:** `GET /notifications` → `{items: [{id, title, body, link, createdAt, read}], unread}` (20 dòng mới nhất); `POST /notifications/read` với `{id}` hoặc `{upTo}` → `{unread}`.
- **Nội dung** dựng ở `backend/app/services/inbox.py`, lưu cùng lúc với email kể cả khi chưa cấu hình SMTP; quá 90 ngày tự xoá.

### 1.6 Ban tổ chức: bàn làm việc ("Sổ cái hôm nay") và tạo sự kiện

- **UI:** `OrganizerDashboard.jsx` (bên trong là `OrganizerDesk`, `CreateEventForm`, ngăn kéo chi tiết sự kiện `DrawerDetail`), dùng khung `DashboardShell`. Dữ liệu lấy qua `frontend/src/hooks/useOrganizerData.js` (tự làm mới mỗi 15 giây) và `useEventDetail.js`.
- **Menu bên trái:** Sổ cái hôm nay · Tạo sự kiện mới · Sự kiện của tôi · Hoá đơn & đơn hàng · Báo cáo doanh thu · Soát vé tại cổng. Dưới cùng là khối "Số dư khả dụng" (hiện tính tạm ở giao diện, Task E sẽ làm thật).
- **Màn sổ cái:**
  - 4 thẻ số liệu: tổng doanh thu, vé đã bán, tỉ lệ lấp đầy, số sự kiện đang bán.
  - Biểu đồ 7 ngày, chuyển giữa Doanh thu và Số vé.
  - Danh sách sự kiện có 6 tab lọc qua `?loc=`: `tat-ca`, `dang-ban`, `sap-mo-ban`, `cho-duyet`, `da-dien`, `da-huy`.
  - Mỗi sự kiện có con dấu phase; bấm vào thì mở ngăn kéo chi tiết.
  - Ngăn kéo chi tiết: bảng hạng vé (giá, sức chứa, đã bán, doanh thu); tiền (gộp, giảm giá, doanh thu, phí sàn 5%, thực nhận); mốc thời gian (tạo, duyệt, mở bán, diễn); 5 đơn mới nhất.
- **Form "Tạo sự kiện mới":**
  - Tên, danh mục, thành phố, địa điểm, địa chỉ, ngày diễn, giờ bắt đầu, giờ kết thúc, giới thiệu (tách đoạn bằng dòng trống), "Mở bán lúc" (không bắt buộc).
  - Danh sách 1–8 loại vé (tên, giá 10.000–100.000.000 ₫, số lượng, quyền lợi) với nút thêm / xoá loại vé.
  - Lỗi từ máy chủ hiện ngay trong form.
- **Đăng ký làm Ban tổ chức** (khách thường): tên đơn vị, SĐT, giới thiệu.
- **API:** `GET /organizer/me` (hồ sơ, sự kiện kèm `phase`, `sold`, `capacity`, `revenue`, `saleOpensAt`, `cancelReason`, `cancelledBy`; đơn mới), `GET /organizer/stats?days=7`, `GET /organizer/events/{id}` (chi tiết, giờ có thêm `form` và `editable`, xem mục 1.12), `POST /organizer/events`, `POST /organizer/register`.

### 1.7 Ban tổ chức: Hoá đơn & đơn hàng

- **UI:** `frontend/src/pages/Organizer/components/OrdersView.jsx`, hook `frontend/src/hooks/useOrgOrders.js`.
- **Bộ lọc:**
  - ô tìm "Tìm mã đơn, tên, email, SĐT" (chờ 300 ms sau khi ngừng gõ mới gửi);
  - chọn sự kiện;
  - tab trạng thái: Tất cả, Đã trả, Đã hoàn, Đã huỷ;
  - "Từ ngày" / "Đến ngày".
  - Đổi bất kỳ bộ lọc nào thì quay về trang 1.
- **3 thẻ số liệu:** Đơn đã thanh toán, Doanh thu đã thu, Vé đã bán (tính trên toàn bộ kết quả lọc, không chỉ trang đang xem).
- **Danh sách đơn:** mã đơn và giờ mua, người mua (tên, email, SĐT), sự kiện, loại vé ("VIP ×1"), số vé đã soát trên tổng số vé, tổng tiền, con dấu trạng thái.
- **Phân trang:** "Trang trước" / "Trang sau" và "Trang X / N". Không có kết quả thì hiện "Không có đơn nào khớp bộ lọc".
- **API:** `GET /organizer/orders?q&eventId&status=all|paid|refunded|cancelled&from&to&page&pageSize` → `{orders[], page, pageSize, total, summary{paidOrders, paidRevenue, tickets}}`. Mỗi đơn có `refundedAt`.

### 1.8 Ban tổ chức: Báo cáo doanh thu

- **UI:** `frontend/src/pages/Organizer/components/ReportsView.jsx`, hook `frontend/src/hooks/useOrgReport.js`.
- **Điều khiển:**
  - khoảng nhanh "7 ngày", "30 ngày" (mặc định), "90 ngày", "Tuỳ chọn" (hiện thêm 2 ô ngày);
  - gom nhóm Ngày / Tuần / Tháng;
  - chọn sự kiện.
- **4 thẻ số liệu:** Doanh thu, Phí sàn, Thực nhận, Vé bán. Thêm một dòng "Không tính N đơn đã hoàn · X ₫".
- **Biểu đồ cột:** một chuỗi số liệu, chuyển giữa Doanh thu và Số vé. Khi có nhiều cột thì nhãn trục được rút bớt và chỉ cột cao nhất hoặc cột đang rê chuột hiện số.
- **Bảng "Theo sự kiện":** sự kiện, vé, doanh thu, phí sàn, thực nhận.
- **Bảng "Theo hạng vé":** hạng, sự kiện, giá, thanh tiến độ "đã bán / sức chứa", doanh thu.
- **Rỗng:** "Chưa có doanh thu trong khoảng này".
- **API:** `GET /organizer/reports?from&to&eventId&groupBy=day|week|month` → `{range, totals{gross, discount, revenue, fee, net, orders, tickets, refundedOrders, refundedAmount}, series[{key, label, revenue, tickets, orders}], byEvent[], byTier[]}`.

### 1.9 Ban tổ chức: Soát vé tại cổng (quét QR)

- **UI:** `frontend/src/pages/Organizer/components/GateView.jsx`, `QrScanner.jsx` (camera, nạp thư viện `qr-scanner` khi cần).
- **Nhập mã:**
  - ô "Mã vé" luôn được focus lại sau mỗi lần soát, nhận cả mã từ máy quét cầm tay gõ vào kèm Enter;
  - nút "Soát vé";
  - nút "Bật camera" / "Tắt camera". Không mở được camera thì hiện "Không mở được camera — hãy nhập mã".
- **Thẻ kết quả:**
  - xanh "HỢP LỆ";
  - vàng "ĐÃ SOÁT LÚC HH:mm" (vé đã soát trước đó, kèm giờ soát đầu tiên);
  - đỏ "KHÔNG HỢP LỆ" kèm câu lỗi.
  - Thẻ hiện mã, hạng vé, ghế, người mua, mã đơn, sự kiện.
  - Thêm cảnh báo "Vé không phải suất hôm nay" nếu sai ngày (chỉ cảnh báo, không chặn).
- **Thanh tiến độ** "N/M vé đã soát" của suất, và danh sách "Lượt soát gần đây" (10 lượt).
- **Hành vi:** trong lúc chờ máy chủ trả lời thì bỏ qua mã quét trùng.
- **API:** `POST /organizer/checkin` với `{code}` → `{result: "checked-in"|"already", ticket{…, checkedInAt}, showToday, progress{checkedIn, total}}`. Lỗi: 400 mã sai định dạng, 404 không tìm thấy vé, 409 vé thuộc đơn đã hoàn hoặc đã huỷ.

### 1.10 Quản trị sàn (Admin)

- **UI:** `AdminDashboard.jsx` (bàn làm việc), `frontend/src/pages/Admin/components/`:
  - `AdminOrders.jsx`: sổ đơn toàn sàn, dùng lại `OrdersView` với `scope="admin"` và thêm ô chọn "Ban tổ chức".
  - `OrganizersView.jsx`: danh sách Ban tổ chức, bấm một BTC để xem sự kiện của họ.
  - `TicketLookup.jsx`: tra mã vé, chỉ xem.
  - Trang "Báo cáo doanh thu" dùng lại `ReportsView` với `scope="admin"`.
- **Menu:** Bàn làm việc · Duyệt sự kiện · Ban tổ chức · Sổ đơn hàng · Báo cáo doanh thu · Tài chính & rút tiền (Task E).
- **Bàn làm việc:**
  - 3 giấy nhắc việc: số hồ sơ chờ duyệt, số Ban tổ chức, số sự kiện đã lên sàn;
  - 4 thẻ số liệu: doanh thu toàn sàn kèm phí sàn và phần sàn tự bán, vé đã bán, hồ sơ chờ duyệt, khách hàng;
  - biểu đồ 6 tuần (Doanh thu / Số vé);
  - "Bục vinh danh" top 5 sự kiện;
  - hồ sơ chờ đóng dấu với nút "Duyệt" / "Trả lại" kèm lý do;
  - sổ đơn và ô tra mã vé. Kết quả tra mã vé hiện "Chưa soát", "Đã soát lúc…", "Đơn đã hoàn" hoặc "Đơn đã huỷ", kèm nút "Xem đơn trong sổ".
- **API:** `GET /admin/overview` (`pending[]`, `totals{revenue, orgRevenue, platformRevenue, fee, orders, tickets, customers, organizers, approvedEvents}`), `POST /admin/events/{id}/review` với `{decision: approve|reject, reason}`, `GET /admin/orders` (như sổ đơn BTC, thêm `organizerId`, mỗi đơn có `orgName`, `null` nghĩa là sàn tự bán), `GET /admin/organizers`, `GET /admin/organizers/{id}/events`, `GET /admin/reports` (thêm `byOrganizer[]`, `totals.platformRevenue`), `GET /admin/tickets/{code}`.

### 1.11 Huỷ sự kiện và hoàn tiền: phần máy chủ (Task D1)

Đã có API và các thay đổi phía khách. Nút và hộp xác nhận cho Ban tổ chức sẽ làm ở D3 (mục 2.1).

- **Đã có trên giao diện:** tab "Đã huỷ" và con dấu "Đã huỷ" trên dashboard Ban tổ chức. Sự kiện đã huỷ biến mất khỏi trang chủ và trang tìm kiếm, mở trang sự kiện thì ra 404, không đặt vé được, vé của nó soát thì báo 409.
- **API:** `DELETE /organizer/events/{id}` với body `{reason}` (luôn gửi JSON). Chưa có đơn nào thì xoá hẳn, trả `{deleted: true}`. Có đơn thì huỷ và hoàn tiền, trả `{deleted: false, refundedOrders, refundedAmount, event}`. Lỗi: 400 thiếu lý do (cần 5–300 ký tự), 409 sự kiện đã diễn hoặc đã huỷ, 404 sự kiện của Ban tổ chức khác.

### 1.12 Sửa sự kiện: phần máy chủ (Task D2)

Đã có API. Form sửa trên giao diện làm ở D3 (mục 2.1).

- `GET /organizer/events/{id}` trả thêm:
  - `form`: giá trị hiện tại của form, mỗi loại vé có `id` và `sold`;
  - `editable`: `{mode: "full"|"limited"|"none", saleStart: bool}`.
- **Quy tắc giao diện cần phản ánh:**
  - `full` (chờ duyệt hoặc bị trả lại): mọi ô sửa được.
  - `limited` (đã duyệt, chưa diễn):
    - khoá các ô tên, danh mục, thành phố, địa điểm, ngày, giờ bắt đầu, giờ kết thúc;
    - "Mở bán lúc" chỉ sửa được khi `editable.saleStart` là true;
    - loại vé có `sold > 0` thì khoá giá, không cho xoá, và ô số lượng tối thiểu bằng `sold`;
    - được thêm loại vé mới.
  - `none`: ẩn nút "Sửa sự kiện".
- **API:** `PATCH /organizer/events/{id}` với body giống form tạo, loại vé cũ gửi kèm `id`, trả `{event}`. Lỗi: 409 sửa trường bị khoá, đổi giá hạng đã bán, bỏ hạng đã bán hoặc sự kiện không còn sửa được; 400 số lượng thấp hơn số đã bán.

---

## 2. Tính năng ĐANG và SẮP LÀM

### 2.1 Task D3: nút Sửa / Huỷ trên ngăn kéo sự kiện — ĐÃ XONG (2026-11-08)

- **UI:**
  - `OrganizerDashboard.jsx`: ngăn kéo có thêm nút "Sửa sự kiện" (ẩn khi `mode = none`) và nút "Huỷ sự kiện". `CreateEventForm` dùng lại cho việc sửa: điền sẵn `form`, nút đổi thành "Lưu thay đổi".
  - `frontend/src/pages/Organizer/components/CancelEventDialog.jsx` (mới): hiện số đơn và số tiền sẽ hoàn (`detail.money.orders`, `detail.money.revenue`); ô lý do (bắt buộc khi đã có đơn); phải gõ đúng tên sự kiện thì nút "Huỷ sự kiện" mới bật. Xong thì báo "Đã huỷ sự kiện và hoàn tiền N đơn".
  - **Phía khách** (`ETicket.jsx`, `MyTicketsPage.jsx`):
    - đơn `refunded` hiện con dấu "Sự kiện đã huỷ · Đã hoàn X ₫" và lý do huỷ;
    - ẩn QR và mã check-in, bỏ link tới trang sự kiện;
    - thêm tab "Đã huỷ", hai tab cũ chỉ còn đơn `paid`.
- **API:** `GET /organizer/events/{id}`, `PATCH /organizer/events/{id}`, `DELETE /organizer/events/{id}`, `GET /orders`.

### 2.2 Task D4: Admin gỡ sự kiện vi phạm — MÁY CHỦ ĐÃ XONG (2026-11-08), giao diện tạm ĐÃ CÓ (2026-11-09)

> **Giao diện tạm:** `pages/Admin/components/OrganizersView.jsx` (nút "Gỡ sự kiện" + "Xem hồ sơ" trên từng sự kiện), `EventPreview.jsx` (nút Gỡ ở thanh dưới), hộp xác nhận dùng lại `pages/Organizer/components/CancelEventDialog.jsx` với `scope="admin"`. Con dấu "Sàn đã gỡ" ở `utils/dashboard.js` → `stamp()`. Test: `OrganizersView.test.jsx`.

**API:** `POST /api/admin/events/{id}/cancel` — chỉ tài khoản `admin` (cookie phiên `tn_session`).

- **Request** (luôn gửi JSON, `Content-Type: application/json`):
  ```json
  { "reason": "Sự kiện vi phạm điều khoản của sàn" }
  ```
  `reason` bắt buộc, 5–300 ký tự (khác BTC: Admin cần lý do kể cả khi sự kiện chưa có đơn nào).
- **Response 200** — Admin **không bao giờ xoá hẳn** sự kiện (giữ dấu vết), `deleted` luôn `false`:
  ```json
  {
    "deleted": false,
    "refundedOrders": 2,
    "refundedAmount": 600000,
    "event": { "id": 12, "title": "…", "phase": "cancelled", "cancelReason": "…", "cancelledBy": "admin", "…": "các khoá còn lại như event_summaries" }
  }
  ```
  Mọi đơn `paid` của sự kiện chuyển `refunded` (có `refundedAt`) trong cùng một transaction với việc đổi trạng thái sự kiện.
  Từ migration 0017: tin bán lại được đóng TRƯỚC, rồi mỗi đơn được hoàn `refund_amount = total × giá gốc vé còn giữ / giá gốc mọi vé` — ghế đã bán lại chỉ hoàn cho người mua lại (đơn `resale`), không hoàn hai lần.
- **Lỗi** (`{"error": "…"}`, hiện thẳng câu này):

  | Mã | Khi nào | Câu lỗi |
  |---|---|---|
  | 400 | thiếu / quá ngắn / quá dài lý do | `Vui lòng nhập lý do huỷ (5–300 ký tự)` |
  | 401 / 403 | chưa đăng nhập / không phải admin | — |
  | 404 | mã sự kiện sai định dạng hoặc không tồn tại | `Sự kiện không tồn tại` |
  | 409 | sự kiện đã huỷ trước đó (kể cả do BTC vừa huỷ cùng lúc) | `Sự kiện đã được huỷ trước đó` |
  | 409 | sự kiện đã diễn ra (`closed` / `ended`) | `Sự kiện đã diễn ra, không thể huỷ` |

- **Đồng thời:** Admin gỡ và BTC huỷ cùng lúc → chỉ một bên thành công (khoá dòng `FOR UPDATE`), bên kia nhận 409; đơn chỉ hoàn một lần. `cancelledBy` cho biết bên nào thắng.
- **Dữ liệu `cancelledBy`** (`"organizer"` | `"admin"` | `null`) có ở:
  - `GET /api/admin/organizers/{id}/events` → mỗi sự kiện (`cancelledBy`, `cancelReason`, `phase`);
  - `GET /api/organizer/me` / chi tiết sự kiện của BTC (cùng `event_summaries`);
  - `GET /api/orders` của khách → mỗi đơn (`status`, `eventStatus`, `cancelReason`, `cancelledBy`, `refundedAt`).

**Giao diện cần làm (gợi ý, nhóm tự thiết kế):**
- **Admin — danh sách sự kiện của một BTC:** nút "Gỡ sự kiện" chỉ hiện khi `phase ∈ {pending, rejected, upcoming-sale, on-sale}`. Hộp xác nhận: ô lý do (bắt buộc, đếm 5–300 ký tự), nút gửi bị vô hiệu khi lý do chưa hợp lệ.
  - *Đang gửi:* khoá nút, hiện "Đang gỡ…".
  - *Thành công:* toast "Đã gỡ sự kiện và hoàn tiền N đơn" (N = `refundedOrders`), tải lại danh sách.
  - *400:* hiện lỗi dưới ô lý do. *409:* hiện câu lỗi trong hộp, tải lại danh sách (sự kiện có thể vừa bị BTC huỷ). *404:* đóng hộp, tải lại.
- **Dashboard BTC:** sự kiện `cancelledBy == "admin"` → con dấu "Sàn đã gỡ" + `cancelReason` (khác "Đã huỷ" khi BTC tự huỷ).
- **Vé của tôi:** đơn `refunded` có `cancelledBy == "admin"` → "Sàn đã gỡ sự kiện · Đã hoàn X ₫" thay cho "Sự kiện đã huỷ"; ẩn QR / mã check-in.
- **Postman:** thư mục "7 · Quản trị sàn — vận hành" → "Gỡ sự kiện vi phạm…" và "Gỡ sự kiện — thiếu lý do (400)" (đặt biến `eventId`).

### 2.3 Task E: Rút tiền về ngân hàng — MÁY CHỦ ĐÃ XONG (E1, E2 — 2026-11-08), giao diện tạm ĐÃ CÓ (2026-11-09)

> **Giao diện tạm:** BTC — `pages/Organizer/components/WithdrawalsView.jsx` (hook `useWithdrawals`, `WithdrawDialog`, trang "Rút tiền" + khối số dư ở sidebar `OrganizerDashboard.jsx`); Admin — `pages/Admin/components/FinanceView.jsx` (mục "Tài chính & rút tiền"), giấy nhắc `pendingWithdrawals`, cột Khả dụng / Tạm giữ / Chờ rút trong `OrganizersView.jsx`. Test: `WithdrawalsView.test.jsx`, `FinanceView.test.jsx`.

> CSDL dev cần chạy migration **0007** (`cd backend && .venv/Scripts/python.exe -m alembic upgrade head`) trước khi gọi các API này trên máy dev; chưa nâng thì API trả 500.

**Quy tắc tiền** (máy chủ tính, giao diện chỉ hiển thị — đừng tự tính):
- `settledNet` — thực nhận (doanh thu − phí sàn 5 %, phí tính riêng từng sự kiện) của các sự kiện **đã diễn xong** → chỉ phần này rút được.
- `held` — thực nhận của sự kiện chưa diễn (còn có thể bị huỷ và hoàn tiền) → "đang tạm giữ".
- `pending` — tổng các yêu cầu đang chờ Admin; `paid` — tổng đã chuyển. Yêu cầu bị từ chối trả tiền lại số dư.
- `available = settledNet − pending − paid` (không bao giờ âm).

#### E1 · Ban tổ chức (vai trò `organizer`)

**`GET /api/organizer/withdrawals`** → 200
```json
{
  "balance": { "settledNet": 570000, "held": 190000, "pending": 100000, "paid": 0, "available": 470000 },
  "withdrawals": [
    { "id": 3, "amount": 100000, "bankName": "Vietcombank", "accountNo": "0123456789",
      "accountName": "CONG TY SU KIEN", "status": "pending", "note": null,
      "createdAt": "2026-11-08T10:15:00+07:00", "processedAt": null }
  ]
}
```
`withdrawals` mới trước. `status`: `pending` (Chờ xử lý) · `paid` (Đã chuyển) · `rejected` (Từ chối — `note` là lý do).

**`POST /api/organizer/withdrawals`** — body JSON:
```json
{ "amount": 100000, "bankName": "Vietcombank", "accountNo": "0123456789", "accountName": "CONG TY SU KIEN" }
```
→ **201** `{ "withdrawal": {…như trên}, "balance": {…số dư mới} }`

| Mã | Câu lỗi | Khi nào |
|---|---|---|
| 400 | `Số tiền rút tối thiểu 50.000 ₫` | `amount` không phải số nguyên hoặc < 50 000 |
| 400 | `Vui lòng nhập tên ngân hàng` | `bankName` thiếu / < 2 / > 60 ký tự |
| 400 | `Số tài khoản chỉ gồm 6–20 chữ số` | `accountNo` có ký tự khác chữ số 0–9 hoặc sai độ dài |
| 400 | `Vui lòng nhập tên chủ tài khoản` | `accountName` thiếu / < 2 / > 60 ký tự |
| 409 | `Số dư khả dụng không đủ` | `amount > available` (kể cả khi 2 yêu cầu gửi cùng lúc — máy chủ khoá dòng, chỉ 1 cái qua) |
| 401 / 403 | — | chưa đăng nhập / không phải Ban tổ chức |

**Gợi ý giao diện:**
- Khối số dư: "Số dư khả dụng" = `available`; dòng phụ "Đang tạm giữ: `held` ₫ — rút được sau khi sự kiện diễn xong"; có thể hiện "Chờ duyệt: `pending` ₫".
- Nút "Rút về ngân hàng" vô hiệu khi `available < 50000`.
- Hộp rút tiền: điền sẵn số tiền = `available`; kiểm tra ngay trên giao diện 50 000 ≤ số tiền ≤ `available`, số TK 6–20 chữ số.
  - *Đang gửi:* khoá nút. *201:* toast "Đã gửi yêu cầu rút X ₫", thay số dư bằng `balance` trả về, thêm dòng vào lịch sử.
  - *400:* hiện lỗi dưới ô tương ứng. *409:* hiện lỗi + tải lại `GET` (số dư đã đổi).
- Lịch sử: *đang tải* (skeleton) · *rỗng* ("Chưa có yêu cầu rút tiền nào") · *lỗi* (câu `error` + nút Thử lại). Con dấu theo `status`, dòng `rejected` hiện `note`.

#### E2 · Admin (vai trò `admin`)

**`GET /api/admin/withdrawals?status=pending|paid|rejected|all`** (mặc định `pending`) → 200
```json
{ "withdrawals": [ { "id": 3, "amount": 100000, "bankName": "…", "accountNo": "…", "accountName": "…",
  "status": "pending", "note": null, "createdAt": "…+07:00", "processedAt": null,
  "orgName": "Công ty Sự kiện", "organizerId": 12, "orgAvailable": 470000 } ] }
```
`pending` xếp **cũ trước** (hàng đợi); các trạng thái khác mới trước. `orgAvailable` = số dư khả dụng hiện tại của BTC (đã trừ cả yêu cầu đang chờ) để Admin đối chiếu. Lỗi: 400 `Trạng thái không hợp lệ`.

**`POST /api/admin/withdrawals/{id}/decide`** — body `{ "decision": "paid" | "rejected", "note": "…" }` → 200 `{ "withdrawal": {…, "orgName"} }`

| Mã | Câu lỗi | Khi nào |
|---|---|---|
| 400 | `Quyết định không hợp lệ` | `decision` khác `paid` / `rejected` |
| 400 | `Vui lòng nhập lý do từ chối (3–300 ký tự)` | từ chối mà thiếu / sai độ dài `note` |
| 400 | `Ghi chú tối đa 300 ký tự` | "Đã chuyển" kèm `note` dài hơn 300 ký tự (2026-11-09: trước đây bị cắt ngầm) |
| 404 | `Không tìm thấy yêu cầu rút tiền` | id sai định dạng hoặc không có |
| 409 | `Yêu cầu này đã được xử lý` | yêu cầu không còn `pending` (kể cả 2 Admin bấm cùng lúc — chỉ 1 người thắng) |

**Số liệu bổ sung:** `GET /api/admin/overview` thêm `pendingWithdrawals` (**số** yêu cầu đang chờ). `GET /api/admin/organizers` mỗi BTC thêm `available`, `held`, `pendingWithdrawals` (**số tiền** đang chờ, ₫) — trùng khớp với số BTC đó thấy ở `GET /organizer/withdrawals`.

**Gợi ý giao diện:** mục "Tài chính & rút tiền" — bộ lọc trạng thái; mỗi dòng: BTC, số tiền, ngân hàng/STK, `orgAvailable`, nút "Đã chuyển" / "Từ chối" (mở ô lý do). *409:* báo "Yêu cầu này đã được xử lý" và tải lại danh sách. Giấy nhớ trên bàn làm việc: "`pendingWithdrawals` yêu cầu rút tiền chờ xử lý". `OrganizersView`: cột Khả dụng / Tạm giữ / Chờ rút.

**Postman:** thư mục 6 ("Rút tiền — …", 3 request) và thư mục 7 ("Yêu cầu rút tiền chờ xử lý", "Duyệt rút tiền — …"; request đầu tự lưu biến `withdrawalId`).

### 2.4 Task G: hạng mục CSDL bắt buộc — MÁY CHỦ ĐÃ XONG (G1–G3, 2026-11-08), giao diện tạm ĐÃ CÓ (2026-11-09)

> **Giao diện tạm:** `pages/Organizer/components/ReportsView.jsx` (bảng "Theo kỳ" có Luỹ kế + So với kỳ trước ▲/▼, cột Hạng, Tỷ trọng / lấp đầy, bảng "Khách mua nhiều nhất" — chỉ BTC); Admin: mục "Sự kiện ế đơn" + giấy nhắc trên bàn làm việc, bục vinh danh dùng `rank`. Truy vấn sổ đơn (Q1) chạy với `SET LOCAL plan_cache_mode = force_custom_plan` (2026-11-09) để không rơi vào generic plan.

> CSDL dev cần nâng lên migration **0008** (`alembic upgrade head`: 0007 bảng rút tiền + 0008 chỉ mục) trước khi dùng các API dưới đây trên máy dev.

- **G1 · dữ liệu lớn** (`python -m app.seed_large`, xem `database/docs/du-lieu-lon.md`): giao diện không đổi. Trên bộ dữ liệu lớn (100 000 đơn), mọi bảng đều phải phân trang; không màn nào được tải toàn bộ danh sách.
- **G2 · chỉ mục** (`database/docs/hieu-nang.md`): giao diện không đổi. Ô tìm sổ đơn trên 100 000 đơn giảm từ ~83 ms xuống ~0,5 ms. Kết quả tìm vẫn y như cũ: mã đơn khớp **tiền tố**; tên, email, SĐT khớp "chứa".
- **G3 · 8 truy vấn SQL** (`database/docs/truy-van.md`). Hợp đồng API **chỉ thêm khoá**, không bỏ khoá nào:

  | API | Khoá mới | Ý nghĩa |
  |---|---|---|
  | `GET /api/organizer/reports`, `/api/admin/reports` → `series[*]` | `cumulative` (₫), `changePct` (số % 1 chữ số thập phân hoặc `null`) | doanh thu cộng dồn từ đầu khoảng; % so với mốc liền trước (`null` khi mốc trước = 0) |
  | … → `byEvent[*]` | `rank` (1, 1, 3… — bằng doanh thu thì cùng hạng), `percentRank` (0–1) | thứ hạng doanh thu trong khoảng |
  | … → `byTier[*]` | `revenueShare` (% doanh thu của hạng trong sự kiện), `fillRate` (% đã bán / sức chứa, kể cả bán sẵn) | |

  **Mới · `GET /api/organizer/top-customers?from=YYYY-MM-DD&to=YYYY-MM-DD`** (vai trò organizer; mặc định 30 ngày đến hôm nay; lỗi ngày → 400 như `/organizer/reports`) → 200
  ```json
  { "range": { "from": "2026-10-10", "to": "2026-11-08" },
    "customers": [ { "rank": 1, "userId": 51, "name": "Nguyễn Văn An", "email": "an@x.vn", "phone": "0912…",
                     "orders": 3, "tickets": 7, "spent": 2100000, "lastOrderAt": "2026-11-07T20:15:00+07:00" } ] }
  ```
  Top 10 **hạng**: dùng DENSE_RANK, khách chi bằng nhau thì cùng hạng, nên có thể nhiều hơn 10 dòng. Chỉ tính đơn `paid` của sự kiện thuộc Ban tổ chức này.

  **Mới · `GET /api/admin/events/stale?days=7`** (vai trò admin; `days` 1–90, sai → 400 `Số ngày không hợp lệ`) → 200
  ```json
  { "days": 7, "events": [ { "id": 12, "slug": "…", "title": "…", "organizerId": 5, "orgName": "…",
                             "saleOpensAt": "…+07:00", "startsAt": "…+07:00", "lastSaleAt": null } ] }
  ```
  Đây là các sự kiện đang mở bán (đã duyệt, đã tới giờ mở bán, suất cuối chưa bắt đầu) mà không có đơn `paid` nào trong `days` ngày qua. Sự kiện chưa bán được vé nào (`lastSaleAt: null`) đứng đầu.

**Gợi ý giao diện:**
- `ReportsView`: thêm cột "Luỹ kế" và "So với kỳ trước". `changePct` dương thì tô xanh kèm ▲, âm thì tô đỏ kèm ▼, `null` thì hiện "—". Thêm bảng "Khách mua nhiều nhất" với các trạng thái *đang tải* / *rỗng* ("Chưa có khách trong khoảng này") / *lỗi*.
- Bục vinh danh Admin: dùng `byEvent[*].rank`; nhiều sự kiện cùng hạng thì đứng chung bậc.
- Bàn làm việc Admin: thêm giấy nhắc "N sự kiện đang bán chưa có đơn 7 ngày", bấm vào thì mở danh sách.
- Postman: thư mục 6 có "Khách mua nhiều nhất"; thư mục 7 có "Sự kiện đang bán chưa có đơn 7 ngày" và request 400.

### 2.5 Task F: bán theo sơ đồ khu / ghế — MÁY CHỦ ĐÃ XONG (F1, F3, F4 — 2026-11-08), giao diện tạm ĐÃ CÓ (2026-11-09)

> **Giao diện tạm:** `pages/Organizer/components/MapPricing.jsx` (chọn Loại vé / Sơ đồ khu / Sơ đồ ghế, chọn sơ đồ, giá từng nhóm, xem trước bằng `ZoneMap` / `SeatMap` của khán giả; dùng trong form tạo + sửa, khoá theo `editable.mode`), `pages/Admin/components/EventPreview.jsx` (xem trước toàn màn hình + Duyệt / Trả lại / Gỡ). Test: `MapPricing.test.jsx`, `EventPreview.test.jsx`.

#### F1 · Ban tổ chức chọn sơ đồ có sẵn

**`GET /api/organizer/venue-maps`** (vai trò organizer) → 200
```json
{ "maps": [ { "id": "arena", "kind": "zones", "name": "Sân khấu Arena", "capacity": 9800,
              "groups": [ { "id": "fanzone", "label": "FANZONE", "color": "#…", "capacity": 1200,
                            "maxPerOrder": 4, "perks": "…" } ] } ] }
```
`kind`: `zones` (sơ đồ khu) hoặc `seats` (sơ đồ ghế). `groups[*].capacity` là tổng sức chứa các khu của nhóm, hoặc số ghế của nhóm. Nhóm được sắp theo thứ tự hiển thị của sơ đồ.

**`POST /api/organizer/events`** nhận thêm 3 khoá. Sự kiện `list` gửi như cũ.
```json
{ "...các trường cũ...": "", "layout": "zones", "mapId": "arena",
  "prices": { "fanzone": 2500000, "ga1": 1100000, "...": 0 } }
```
- `layout` ∈ `list | zones | seats` (mặc định `list`); giá trị khác → 400 `Kiểu bán vé không hợp lệ`.
- Với `zones` / `seats`:
  - `mapId` phải tồn tại và đúng loại, nếu không → 400 `Sơ đồ không hợp lệ`.
  - `prices` phải có giá cho **mọi** nhóm trong `groups`, mỗi giá 10 000–100 000 000; thiếu hoặc sai → 400 `Nhóm “<label>”: giá từ 10.000 ₫ đến 100.000.000 ₫`.
  - `tiers` bị bỏ qua.
- Máy chủ tự sinh hạng vé theo quy ước của sàn:
  - `zones`: mỗi khu một hạng (id = mã khu), có kho.
  - `seats`: mỗi nhóm ghế một hạng (id = mã nhóm), "đã bán" đếm theo ghế.
- Khách đặt vé như sự kiện của sàn: `items` theo mã khu, hoặc `seats` theo mã ghế.

#### F3 · Admin xem trước hồ sơ + chặn duyệt quá giờ

**`GET /api/admin/events/{id}`** (vai trò admin; sự kiện **mọi trạng thái**: chờ duyệt, bị trả lại, đã huỷ…) → 200
```json
{ "event": { "…": "CÙNG JSON với GET /api/events/{slug}", "related": [] },
  "summary": { "…": "như một dòng sự kiện ở dashboard (phase, sold, revenue…)" },
  "organizer": { "orgName": "…", "code": "ORG-00012", "email": "…", "phone": "…" } }
```
Lỗi 404 `Sự kiện không tồn tại`; 409 `Sự kiện chưa có suất diễn nào để xem trước` khi sự kiện không còn suất nào đang hoạt động (2026-11-09: trước đây lỗi 500). Sự kiện do sàn tự bán thì `organizer` là `null`.

`POST /api/admin/events/{id}/review` có lỗi mới: duyệt (`approve`) khi suất đầu tiên đã bắt đầu → 409 `Đã qua giờ diễn, không thể duyệt`. Trả lại (`reject`) vẫn được.

**Gợi ý giao diện:** nút "Xem hồ sơ" trên thẻ chờ duyệt mở ngăn kéo toàn màn hình. Ngăn kéo dựng **đúng component trang sự kiện của khán giả** từ `event` (dùng `reviveEvent`):
- có dải "XEM TRƯỚC — CHƯA CÔNG KHAI";
- nút mua bị vô hiệu;
- sơ đồ ở chế độ chỉ xem;
- chỗ đặt các nút Duyệt / Trả lại / Gỡ sự kiện (D4).

Khi nhận 409: hiện lỗi và tải lại danh sách chờ duyệt.

#### F4 · Sửa sự kiện theo sơ đồ

`PATCH /api/organizer/events/{id}` nhận thêm `layout`, `mapId`, `prices`, giống lúc tạo. `GET /api/organizer/events/{id}` → `form` có sẵn `layout`, `mapId`, `prices`.

| Mức sửa (`editable.mode`) | Được làm | Lỗi |
|---|---|---|
| `full` (chờ duyệt / bị trả lại) | đổi tự do giữa `list` ⇄ `zones` ⇄ `seats`, đổi sơ đồ, đổi giá; máy chủ sinh lại hạng vé | 400 như lúc tạo |
| `limited` (đã duyệt, chưa diễn) — sự kiện theo sơ đồ | chỉ đổi giá của **nhóm chưa bán vé nào** | 409 `Sự kiện đã duyệt không thể đổi kiểu bán vé`, 409 `Sự kiện đã duyệt không thể đổi sơ đồ`, 409 `Nhóm “<label>” đã có người mua, không đổi được giá` |
| `limited` — sự kiện `list` | như D2 (không đổi sang sơ đồ được → 409 kiểu bán vé) | |

**Gợi ý giao diện (F2 + F4):**
- Form tạo / sửa có bộ chọn "Loại vé / Sơ đồ khu / Sơ đồ ghế".
- Khi chọn sơ đồ:
  - danh sách sơ đồ đúng loại;
  - mỗi nhóm một ô giá, kèm màu và sức chứa, cùng tổng sức chứa;
  - bên cạnh là **bản xem trước dùng chính component sơ đồ của khán giả**, giá lấy theo số đang nhập.
- Khi sửa ở mức `limited`: khoá phần chọn sơ đồ, khoá ô giá của nhóm đã bán (tổng `form.tiers[*].sold` của các hạng thuộc nhóm > 0).
- Chặn ngay trên giao diện khi thiếu giá: hiện "Nhập giá cho nhóm …".

**Postman:**
- Thư mục 6: "Sơ đồ khu / ghế có sẵn", "Tạo sự kiện theo sơ đồ khu" (tự lưu `eventId`).
- Thư mục 7: "Xem trước hồ sơ sự kiện".

### 2.6 Wizard tạo / sửa sự kiện 4 bước (kiểu Ticketbox) — ĐÃ XONG (2026-11-09, full-stack)

> Thiết kế: `docs/specs/2026-11-09-event-wizard-design.md` · Kế hoạch: `docs/plans/2026-11-09-event-wizard.md` · Migration **0009** (`alembic upgrade head`).

**Giao diện:** `frontend/src/pages/Organizer/create/`
- `EventWizard.jsx` (state + điều hướng, dùng cho Tạo và Sửa), `Stepper.jsx` (thanh 4 bước), `ImageDrop.jsx` (upload ảnh)
- `StepInfo.jsx` → `StepTickets.jsx` (dùng `MapPricing`) → `StepSettings.jsx` → `StepPayout.jsx`
- `payload.js` (hàm thuần Draft ⇄ JSON API + kiểm tra từng bước), `ui.jsx` (ô nhập dùng chung)
- Test: `payload.test.js`, `EventWizard.test.jsx`, `OrganizerDashboard.test.jsx`.
- Trang khách: banner + nhãn "Sự kiện Online" ở `EventHero.jsx`, mục "Điều khoản" (`EventTerms` trong `EventSections.jsx`). Hộp Rút tiền điền sẵn tài khoản đã lưu.

**Hành vi:**
- Tạo mới: "Tiếp tục" chỉ kiểm tra bước hiện tại; bấm bước đã qua để quay lại (dữ liệu giữ nguyên); bước 4 bắt buộc nhập ngân hàng; nút cuối "Gửi sàn duyệt".
- Sửa: đi tự do giữa 4 bước, "Lưu thay đổi" ở mọi bước (kiểm tra cả 4 bước, nhảy tới bước lỗi đầu tiên); ngân hàng chỉ kiểm tra khi có nhập.
- Lỗi máy chủ: hiện câu `error` ở đầu wizard và nhảy tới bước chứa ô sai.

**`POST /api/organizer/upload?kind=poster|banner`** — vai trò organizer, `multipart/form-data`, trường `file` (đường dẫn duy nhất không phải JSON).
→ **201** `{ "url": "/api/uploads/<32 hex>.<jpg|png|webp>" }`

| Mã | Câu lỗi | Khi nào |
|---|---|---|
| 400 | `Loại ảnh không hợp lệ` | `kind` khác `poster` / `banner` |
| 400 | `Thiếu tệp ảnh` | không có trường `file` |
| 400 | `Chỉ nhận ảnh JPG, PNG hoặc WebP` | chữ ký đầu file không phải JPEG / PNG / WebP (đuôi tên file không được tin) |
| 413 | `Ảnh tối đa 2 MB` | file > 2 MB |
| 415 | `Ảnh phải gửi dạng multipart/form-data` | gửi JSON / kiểu khác |

`GET /api/uploads/<tên>` trả ảnh (`X-Content-Type-Options: nosniff`, cache 1 năm); tên khác mẫu → 404.

**`POST` / `PATCH /api/organizer/events`** nhận thêm (đều tuỳ chọn, body cũ vẫn hợp lệ):
```json
{ "posterUrl": "/api/uploads/….jpg", "bannerUrl": null, "isOnline": false,
  "terms": "Không hoàn vé.\n\nMang CCCD.", "saleEnd": "2026-12-19T23:00", "contactEmail": "hotro@btc.vn",
  "tiers": [{ "name": "VIP", "price": 500000, "quantity": 20, "perks": "", "maxPerOrder": 4 }],
  "payout": { "bankName": "Vietcombank", "accountNumber": "0123456789", "accountHolder": "CONG TY", "branch": "Hà Nội" } }
```

| Mã | Câu lỗi |
|---|---|
| 400 | `Ảnh không hợp lệ` (URL không phải do `/organizer/upload` sinh ra) |
| 400 | `Giờ đóng bán không hợp lệ` · `Giờ đóng bán phải sau giờ mở bán` · `Giờ đóng bán phải sau thời điểm hiện tại` · `Giờ đóng bán không được muộn hơn giờ diễn` |
| 400 | `Loại vé “X”: tối đa mỗi đơn từ 1 đến 20` (không gửi → mặc định 10) |
| 400 | `Điều khoản tối đa 4000 ký tự` |
| 400 | `Thông tin nhận tiền không hợp lệ` · `Vui lòng nhập tên ngân hàng` · `Số tài khoản chỉ gồm 6–20 chữ số` · `Vui lòng nhập tên chủ tài khoản` · `Chi nhánh tối đa 60 ký tự` |
| 409 | `Sự kiện đã duyệt không thể đổi hình thức Online / Offline` (PATCH, mức `limited`) |

- `isOnline: true` và `city` rỗng → máy chủ lưu `city = "Online"`; `venue` là tên nền tảng.
- `payout` lưu lên hồ sơ Ban tổ chức (dùng cho mọi sự kiện), không lưu theo sự kiện.
- Mức `limited` (đã duyệt) vẫn đổi được: ảnh, điều khoản, giờ đóng bán, `maxPerOrder`, ngân hàng.

**Đọc ra:**
- `GET /api/organizer/events/{id}` → `form` thêm `posterUrl`, `bannerUrl`, `isOnline`, `terms`, `saleEnd`, `tiers[*].maxPerOrder`.
- `GET /api/organizer/me` → `organizer.payout` (`null` nếu chưa lưu).
- `GET /api/events/{slug}` (và xem trước của Admin) → `posterUrl`, `bannerUrl`, `isOnline`, `terms`, `saleEndsAt`.
- `POST /api/orders` sau giờ đóng bán → **409** `Đã hết thời gian bán vé`.

### 2.7 Bước 1 chi tiết: Tỉnh / Phường, số nhà, khối Ban tổ chức, mẫu mô tả — ĐÃ XONG (2026-11-09, full-stack)

> Thiết kế: `docs/specs/2026-11-09-wizard-step1-locations-design.md` · Kế hoạch: `docs/plans/2026-11-09-wizard-step1-locations.md` · Migration **0010** (nạp sẵn 34 tỉnh / 3.321 phường xã từ `backend/seed/locations_2025.json`).

**Giao diện:** `frontend/src/pages/Organizer/create/StepInfo.jsx` (Tỉnh/Thành → Phường/Xã → Số nhà, tên đường; khối Ban tổ chức; nút "Dùng mẫu" / "Hoàn tác"), hook `frontend/src/hooks/useLocations.js` (`useProvinces`, `useWards`), mẫu `DESCRIPTION_TEMPLATE` trong `create/payload.js`. Trang sự kiện hiện logo ở mục "Ban tổ chức".

**API công khai**
- `GET /api/locations/provinces` → `{ "provinces": [{ "code": 1, "name": "Thành phố Hà Nội", "shortName": "Hà Nội" }, …] }` (34, theo tên).
- `GET /api/locations/provinces/{code}/wards` → `{ "wards": [{ "code": 70, "name": "Phường Hoàn Kiếm" }, …] }`; mã sai → 404 `Không tìm thấy tỉnh / thành phố`.

**Form sự kiện (POST / PATCH `/api/organizer/events`)** nhận thêm:
```json
{ "provinceCode": 1, "wardCode": 70, "street": "1 Tràng Tiền",
  "organizer": { "orgName": "Công ty ABC", "description": "…", "logoUrl": "/api/uploads/….png" } }
```
- Có `provinceCode` (Offline) → máy chủ đặt `city` = tên ngắn (`Hà Nội`, `TP.HCM`…, khớp bộ lọc trang chủ) và `address` = `"<số nhà>, <tên phường>"`; `city` / `address` gửi kèm bị bỏ qua.
- Không có `provinceCode` → như cũ (city / address dạng chữ) — sự kiện tạo trước 0010 vẫn sửa được.
- `isOnline: true` → bỏ qua và xoá tỉnh / phường / số nhà.
- Mức `limited`: đổi tỉnh = đổi thành phố → 409 `Sự kiện đã duyệt không thể đổi thành phố`; đổi phường / số nhà được.
- `organizer` lưu lên hồ sơ Ban tổ chức (mọi sự kiện), cùng transaction với sự kiện.

| Mã | Câu lỗi |
|---|---|
| 400 | `Tỉnh / thành phố không hợp lệ` · `Phường / xã không thuộc tỉnh / thành đã chọn` · `Vui lòng nhập số nhà, tên đường (2–80 ký tự)` |
| 400 | `Thông tin ban tổ chức không hợp lệ` · `Vui lòng nhập tên ban tổ chức (2–80 ký tự)` · `Thông tin ban tổ chức tối đa 500 ký tự` · `Ảnh không hợp lệ` |

**`PATCH /api/organizer/profile`** (vai trò organizer) — body `{orgName, description, logoUrl}` → 200 `{ "organizer": { "orgName", "description", "logoUrl" } }`; lỗi như bảng trên.
**Upload:** `POST /api/organizer/upload?kind=logo` (ảnh vuông 275×275, quy tắc như poster / banner).
**Đọc ra:** `form` thêm `provinceCode`, `wardCode`, `street`; `GET /api/organizer/me` → `organizer.logoUrl`; `GET /api/events/{slug}` → `organizer.logoUrl`.

**CSDL:** khoá ngoại ghép `fk_events_ward (province_code, ward_code) → wards(province_code, code)` làm CSDL tự chặn phường sai tỉnh; `ck_events_ward_needs_province`. `seed.reset_all` không xoá 2 bảng địa giới.

### 2.8 Ban tổ chức tự tạo sơ đồ khu / ghế (form tự sinh sơ đồ) — ĐÃ XONG (2026-11-09, full-stack)

> Thiết kế: `docs/specs/2026-11-09-organizer-map-builder-design.md` · Kế hoạch: `docs/plans/2026-11-09-organizer-map-builder.md` · Migration **0012** (`venue_maps.organizer_id`, `created_at`, `spec`); migration **0011** gán mã tỉnh cho sự kiện cũ.

**Nguyên tắc:** 5 sơ đồ có sẵn (Arena, Nhà hát lớn, Hội trường, Nhà hát 2 tầng, Sân khấu kịch) là **mẫu tham khảo** (`organizer_id` NULL) — sự kiện mới không chọn được; sự kiện cũ đang dùng vẫn chạy. BTC khai báo hạng giá + khu / khu ghế, **máy chủ tự sinh hình vẽ** (`backend/app/services/map_builder.py`), khách đặt vé trên sơ đồ như cũ.

**Giao diện:** `frontend/src/pages/Organizer/components/MapPricing.jsx` (bước 2: "Sơ đồ của tôi", "Tạo sơ đồ mới", "Sửa sơ đồ", "Nhân bản để sửa", "Xem sơ đồ mẫu"), `create/MapBuilder.jsx` (trình tạo toàn màn hình: trái form, phải xem trước), `components/MapView.jsx` (vẽ bằng ZoneMap / SeatMap của khách).

**Spec của trình tạo** (body của preview / POST / PUT):
```json
{ "kind": "zones", "name": "Hội trường A",
  "groups": [{ "label": "VIP", "color": "#f2b705", "maxPerOrder": 4, "perks": "" }, { "label": "Thường" }],
  "zones": [{ "label": "VIP 1", "group": 0, "capacity": 100 }, { "label": "Khu A", "group": 1, "capacity": 300 }] }
```
Sơ đồ ghế thay `zones` bằng `"sections": [{ "name": "Khu A", "rows": 10, "seatsPerRow": 20, "group": 0 }]` (hàng A…Z, ghế 1…n, mã ghế `K1-A1`). `group` = chỉ số hạng giá.

| API | Kết quả |
|---|---|
| `GET /api/organizer/venue-maps` | `{ maps: [...], templates: [...] }`; mỗi sơ đồ `id, kind, name, capacity, groups[{id,label,color,capacity,maxPerOrder,perks}], spec, events, locked, mine` |
| `POST /api/organizer/venue-maps/preview` | `{ map: <JSON như GET /api/maps/{id}>, capacity }` — không lưu |
| `POST /api/organizer/venue-maps` | 201 `{ map }` (mã `btc<id BTC>-<n>`) |
| `PUT /api/organizer/venue-maps/{id}` | 200 `{ map }` — thay toàn bộ (đổi được cả loại) khi chưa sự kiện nào dùng |
| `DELETE /api/organizer/venue-maps/{id}` | 200 `{ deleted: true }` (gửi body `{}` như mọi request ghi) |
| `POST /api/organizer/venue-maps/{id}/duplicate` | 201 `{ map }` bản sao "<tên> (bản sao)" |

| Mã | Câu lỗi |
|---|---|
| 404 | `Không tìm thấy sơ đồ` (không phải của mình, hoặc là mẫu) |
| 409 | `Sơ đồ đang được dùng cho sự kiện, hãy nhân bản để sửa` (PUT / DELETE) |
| 400 | `Loại sơ đồ không hợp lệ` · `Vui lòng nhập tên sơ đồ (2–60 ký tự)` · `Cần từ 1 đến 8 hạng giá` · `Hạng giá <i>: nhập tên (1–30 ký tự)` · `Tên hạng giá bị trùng: <tên>` · `Hạng giá “<tên>”: màu không hợp lệ` · `Hạng giá “<tên>”: tối đa mỗi đơn từ 1 đến 20` · `Hạng giá “<tên>” chưa có khu nào` |
| 400 | `Cần từ 1 đến 30 khu` · `Khu <i>: nhập tên (1–30 ký tự)` · `Tên khu bị trùng: <tên>` · `Khu “<tên>”: sức chứa từ 1 đến 50.000` · `Khu “<tên>”: hạng giá không hợp lệ` |
| 400 | `Cần từ 1 đến 12 khu ghế` · `Khu “<tên>”: số hàng từ 1 đến 26` · `Khu “<tên>”: số ghế mỗi hàng từ 1 đến 40` · `Sơ đồ tối đa 2.000 ghế (đang có <n>)` |

**Tạo / sửa sự kiện:** `mapId` phải là sơ đồ của chính BTC, hoặc sơ đồ sự kiện đang sửa đã dùng từ trước — khác → 400 `Sơ đồ không hợp lệ`.

### 2.9 Sơ đồ bằng ảnh do BTC tải lên + vùng bấm trên ảnh — ĐÃ XONG (2026-11-09, full-stack; thay phần "tự sinh hình vẽ" của 2.8)

> Thiết kế: `docs/specs/2026-11-09-image-maps-design.md` · Kế hoạch: `docs/plans/2026-11-09-image-maps.md` · Migration **0013** (`venue_maps.image_url` + 8 mẫu ảnh).

**Nguyên tắc:** sơ đồ của BTC = **ảnh sơ đồ tự tải lên** + hạng giá + khu (tên, hạng, sức chứa) + (tuỳ chọn) **vùng bấm** từng khu — khung chữ nhật xoay được, toạ độ theo hệ ảnh rộng 1000 (cao theo tỉ lệ ảnh). Khách bấm vùng trên ảnh để chọn khu, hoặc chọn trong danh sách ngay dưới ảnh (khu chưa có vùng vẫn mua được). API đặt vé không đổi. Kiểu "Sơ đồ ghế" chỉ còn cho sự kiện cũ. Mẫu: 8 ảnh (`frontend/public/map-templates/`) + 5 mẫu vẽ tay — chỉ xem.

**Giao diện:** `components/booking/ImageZoneMap.jsx` (ảnh + SVG vùng bấm — dùng ở trang đặt vé, bước 2, xem trước Admin), `components/booking/TicketPickers.jsx` (`ZoneMapArea` + danh sách khu), `pages/Organizer/create/MapBuilder.jsx` (tải ảnh, hạng giá, khu, "Vẽ vùng" kéo chuột trên ảnh, kéo để di chuyển, thanh "Xoay vùng", "Xoá vùng"), `components/MapPricing.jsx` (tab "Sơ đồ khu (ảnh)", mẫu ảnh trong "Xem sơ đồ mẫu").

**Spec (POST / PUT `/api/organizer/venue-maps`):**
```json
{ "name": "Hội trường A", "imageUrl": "/api/uploads/<32 hex>.png", "imageWidth": 800, "imageHeight": 600,
  "groups": [{ "label": "VIP", "color": "#f2b705", "maxPerOrder": 4 }, { "label": "GA" }],
  "zones": [{ "label": "VIP 1", "group": 0, "capacity": 100, "area": { "x": 100, "y": 50, "w": 200, "h": 80, "rotate": -15 } },
            { "label": "GA 1", "group": 1, "capacity": 500, "area": null }] }
```
Ảnh tải qua `POST /api/organizer/upload?kind=map`. `GET /api/maps/{id}` trả thêm `imageUrl`, `viewBox` `"0 0 1000 H"`, `image {width, height}`, `zones[*].shape` = `{type: "rect", x, y, w, h, rotate}` hoặc `{type: "none"}`. Danh sách `/api/organizer/venue-maps` có `imageUrl`. Đã bỏ `POST /api/organizer/venue-maps/preview`.

| Mã | Câu lỗi mới |
|---|---|
| 400 | `Vui lòng tải ảnh sơ đồ` · `Kích thước ảnh không hợp lệ` (50–10.000 px) · `Khu “<tên>”: vùng trên ảnh không hợp lệ` (w, h ≥ 10; trong ảnh; xoay −45…45) · `Cần từ 1 đến 60 khu` · `Loại sơ đồ không hợp lệ` (gửi `kind: "seats"`) |

### 2.10 Khu đứng / Chỗ ngồi — ảnh sơ đồ chỉ để xem — ĐÃ XONG (2026-11-09; thay vùng bấm của 2.9)

> Thiết kế: `docs/specs/2026-11-09-standing-seated-design.md` · Kế hoạch: `docs/plans/2026-11-09-standing-seated.md` · Không đổi CSDL.

**Kiểu bán vé (bước 2):** `Loại vé` | `Khu đứng` | `Chỗ ngồi` (= `events.layout` `list` | `zones` | `seats`). Mỗi sự kiện chỉ bán một kiểu.

**Sơ đồ của BTC:** tên + **ảnh sơ đồ** (chỉ để người mua xem, không tương tác) + hạng giá + khu.
- Khu đứng (`kind: "zones"`): `zones: [{label, group, capacity}]` → người mua chọn khu trong danh sách + số lượng.
- Chỗ ngồi (`kind: "seats"`): `zones: [{label, group, rows, seatsPerRow}]` → máy chủ sinh ghế (`<mã khu>-<hàng><số>`, `section` = mã khu); người mua chọn khu → **lưới ghế** của khu → chọn ghế (giữ ghế nguyên tử, 409 khi vừa có người mua).
- Lỗi mới: `Khu “<tên>”: số hàng từ 1 đến 26` · `Khu “<tên>”: số ghế mỗi hàng từ 1 đến 40` · `Sơ đồ tối đa 5.000 ghế (đang có <n>)`. Bỏ vùng bấm (`area` bị bỏ qua) và `imageWidth/Height`.

**`GET /api/maps/{id}` (sơ đồ ảnh):** `imageUrl`, `groups`, `zones [{id, label, group, cap, shape}]` (chỗ ngồi: `shape = {type: "grid", rows, seatsPerRow}`), chỗ ngồi thêm `seats [{id, row, num, section, group, label}]`. Vé chỗ ngồi có `seat` = "<khu> · Hàng B · Ghế 2".

**Giao diện:** `create/MapBuilder.jsx` (prop `kind`), `components/MapPricing.jsx`, `components/MapView.jsx` (ảnh), `components/booking/TicketPickers.jsx` (`MapImage`, `ZoneList`, `ImageSeatArea`, `SeatGrid`). `ImageZoneMap.jsx` đã xoá.

---

### 2.11 Sơ đồ vector bấm chọn: khu đứng + ghế trên cùng sơ đồ — ĐÃ XONG (2026-11-11; thay 2.10 cho sơ đồ mới)

Thiết kế: `docs/specs/2026-11-11-vector-venue-maps-design.md`. Migration 0014.

**API**
- `GET /api/organizer/venue-maps` → `{maps}` (không còn sơ đồ mẫu); sơ đồ vector có `spec.version = 3`, `kind` = `zones | seats | mixed`.
- `POST /api/organizer/venue-maps/{id}/duplicate` → 201 `{map}`: bản sao sơ đồ CỦA MÌNH; sơ đồ khác → 404.
- `POST /api/organizer/venue-maps`, `PUT /api/organizer/venue-maps/{id}` — body spec v3 (tối đa 512 KB):
  `{version: 3, name, imageUrl?, height, groups: [{label, color, maxPerOrder, perks}], decor: [{kind: stage|block, label, points} | {kind: label, label, x, y, size}], zones: [{label, group, kind: "standing", points, capacity} | {label, group, kind: "seated", points?, seating: {x, y, rotation, rows, seatsPerRow, rowCounts?, spacing, rowGap, curve, rowStart, numberStart, numberStep, reverse, removed: ["A3"], accessible: ["K1"]}}]}`.
  Lỗi 400 `{error}` nêu đúng khu / trường sai; 409 khi sơ đồ đang được sự kiện dùng.
- `GET /api/maps/{id}` (sơ đồ vector): `format: "vector"`, `viewBox`, `decor`, `rowLabels [{x, y, text, zone}]`, `zones [{id, label, group, cap, kind, shape: {type: "poly", points, lx, ly, seatR?}}]`, `seats [{id, x, y, row, num, section, group, label, type?: "accessible"}]`.
- Sự kiện: `layout` thêm `mixed`; `tiers[*].seated` = true → hạng bán theo ghế (id = mã nhóm), false → theo số lượng (id = mã khu đứng).
- `POST /api/orders` cho sự kiện `mixed`: `items` (khu đứng) HOẶC `seats` — từ 2026-11-11 không được cả hai trong một đơn (400, xem mục 1.4); không chọn gì → 400; ghế vừa bị mua → 409.

**Giao diện (đã làm, nhóm có thể thay vỏ)**
- Người mua: `components/booking/VenueMap.jsx` — bấm khu đứng → chọn số lượng; bấm khu ngồi → phóng to, bấm ghế; hết vé → xám; ghế xe lăn = ô vuông viền trắng.
- BTC: bước 2 "Kiểu bán vé" = Loại vé | Sơ đồ chỗ; "Tự dựng sơ đồ mới" → `MapBuilder.jsx` (công cụ: chọn/kéo, đa giác, chữ nhật, khối ghế, sân khấu, vật trang trí, nhãn; xoay, độ cong, hình thang, sửa từng ghế, hoàn tác Ctrl+Z).
- Logic tách riêng để đổi giao diện không đụng logic: `pages/Organizer/create/mapBuilder/useMapEditor.js`, `utils/venueGeometry.js`.

### 2.12 Chợ vé bán lại (resale) — ĐÃ XONG (2026-11-11, full-stack, migration 0016)

Thiết kế: `docs/specs/2026-11-11-resale-market-design.md`. Khách đăng bán vé của mình (giá ≤ giá gốc), khách khác
mua và nhận **vé mã mới**; vé cũ hết hiệu lực. Đơn mua lại có `kind: "resale"` và **không** tính vào doanh thu ban
tổ chức. Mã vé (= mã check-in) không bao giờ xuất hiện ở API công khai.

| Method | Path | Body / query | Trả về |
|---|---|---|---|
| GET | `/api/resale/mine` (đăng nhập) | — | `{eligible:[{slug,title,posterUrl,showId,start,startTime,venue,tierId,tierName,color,tickets:[{code,price,orderId,seat:{row,num}\|null}]}], listings:[Listing], earnedTotal, feePct, cutoffHours}` |
| GET | `/api/resale/events` | — | `{events:[{slug,title,city,venue,posterUrl,bannerUrl,start,startTime,resaleCount,minPrice}]}`: mọi sự kiện đang có vé bán lại, xếp theo ngày diễn (trang `/ve-ban-lai`) |
| POST | `/api/resale/listings` | `{ticketCodes:[…], price, allowPartial}` | 201 `{listing: Listing}` |
| PATCH | `/api/resale/listings/{id}` | `{price}` | `{listing}`; 409 khi đang có người giữ chỗ hoặc tin đã đóng |
| DELETE | `/api/resale/listings/{id}` | `{}` (bắt buộc gửi JSON) | `{listing}` (status `cancelled`) |
| GET | `/api/events/{slug}/resale` | `?show=&tier=&sort=price_asc\|price_desc\|newest&partial=true` | `{event:{slug,title,posterUrl,venue,address,city,start,startTime,endTime}, shows:[{id,start,startTime}], tiers:[{id,name,color}], listings:[Listing]}` |
| POST | `/api/resale/listings/{id}/hold` (đăng nhập) | `{qty?}` hoặc `{seatIds?}`, kèm `price?` (giá đang thấy, khác giá tin → 409) | 201 `{hold}` (như `POST /orders/hold`: đơn `pending` `kind:"resale"` giữ 15 phút, thêm `resale:{listingId,price,originalPrice,discountPct}`; ghế lấy từ vé đang giữ) |
| POST | `/api/resale/listings/{id}/buy` | — | **410** (đã bỏ mua một bước, dùng `/hold`) |

`Listing` = `{id (RSL+9 số), slug, title, tier:{id,name,color\|null}, allowPartial, qty (còn bán), soldQty, seats:[{id,row,num}],
showId, start, startTime, price, originalPrice, discountPct, maxBuy (còn mua thêm được bao nhiêu vé theo hạn mức; null nếu tin của mình / chưa đăng nhập), feePct, netPrice, status: listed|sold|cancelled|closed, earned (đã trừ phí), createdAt, mine}`.

Lỗi (`{error}`): 400 "Giá bán lại không được cao hơn giá gốc 2.500.000 ₫" · "Giá bán lại tối thiểu 10.000 ₫" ·
"Chọn từ 1 đến 10 vé để đăng bán" · "Vé không thuộc tài khoản của bạn" · "Vé đã soát vào cổng, không bán lại được" ·
"Các vé trong một tin phải cùng suất và cùng hạng vé" · "Suất diễn đã bắt đầu, không bán lại được" ·
"Không thể mua tin của chính bạn" · "Tin này chỉ bán cả N vé" · "Tin chỉ còn N vé"; 404 "Không tìm thấy tin bán lại";
400 "Chỉ đăng bán lại được trước giờ diễn ít nhất N giờ"; 409 "Bạn đã có N vé <hạng> cho suất này — tối đa M vé mỗi tài khoản" (mua; vé mua ở chợ tính vào hạn mức) · "Vé đã nằm trong tin bán khác" · "Vé vừa được người khác mua hoặc tin đã đóng" · "Suất diễn đã bắt đầu, tin bán lại đã đóng".

**Mua lại = luồng đặt vé thường (spec `2026-11-22-resale-hold-confirm-design.md`, migration 0023):** chọn vé trong hộp thoại → `POST /resale/listings/{id}/hold` (vé của tin chuyển `held`, 15 phút) → `/dat-ve/:orderId/cau-hoi` (chỉ thông tin người nhận, không câu hỏi của BTC) → `/dat-ve/:orderId/thanh-toan` (thêm ô tick "vé bán lại", không mã giảm giá; `POST /orders/{id}/confirm` chuyển nhượng vé) → hoàn tất. Hết hạn / huỷ giữ chỗ: vé về `listed` (về `cancelled` nếu người bán đã gỡ tin lúc đang giữ), kho BTC không đổi. Phía bán: bấm "Đăng bán" mở hộp xác nhận (phí, số tiền nhận, hai ô "Tôi hiểu") rồi mới `POST /resale/listings`.

Từ 2026-11-22 (spec `2026-11-22-resale-guards.md`, migration 0022): người bán trả phí `feePct`% (chụp vào tin lúc đăng; người mua vẫn trả đúng giá tin), chỉ đăng bán được khi suất còn ≥ `cutoffHours` giờ, và vé mua ở chợ tính vào hạn mức mỗi tài khoản.

Khác: `GET /api/events/{slug}` và thẻ sự kiện có `resaleCount` thật; `GET /api/orders` thêm `kind` cho đơn và
`transferredAt`, `resale: {status: listed|sold, listingId, price} | null` cho từng vé (vé đang bán / đã bán lại → ẩn QR);
soát vé trả 409 "Vé đang được đăng bán lại" / "Vé đã chuyển nhượng cho người khác".

Trạng thái giao diện: đang tải (khung xương), trống ("Chưa có vé bán lại cho suất này" + nút mua vé thường), lỗi
(câu `error` + Thử lại), 409 khi mua (toast + tải lại danh sách). Giao diện tạm: `/ban-lai-ve` (người bán, link trên
header bên trái "Tạo sự kiện"), `/su-kien/:slug/ban-lai` (người mua; mục "Vé bán lại" trên thanh danh mục chỉ hiện ở
trang của một sự kiện). Logic trong `src/hooks/useResale.js`.

#### Tiền bán lại vé kiểu escrow (migration 0024, 2026-11-22)

Người mua lại thanh toán → sàn **giữ** tiền; cùng transaction ghi một dòng `resale_earnings` (gross = giá tin × vé, fee = `fee_pct` của tin, net = gross − fee). Tiền thành **rút được** khi sự kiện diễn xong (ngày VN của suất cuối < hôm nay, cùng luật với rút tiền BTC). Đơn mua lại bị hoàn hoặc sự kiện bị huỷ → dòng sổ không còn tính (`status: "void"`), người bán không nhận. Người bán gửi yêu cầu rút (ngân hàng nhập trên từng yêu cầu), Admin duyệt.

| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/api/resale/earnings` (đăng nhập) | — | `{balance:{held,settled,pending,paid,available}, ledger:[{id,listingId,orderId,eventTitle,qty,gross,fee,net,status:held\|settled\|void,createdAt}], withdrawals:[{id,amount,bankName,accountNo,accountName,status,note,createdAt,processedAt}]}` |
| POST | `/api/resale/withdrawals` (đăng nhập) | `{amount≥50000, bankName, accountNo(6–20 số), accountName}` | 201 `{withdrawal, balance}`; 409 số dư không đủ (khoá `users` FOR UPDATE trước khi tính số dư) |
| GET | `/api/admin/resale-withdrawals?status=pending\|paid\|rejected\|all` (admin) | — | `{withdrawals:[{…, userName, userId, userAvailable}]}` |
| POST | `/api/admin/resale-withdrawals/{id}/decide` (admin) | `{decision:"paid"\|"rejected", note?}` (từ chối bắt buộc ghi chú 3–300 ký tự) | `{withdrawal}`; 409 nếu đã xử lý |

`available = settled − pending − paid`. Số dư tính bằng MỘT truy vấn (`sql/queries/resale_balance.sql`, Q9: CTE + `SUM … FILTER` + `FULL JOIN`). UI: `components/resale/ResaleEarnings.jsx` (trang `/ban-lai-ve`), tab "Bán lại vé" trong `Admin/components/FinanceView.jsx`; `WithdrawDialog` dùng chung có prop `endpoint`.

### 2.13 Giữ vé 15 phút + Bảng câu hỏi khi đặt vé — ĐÃ XONG (2026-11-11, full-stack, migration 0018 + 0019)

Spec: `docs/specs/2026-11-11-checkout-hold-questions-design.md` · Kế hoạch: `docs/plans/2026-11-11-checkout-hold-questions.md`.

**Luồng 4 bước (Chọn vé → Bảng câu hỏi → Thanh toán → Hoàn tất):** chọn vé → `POST /api/orders/hold` (đơn `pending`, giữ kho + ghế 15 phút, CHƯA có vé) → `/dat-ve/:orderId/cau-hoi` (Bảng câu hỏi) → `/dat-ve/:orderId/thanh-toan` → `POST /api/orders/{id}/confirm` (đơn `paid`, lúc này mới sinh vé). Đồng hồ đếm ngược chạy từ bước Bảng câu hỏi tới hết bước Thanh toán. Từ Thanh toán **quay lại Bảng câu hỏi để điền lại được** (nút "Quay lại bảng câu hỏi" hoặc nút Quay lại của trình duyệt, đơn giữ nguyên, không hỏi hủy đơn); **không có lối quay lại bước chọn vé** — rời hẳn khỏi luồng là hủy đơn. Hết giờ hoặc "Hủy đơn" → đơn `expired`, kho + ghế được trả. Câu hỏi do ban tổ chức dựng ở bước Cài đặt của wizard tạo / sửa sự kiện. `POST /api/orders` (một bước) vẫn dùng được, **không** thu câu trả lời.

| Phương thức | Đường dẫn | Việc | Lỗi |
|---|---|---|---|
| POST | `/api/orders/hold` | Giữ chỗ. Thân như `POST /orders` nhưng bỏ `buyer`, `method`, `coupon`. → `201 {hold}` | 400 sai dữ liệu / một hạng mỗi đơn · 409 hết vé, ghế vừa bị lấy, quá hạn mức tài khoản |
| GET | `/api/orders/{id}/hold` | Đọc lại đơn đang giữ (tải lại trang vẫn tiếp tục) → `{hold}` | 404 không phải đơn của bạn · **410** đã hết hạn / đã nhả / đã thanh toán |
| POST | `/api/orders/{id}/answers` | Lưu người nhận vé + câu trả lời: `{buyer:{name,email,phone}, answers:{mãCâuHỏi:giáTrị}}` (thay lần lưu trước) → `{hold}` | 400 giá trị sai · 404 · 409 hết hạn |
| POST | `/api/orders/{id}/confirm` | Thanh toán: `{method, coupon?}` (người mua đã lưu ở bước trước) → `{order}` có vé | 400 `Vui lòng trả lời: <câu>` (thiếu câu bắt buộc) · 409 hết hạn |
| DELETE | `/api/orders/{id}/hold` | "Chọn lại vé" / "Hủy đơn": nhả ngay → `204` | 404 |
| GET | `/api/events/{slug}/questions` | Câu hỏi của sự kiện (công khai) → `{questions:[{id,kind,label,help,required,options}]}` | 404 |
| GET / PUT | `/api/organizer/events/{id}/questions` | BTC xem / lưu toàn bộ danh sách theo thứ tự gửi | 400 · 409 xoá hoặc đổi loại câu đã có người trả lời · 404 |

- `hold` = `{id, status, expiresAt, serverNow, slug, title, showId, start, startTime, endTime, venue, address, items:[{tierId,name,price,qty}], seats:[{id,label}], subtotal, discount, coupon, total, buyer|null, answers:{}}`.
- **Đồng hồ:** đếm lùi theo `expiresAt − serverNow` (giờ máy chủ), KHÔNG theo đồng hồ trình duyệt (`frontend/src/hooks/useHoldCountdown.js`).
- **Kiểu câu hỏi (3 mẫu như Ticketbox + câu Điều khoản):** `text` "Điền câu trả lời" (≤ 500 ký tự), `choice` "Chọn 1 câu trả lời" (một trong `options`, 2–8 lựa chọn), `multi` "Chọn nhiều câu trả lời" (migration 0020: `answers[mã]` là **mảng** các lựa chọn, máy chủ lưu JSON theo thứ tự `options` và trả lại mảng; sổ đơn hiện "A, B"), `consent` (chỉ nhận `"true"`, dùng cho câu Điều khoản). Giao diện BTC (bước Cài đặt): công tắc "Mở bảng câu hỏi" + nút thêm theo từng mẫu; tắt = chỉ còn câu Điều khoản. Câu `terms` (Điều khoản và điều kiện) luôn có, bắt buộc, không xoá được.
- **Mọi request ghi vào /api phải là JSON** (kể cả `DELETE`) — `api()` của frontend đã tự gửi `Content-Type: application/json`.
- **Dọn đơn hết hạn:** (1) nhả lười khi có người giữ / hỏi tồn kho cùng suất, (2) vòng lặp nền mỗi `HOLD_SWEEPER_SECONDS` (mặc định 60 giây, `0` = tắt) trong lifespan của FastAPI. Giữ vé 15 phút đổi bằng `HOLD_MINUTES`.
- Mỗi người **một đơn đang giữ cho mỗi suất**: giữ mới thì nhả đơn cũ. Hạn mức vé theo tài khoản chỉ tính đơn đã `paid` (đơn giữ chỗ không tự cộng dồn với chính nó).

**Trạng thái giao diện cần có:** đang tải đơn · hết giờ (thông báo + quay về chọn vé) · lỗi tải · đang lưu / đang thanh toán · 409 (về chọn vé) · 400 thiếu câu trả lời (về bước câu hỏi).

**Trang Thanh toán (theo ảnh `Screenshot 2026-11-11 175137.png`):** khối "Thông tin nhận vé" ở đầu cột trái ghi rõ vé điện tử nằm ở mục "Vé của tôi" của tài khoản nào, kèm người nhận / email / số điện thoại đã nhập (nút "Sửa thông tin nhận vé" về bước Bảng câu hỏi); dưới dòng "Tổng tiền" có ô tích đồng ý Điều khoản sử dụng + Chính sách đổi trả vé (mở tab mới) — **chưa tích thì nút Thanh toán bị khoá**. Chỉ là điều kiện giao diện, máy chủ không lưu việc tích này.

**Hộp thoại "Hủy đơn hàng?"** (ảnh `bantochucticketbox/Screenshot 2026-11-11 152650.png`): hiện khi người dùng ở trang đếm giờ mà bấm logo / menu / liên kết nội bộ hoặc nút Quay lại ở bước Bảng câu hỏi (ở bước Thanh toán, nút Quay lại đi về Bảng câu hỏi, không hỏi). "Hủy đơn" → `DELETE …/hold` rồi đi tiếp; "Ở lại" → giữ nguyên đơn và đồng hồ. Đóng tab / tải lại: trình duyệt chỉ cho hộp xác nhận mặc định (`beforeunload`), nếu vẫn rời đi thì đơn tự hết hạn sau 15 phút. App dùng `BrowserRouter` nên không có `useBlocker`: `useLeaveGuard` (`frontend/src/hooks/useLeaveGuard.js`) tự bắt click liên kết (pha capture) + `popstate`. Sau khi thanh toán thành công thì tắt chặn.

**Lưu ý cho đội làm giao diện mới:** logic nằm ở `services/checkout.js`, `hooks/useCheckout*.js`, `useHoldCountdown.js`, `useLeaveGuard.js`, `useCoupon.js`; component (`CheckoutFrame`, `LeaveOrderDialog`, `QuestionPage`, `PaymentPage`, `QuestionsEditor`) chỉ hiển thị nên thay giao diện được mà giữ nguyên các hook.

**Số liệu cần biết:** `tier_stock.sold` (cột "đã bán" trên bảng điều khiển) tính cả vé đang giữ chỗ tối đa 15 phút; doanh thu, báo cáo, rút tiền, sổ đơn, "Vé của tôi", check-in, bán lại chỉ tính đơn `paid`. Huỷ sự kiện: đơn đang giữ → `expired` + trả kho, **không** hoàn tiền.

**Sau lượt rà soát cuối (2026-11-11) — hành vi cần biết:**
- Gửi lại `POST /orders/{id}/confirm` cho đơn **đã thanh toán** (mất phản hồi, bấm lại, tab thứ hai) → `200` kèm đúng đơn đó, không sinh thêm vé và không báo "hết hạn".
- Vào thẳng `/dat-ve/:orderId/thanh-toan` khi chưa lưu bước Bảng câu hỏi (đơn chưa có người nhận vé) → tự chuyển về `/dat-ve/:orderId/cau-hoi`.
- Đang chờ máy chủ trả lời thanh toán thì **không** canh giờ / nhả đơn; hết giờ mà đơn đã trả thì đi tới "Vé của tôi", không báo hết giờ.
- Chọn lại đúng ghế mình đang giữ (đóng tab rồi quay lại) được ngay: đơn giữ cũ của chính người đó được nhả trước khi kiểm ghế.
- Đơn giữ chỗ bị bỏ dở (`expired`) không còn chặn BTC: nhả đơn xoá luôn câu trả lời; sự kiện chỉ có đơn giữ chỗ / hết hạn vẫn xoá hẳn được (đơn đang giữ bị xoá theo); bỏ một hạng vé chỉ có dòng đơn hết hạn được; xoá câu hỏi chỉ có câu trả lời của đơn bỏ dở được.
- Bộ soạn câu hỏi của BTC khoá lại khi không tải được câu hỏi đã lưu (có nút "Thử lại") để không ghi đè danh sách bằng bản mặc định.
- Thứ tự khoá phía máy chủ khi giữ chỗ: `users` → `orders` → ghế → `tier_stock` (chỉ các hạng cần dùng, một câu `SELECT … FOR UPDATE` theo `tier_id`, ngay trước khi cộng / trừ kho).

**Kiểm thử đồng thời (học phần: 2 kết nối thật):** `backend/tests/test_hold_concurrency.py` — xác nhận ↔ hết hạn cùng lúc (đúng một bên thắng, kho hoàn đúng một lần, `SKIP LOCKED` không chờ khoá), vé cuối cùng, hai tab cùng người.

### 2.14 Admin: gộp menu + công cụ vận hành — ĐÃ XONG (2026-11-22, migration 0025)

Menu admin còn 5 nhóm (`/quan-tri?muc=<nhóm>&tab=<tab con>`): **Bàn làm việc** · **Sự kiện** (Chờ duyệt | Ế đơn) · **Ban tổ chức & người dùng** (Ban tổ chức | Người dùng) · **Đơn & vé** (Sổ đơn & tra vé | Tin bán lại) · **Tiền** (Báo cáo | Rút tiền BTC + bán lại). `?muc=audit` = Nhật ký thao tác (mở từ cột phải Bàn làm việc). Bàn làm việc = danh sách "Cần xử lý" gom từ các API có sẵn (hồ sơ chờ duyệt, yêu cầu rút tiền BTC + bán lại, tin bán lại giá thấp, sự kiện ế đơn) — không có API riêng.

| Method | Path | Body | Trả về / lỗi |
|---|---|---|---|
| GET | `/api/admin/audit?action=&page=` | — | `{items:[{id,action,targetType,targetId,summary,adminName,createdAt}], total, page, pageSize:20}`; 400 action lạ |
| GET | `/api/admin/users?q=&role=&locked=yes\|no&page=` | — | `{users:[{id,name,email,phone,role,orgName,createdAt,locked,lockedReason}], total, page, pageSize:20}` |
| POST | `/api/admin/users/{id}/lock` | `{locked:true, reason(5–300)}` hoặc `{locked:false}` | `{user:{id,locked,lockedReason}}`; 400 thiếu lý do · 403 khoá admin · 404 · 409 đã ở trạng thái đó |
| GET | `/api/admin/resale-listings?flag=low\|all&status=listed\|sold\|cancelled\|all` | — | `{listings:[{id,eventTitle,tierName,price,facePrice,qty,status,sellerName,createdAt,flags:["low_price"\|"new_seller"]}]}` (tối đa 100) |
| POST | `/api/admin/resale-listings/{id}/remove` | `{reason(5–300)}` | `{listing:{id,status:"cancelled"}}`; 404 · 409 tin đã đóng |
| GET | `/api/admin/bank-transactions?status=open\|done\|matched\|all&page=` | — | `{items:[{id,amount,content,reference,status,receivedAt,orderId,orderStatus,buyer,resolution,resolvedAt,resolvedBy,note}], total, page, pageSize:20, openCount, openAmount}` (migration 0030) |
| POST | `/api/admin/bank-transactions/{id}/resolve` | `{resolution:"refunded"\|"ignored", note(3–300)}` | `{transaction}`; 400 · 404 · 409 đã ra vé / đã xử lý. Chỉ ghi nhận, không tự chuyển tiền |

- **Xác thực 2 lớp của Quản trị** (migration 0037): `GET /api/admin/totp` → `{enabled}`; `POST /setup {password}` → `{secret, uri}`; `POST /enable {code}`; `POST /disable {password, code}`. Khi đã bật, `POST /api/auth/login` và `/google` thiếu `otp` trả **202** `{otpRequired:true}` (chưa đăng nhập), gửi lại kèm `otp`; `POST /api/auth/reset` trả `{user:null, otpRequired:true}`. UI: `components/auth/TwoFactorBox.jsx` ở trang `/tai-khoan`.
- **Khoá tài khoản** (`users.locked_at/locked_reason`): trong CÙNG transaction đặt cờ khoá, xoá mọi `sessions` của người đó và ghi nhật ký. Người bị khoá đăng nhập nhận **403** "Tài khoản của bạn đã bị khoá…" (sau khi mật khẩu đúng, không lộ tài khoản tồn tại); `current_user` lọc `locked_at IS NULL` nên cookie cũ vô hiệu.
- **Nhật ký** `admin_audit_log` (17 loại action, gồm `event_approve|reject|cancel`, `withdraw_paid|reject`, `resale_withdraw_paid|reject`, `user_lock|unlock`, `listing_remove`, `money_refund|ignore`, `organizer_approve|reject`, `report_resolve`, `totp_enable|disable`): mỗi thao tác của admin ghi MỘT dòng ngay trong transaction của thao tác — thao tác rollback thì dòng nhật ký cũng không còn.
- **Gỡ tin** dùng lại `resale.cancel_listing(as_admin=True)`: nhả người đang giữ chỗ, vé về trạng thái mở khoá.
- Cờ `low_price` = giá tin < 50% giá gốc hạng vé; `new_seller` = người bán lập tài khoản trong 24 giờ.
- UI: `pages/Admin/AdminDashboard.jsx` + `components/{DeskQueue,UsersView,ResaleListingsView,AuditView,PendingCard}.jsx`.

#### Màn duyệt hồ sơ — khối `review` của `GET /api/admin/events/{id}` (2026-11-22, không migration)

Response thêm `review` (camelCase như mọi API): `checklist:[{key,label,status:"pass"|"warn"|"fail",note}]` (8 mục: `media`, `description`, `schedule`, `pricing`, `capacity`, `bank`, `terms`, `duplicate`), `organizerStats:{events,approved,rejections,ticketsSold,joinedAt,locked,lockedReason}|null`, `duplicateEvents:[{id,title,status}]`, `previousRejection:{reason,at}|null`, `detail:{posterUrl,bannerUrl,isOnline,layout,venue,address,city,category,description[],notes[],terms,saleStart,saleEnd,shows[],tiers[],map,questions[]}`.
Luật: mô tả (bỏ thẻ HTML) ≥300 pass / 100–299 warn / <100 fail · suất diễn: không suất tương lai hoặc đóng bán còn ≤2 giờ = fail, <24 giờ = warn · giá: lẫn hạng 0 ₫ = fail, toàn 0 ₫ = warn · có sơ đồ thì tổng chỗ (chỗ đứng + ghế) phải bằng tổng vé phát hành, không sơ đồ thì chỉ cần sức chứa > 0 · trùng = cùng tên (không phân biệt hoa thường) + địa điểm + giờ bắt đầu của một suất, với sự kiện đang chờ duyệt / đã duyệt khác. `previousRejection` lấy từ nhật ký `event_reject` (lý do nằm sau " — " trong `summary`; nên vẫn có khi BTC đã gửi lại và `reject_reason` bị xoá), không có thì dùng lý do đang lưu. `rejections` = số dòng nhật ký trả lại + hồ sơ `rejected` cũ chưa có nhật ký. UI: `Admin/components/EventPreview.jsx` + `ReviewParts.jsx` (2 cột: tab Hồ sơ chi tiết | Xem như khán giả, cột phải cố định; BTC bị khoá → khoá nút Duyệt; còn mục ✗ → hộp xác nhận; Trả lại có lý do nhanh, mục ✗ tick sẵn, tối đa 300 ký tự). Lý do trả lại giờ được ghi vào nhật ký thao tác.

### 2.15 Phòng chờ theo từng sự kiện — ĐÃ XONG (2026-12-29, full-stack, migration 0028)

Mỗi sự kiện cho tối đa `events.queue_limit` người (mặc định 50, từ 1 đến 1000) chọn vé / thanh toán cùng lúc. Còn chỗ thì vào thẳng; hết chỗ thì khách xếp hàng và tự được vào khi tới lượt: 5 phút chọn vé, rồi 15 phút thanh toán.

| Method | Path | Body | Trả về / lỗi |
|---|---|---|---|
| POST | `/api/events/{slug}/queue` | — | Vào hàng hoặc lấy lại chỗ → `Queue`; 400 chưa mở bán · 401 · 404 · 409 đã đóng bán · 410 sự kiện đã bị huỷ |
| GET | `/api/events/{slug}/queue` | — | Hỏi định kỳ sau `pollAfter` giây → `Queue`; cùng mã lỗi |
| DELETE | `/api/events/{slug}/queue` | — | 204, trả chỗ ngay (đang giữ vé thì chỗ còn tới khi hủy đơn / hết giờ) |
| GET | `/api/organizer/events/{id}/queue` | — | `{limit, active, waiting}`; 404 không phải sự kiện của mình |
| PUT | `/api/organizer/events/{id}/queue` | `{limit}` | như GET, không phải duyệt lại; 400 ngoài 1–1000 |

`Queue = {state:"waiting"|"active"|"none", code:"HC-000482"|null, ahead, aheadAtJoin, pickUntil, serverNow, soldOut, pollAfter:3|10}`. Đồng hồ đếm theo `pickUntil - serverNow`, không dùng giờ máy khách.

- `POST /orders/hold` và `POST /orders` trả **409** "Chưa tới lượt bạn" hoặc "Đã hết thời gian chọn vé". Người gọi chưa vào hàng được xử lý như vừa vào. Vé bán lại không qua phòng chờ.
- Đang chờ mà ngừng hỏi quá 120 giây (đóng trang, tắt màn hình) → `state: "none"`, xếp lại từ cuối. Hết 5 phút chọn vé: không ai chờ thì được thêm 5 phút, có người chờ thì về cuối hàng.
- Chỗ được trả khi thanh toán, hủy đơn, hết hạn, chuyển sang mua vé bán lại, hoặc sự kiện bị hủy.
- Khoá: `pg_advisory_xact_lock(28, event_id)` lấy trước mọi khoá khác, chỉ lúc vào hàng / cho người đầu hàng vào; dòng `event_queue` khoá sau cùng trong transaction đặt vé. Kiểm thử 2 kết nối thật: `backend/tests/test_event_queue_concurrency.py`.
- UI: `components/booking/WaitingRoom.jsx` (phủ toàn trang), `PickTimer.jsx`, `hooks/useEventQueue.js`, `services/queue.js`; ô của Ban tổ chức: `pages/Organizer/components/QueueLimit.jsx`.

## 3. Gợi ý khi tự custom giao diện

1. **Giữ hợp đồng, đổi trình bày.** Tên prop, đường dẫn API, các giá trị `status` / `phase` và nhãn trong `frontend/src/utils/status.js` là chung cho cả 3 giao diện. Muốn đổi chữ trên con dấu thì sửa một chỗ đó.
2. **Đổi token trước, đổi component sau.** Sửa bảng màu, font và bóng trong `frontend/src/styles/index.css`, rồi tới `frontend/src/components/common/` và `components/common/widgets.jsx`. Phần lớn các màn sẽ đổi theo mà không cần đụng logic.
3. **Test đọc chữ trên màn hình.** Vitest tìm phần tử theo nhãn và vai trò (vd. nút "Trang sau", ô "Mã vé", bảng "Theo hạng vé", chữ "Đã hoàn"). Nếu đổi câu chữ thì sửa test tương ứng trong `*.test.jsx`. Chạy `npm test` sau mỗi lần đổi.
4. **Đủ 3 trạng thái cho mọi màn có dữ liệu:** đang tải, rỗng, lỗi (học phần chấm). Mỗi màn lỗi nên có nút "Thử lại".
5. **Biểu đồ:** một biểu đồ một trục. Hai thước đo khác đơn vị (tiền và số vé) thì dùng nút chuyển hoặc hai biểu đồ riêng, không vẽ chung hai trục.
6. **Thiết kế cho điện thoại trước.** Cổng soát vé và "Vé của tôi" chủ yếu dùng trên điện thoại: nút to, chữ mã vé dễ đọc, thẻ kết quả nhìn từ xa vẫn thấy màu.
