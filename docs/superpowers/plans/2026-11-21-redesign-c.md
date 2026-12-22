# Làm lại giao diện TicketNhịp theo mẫu C — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay toàn bộ giao diện `frontend/src` sang phong cách mẫu C ("Báo": nền giấy ngà, tiêu đề serif, điểm nhấn xanh rêu) mà không đổi chức năng.

**Architecture:** Hệ giao diện đã đi qua token Tailwind v4 (`@theme` trong `src/styles/index.css`). Bước 1 thêm token mới theo tên ngữ nghĩa kèm **bí danh** cho tên cũ (`cream`, `paper`, `tomato`...) trỏ về giá trị mới, để app không vỡ giữa chừng. Sau đó chuyển từng khu vực (common → layout → cards → Home → Event → Booking → Tickets/Resale → còn lại → Organizer/Admin) sang token mới và bỏ kiểu cũ (bóng đổ cứng, viền dày, thẻ nghiêng, bo tròn lớn). Cuối cùng xoá bí danh. Một test quét mã (`designTokens.test.js`) có danh sách thư mục được miễn, thu hẹp dần sau mỗi task, nên không thể bỏ sót.

**Tech Stack:** React 19, Vite 8, Tailwind v4, react-router-dom 7, Vitest + Testing Library, i18next.

**Spec:** `docs/superpowers/specs/2026-11-21-redesign-c-design.md` (bản gốc `../mockup-ticketnhip/HANDOFF.md`). Mẫu tham chiếu: `../mockup-ticketnhip/c/*.html`, ảnh `../mockup-ticketnhip/anh/c-*.png`.

## Global Constraints
- Chỉ đổi giao diện. Không đổi API, hook, luồng Booking → Question → Payment, giữ chỗ **15 phút**, chọn ghế/khu bằng sơ đồ.
- Không đưa vào app: trần giá bán lại 120%, phí dịch vụ 60.000 ₫, hạng "Combo 2 người", nút "Thêm vào ví"/"Chuyển cho bạn", dải "100% / 2 phút / Hoàn tiền".
- Màu: nền `#f0ece2`, bề mặt `#faf7ef`, chữ `#17201b`, chữ phụ `#3b443d`, chữ mờ `#6a6f66`, đường kẻ `#d8d3c4`, điểm nhấn `#1f4d3a` (hover `#163a2b`), thành công `#1f6b45`, khối tối `#13251c`, footer `#0d1a13`. **Không dùng tím.**
- Font: tiêu đề **Newsreader** 500 (chữ thường, `letter-spacing` -0.015em), nội dung **Inter**; số tiền `tabular-nums`. Bỏ Bricolage Grotesque, Be Vietnam Pro, JetBrains Mono.
- Hình khối: bo góc ≤ 2px, viền 1px, không bóng đổ cứng, không `rotate-*` trên thẻ. Hover: nhích lên 2px, ảnh phóng 1.03.
- Nút: chính nền xanh rêu chữ trắng; phụ nền đen chữ trắng; thứ ba chỉ viền đen; cao 42px (lớn 52px).
- Chữ tiếng Việt là khoá i18n: `t('...')`/`tx(...)`, chuỗi mới thì thêm vào `src/i18n/en.json` rồi chạy `npm run i18n:check`. Organizer/Admin giữ tiếng Việt.
- Ảnh thật lấy từ API; ảnh Wikimedia trong mockup không đưa vào app.
- **Không commit** trong thư mục này (git cũ từ 2026-11-06, còn 259 thay đổi chưa commit). Bản sao lưu để quay lại: `../../TicketNhip_lam_lai_UI_C.zip`. Mỗi task kết thúc bằng bước "kiểm tra", không phải commit. Chỉ một người làm toàn bộ; các thành viên còn lại chỉ commit và push nhánh giúp (không merge vào `main`), nên Task 12 chuẩn bị gói để họ commit.
- Quyết định đã chọn thay người dùng (cần xem lại): trang chủ **bỏ** StarBadges, PosterBoard, MemberPasses, CouponBanner (dữ liệu trang trí `[NGÂN HÀNG 1]`…), **giữ** CommunityEvents và TrendingEvents (dữ liệu API thật) vẽ lại theo C.

## Review Focus
- Tiêu đề tiếng Việt dài, nhiều dấu, ngắt dòng trong thẻ hẹp (serif dễ bị cắt dấu): `line-height` ≥ 1.1, không `truncate` làm mất giờ/giá.
- Chế độ tiếng Anh (EN): chuỗi dài hơn không tràn nút/thẻ.
- Trạng thái đặc biệt: hết vé, đóng bán, đang tải, lỗi API, danh sách rỗng vẫn đọc được trên nền mới.
- Màn hình hẹp 390px và 320px: không cuộn ngang, nút ≥ 44px.
- Sơ đồ ghế/khu: màu theo hạng vé vẫn phân biệt được khi không còn đỏ/vàng/xanh dương; ghế đã chọn, đã bán, còn trống phải khác rõ.
- Tương phản: chữ trên nền xanh rêu và trên khối tối ≥ 4.5:1; vòng focus nhìn thấy trên cả nền sáng và tối.

---

### Task 0: Mốc kiểm tra trước khi sửa

**Files:**
- Create: `docs/superpowers/plans/baseline-2026-11-21.txt`

**Interfaces:** Produces: số test đạt và danh sách khoá i18n thiếu ban đầu, để so sánh ở Task 11.

- [ ] **Step 1:** Trong `frontend`, chạy `npm test -- --run`. Ghi số file/test đạt (và test nào đang lỗi sẵn, nếu có) vào file baseline.
- [ ] **Step 2:** Chạy `npm run i18n:check` và `npm run build`. Ghi kết quả vào baseline. Mong đợi: build thành công.
- [ ] **Step 3:** Xác nhận `../../TicketNhip_lam_lai_UI_C.zip` mở được và chứa `ticketnhip/frontend/src` (đây là bản quay lại).

### Task 1: Token, font và test quét kiểu cũ

**Files:**
- Modify: `src/styles/index.css` (khối `@theme`, `@layer base`, `@utility press`), `index.html` (link font)
- Create: `src/test/designTokens.test.js`

**Interfaces:** Produces: token mới `bg`, `surface`, `ink`, `ink-2`, `muted`, `line`, `accent`, `accent-hover`, `ok`, `dark`, `dark-2` (dùng như `bg-bg`, `text-ink`, `bg-accent`...); font `font-display` (Newsreader) và `font-sans` (Inter); bí danh tạm cho tên cũ; utility `press` mới (nhích lên 2px, không bóng).

- [ ] **Step 1: Viết test lỗi** `designTokens.test.js`: đọc mọi `src/**/*.{jsx,js}` (trừ `*.test.*`), với mỗi thư mục KHÔNG nằm trong `MIGRATED_DIRS` thì bỏ qua; với thư mục đã migrate, khẳng định không còn khớp regex `\b(violet|blush|shadow-hard|rotate-\[?-?\d|-rotate-|rounded-(2xl|3xl|full\b.*card)|border-(2|4)\b|tomato|mustard|cobalt|forest|cream|paper|sand)\b`. `MIGRATED_DIRS` bắt đầu là mảng rỗng. Thêm test thứ hai: `index.css` không còn nhắc `Bricolage|Be Vietnam|JetBrains` sau Task 10 (ở Task 1 đánh dấu `it.todo`).
- [ ] **Step 2:** Chạy `npm test -- --run src/test/designTokens.test.js`. Mong đợi: PASS (vì chưa có thư mục migrate), kèm test kiểm chứng "bộ quét hoạt động": thử trên chuỗi mẫu `'bg-tomato shadow-hard'` phải báo vi phạm.
- [ ] **Step 3:** Trong `index.css` đặt token mới theo mục Global Constraints, thêm bí danh: `--color-cream`→`bg`, `--color-paper`→`surface`, `--color-sand`→`line`, `--color-ink-soft`→`dark`, `--color-tomato`→`accent`, `--color-mustard`→`accent`, `--color-forest`→`ok`, `--color-cobalt`→`accent`, `--color-violet`/`--color-blush`→`line`. Đổi `--shadow-hard*` thành `none`. Đặt `::selection` nền `accent` chữ trắng, vòng focus `accent`. Viết lại `press`: hover `translateY(-2px)`, active `translateY(0)`.
- [ ] **Step 4:** Trong `index.html` thay link font sang Newsreader (500,600) và Inter (400,500,600), có `display=swap` và subset `vietnamese`.
- [ ] **Step 5: Kiểm tra:** `npm run build` thành công và `npm test -- --run` đạt đúng như baseline. Mở `npm run dev`, thấy cả app đổi sang nền ngà/xanh rêu (còn xấu ở vài chỗ là bình thường).

### Task 2: Thành phần dùng chung (`components/common`, 12 file)

**Files:** Modify: `src/components/common/*` (Button, Section, Tabs, Container, ImagePlaceholder, ScrollRow, Toast, TextField, LoginGate…). Modify: `src/test/designTokens.test.js` (thêm `components/common` vào `MIGRATED_DIRS`).

**Interfaces:** Consumes: token Task 1. Produces: `Button` với biến thể `primary` (xanh rêu), `dark`, `outline`, kích cỡ mặc định 42px và `lg` 52px, giữ nguyên props hiện có (không đổi chữ ký).

- [ ] **Step 1:** Thêm `components/common` vào `MIGRATED_DIRS`; chạy test, mong đợi FAIL liệt kê từng file vi phạm.
- [ ] **Step 2:** Sửa từng file: bỏ bóng/viền dày/bo lớn, áp nút và ô nhập theo Global Constraints (ô nhập nền `surface`, viền 1px `line`, focus viền `accent`). `Section` dùng tiêu đề serif `text-4xl`, link "Xem tất cả" gạch chân.
- [ ] **Step 3:** Chạy test quét: PASS cho thư mục này. Chạy `npm test -- --run` toàn bộ: không test nào lỗi mới (test dựa vào class cũ thì sửa kỳ vọng theo class mới, không đổi nghĩa).
- [ ] **Step 4: Kiểm tra mắt:** mở trang bất kỳ, nút chính/phụ/viền đúng mô tả.

### Task 3: Khung trang (`components/layout`, 9 file)

**Files:** Modify: `src/components/layout/*` (Header, Footer, menu điện thoại, thanh danh mục). Modify: `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; chạy test, mong đợi FAIL.
- [ ] **Step 2:** Header: logo chữ serif + chấm xanh, ô tìm kiếm nền `bg` viền `line`, nút Đăng nhập nền accent; thanh danh mục dòng chữ nhỏ gạch chân mục đang chọn (theo `c/home.html`). Footer: nền `#0d1a13`, 4 cột như mockup. Giữ nguyên chuyển ngôn ngữ VI/EN, menu mobile, các link trong `constants/navigation.js`.
- [ ] **Step 3:** Test quét PASS; `npm test -- --run` đạt.
- [ ] **Step 4: Kiểm tra mắt** ở 1440 và 390 (menu mobile mở/đóng được).

### Task 4: Thẻ (`components/cards`, 9 file)

**Files:** Modify: `src/components/cards/*`; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Thẻ sự kiện: ảnh dọc 3:4, dòng ngày màu accent, tên serif, địa điểm xám, giá đậm; hover nhích 2px, ảnh `scale-[1.03]`. `TicketCard`: hàng chữ, viền trên 1px, nút Chọn nền đen. Bỏ mọi `rotate-*`. Nhãn trạng thái (hết vé, sắp mở bán) là chữ in hoa nhỏ viền 1px.
- [ ] **Step 3:** Test quét PASS; test thành phần thẻ vẫn đạt.

### Task 5: Trang chủ (`pages/Home` + `components/sections`, 15 file)

**Files:** Modify: `src/pages/Home/HomePage.jsx`, `src/components/sections/*`; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Thứ tự trang theo `c/home.html`: HeroBanner (ảnh toàn rộng, tiêu đề lớn trái-dưới, danh sách 3 sự kiện sắp tới bên phải, dùng dữ liệu API), FeaturedEvents (1 lớn + thẻ), WeekendSchedule (bảng dòng: ngày | tên | địa điểm | giá | Mua vé), CategoryRow Nhạc sống, resale band nền `dark`, CityExplorer (chữ, không postcard), BlogSection (3 cột). Giữ CommunityEvents và TrendingEvents vẽ lại bằng thẻ mới. **Gỡ khỏi `HomePage.jsx`** StarBadges, PosterBoard, MemberPasses, CouponBanner và xoá các file component và dữ liệu trang trí không còn dùng (`stars`, `memberPasses`, `couponPartners` trong `constants/home.js`) cùng khoá i18n tương ứng trong `en.json`.
- [ ] **Step 3:** `npm test -- --run`: test trang chủ cập nhật theo bố cục mới (bỏ test của phần đã gỡ, giữ test dữ liệu/filter); test quét PASS; `npm run i18n:check` không báo thiếu khoá mới.
- [ ] **Step 4: Kiểm tra mắt:** `npm run dev` (backend đã chạy), chụp 1440 và 390, so với `anh/c-home-1440.png`, `c-home-390.png`.

### Task 6: Trang sự kiện (`pages/Event`, `components/event`)

**Files:** Modify: `src/pages/Event/EventPage.jsx`, `src/components/event/*`; test `EventPage.test.jsx` nếu kỳ vọng class đổi; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Theo `c/event.html`: breadcrumb nhỏ, ảnh bìa 16:9, tiêu đề serif lớn, hàng 3 ô thông tin (Ngày | Địa điểm | Thời lượng), tab con, giới thiệu, danh sách hạng vé dạng hàng (giá bên phải, nút Chọn), cột phải dính: giá từ + chọn suất + nút Mua vé + liên kết "N vé đang bán lại". Giữ mã giảm `NHIP50`, đếm ngược mở bán, khoá nút khi hết vé/đóng bán (không đổi logic).
- [ ] **Step 3:** `EventPage.test.jsx` và test quét PASS.

### Task 7: Đặt vé và thanh toán (`pages/Booking`, `components/booking`, 15 file)

**Files:** Modify: `src/pages/Booking/*.jsx`, `src/components/booking/*`; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Thanh các bước 1–4 phía trên, đồng hồ giữ chỗ khối nền nhạt viền trái accent, danh sách hạng vé/sơ đồ bên trái, khung tóm tắt đơn bên phải (viền 1px, tổng cộng chữ lớn, nút Tiếp tục accent). `TicketPickers` (`SeatMapArea`, `ZoneMapArea`, `PriceLegend`): bảng màu hạng vé mới gồm 4–5 màu **không tím, đủ phân biệt** (xanh rêu, nâu đất, xanh lam xám, vàng đất, xám đá); ghế đã chọn = nền accent + viền đen; đã bán = xám nhạt gạch chéo; chú giải khớp.
- [ ] **Step 3:** Giữ `startHold` (15 phút), kiểm tra `BookingPage.test.jsx`, `PaymentPage.test.jsx`, `QuestionPage.test.jsx`, `BookingLimits.test.jsx` đều PASS.
- [ ] **Step 4: Kiểm tra mắt:** chọn ghế, chọn khu, đếm ngược, trang thanh toán ở 1440 và 390.

### Task 8: Vé của tôi và bán lại (`pages/MyTickets`, `pages/Resale`, `components/resale`)

**Files:** Modify: `src/pages/MyTickets/*`, `src/pages/Resale/*`, `src/components/resale/*`; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Theo `c/tickets.html`: tab chữ, thẻ vé ngang (ảnh trái, thông tin giữa, QR phải, viền đứt nét giữa phần chữ và QR), vé đã dùng mờ. Trạng thái "Hợp lệ" nhãn viền xanh `ok`. Chỉ giữ các nút app đang có (không thêm "Thêm vào ví"/"Chuyển cho bạn").
- [ ] **Step 3:** `MyTicketsPage.test.jsx`, `EventResalePage.test.jsx`, `SellerResalePage.test.jsx` PASS.

### Task 9: Đăng nhập, chính sách, 404 (`components/auth`, `legal`, `pages/Policy`, `pages/NotFound`)

**Files:** Modify: các thư mục trên; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Hộp thoại đăng nhập/đăng ký nền `surface` viền 1px, trang chính sách cột chữ ≤ 720px, 404 chữ serif lớn kèm nút về trang chủ.
- [ ] **Step 3:** Test liên quan PASS.

### Task 10: Organizer và Admin (`pages/Organizer`, `pages/Admin`)

**Files:** Modify: `src/pages/Organizer/**`, `src/pages/Admin/**`; `MIGRATED_DIRS`.

- [ ] **Step 1:** Thêm vào `MIGRATED_DIRS`; test FAIL.
- [ ] **Step 2:** Chỉ đổi theo token và quy tắc hình khối (bảng, thẻ số liệu, biểu đồ dùng màu accent/xám/ok, wizard tạo sự kiện, trình dựng sơ đồ). Giữ tiếng Việt, không đổi bố cục chức năng. Biểu đồ không dùng tím.
- [ ] **Step 3:** Toàn bộ test Organizer/Admin PASS (`OrganizerDashboard`, `EventWizard`, `MapBuilder`, `OrdersView`, `ReportsView`, `GateView`, `WithdrawalsView`, `MapPricing`, `QuestionsEditor`).

### Task 11: Dọn dẹp và nghiệm thu

**Files:** Modify: `src/styles/index.css`, `src/test/designTokens.test.js`.

- [ ] **Step 1:** Xoá toàn bộ bí danh tên cũ (`cream`, `paper`, `sand`, `tomato`, `mustard`, `forest`, `cobalt`, `violet`, `blush`, `ink-soft`) và `--shadow-hard*` khỏi `@theme`. Đổi test quét thành quét **mọi** thư mục (bỏ `MIGRATED_DIRS`) và bật test font cũ.
- [ ] **Step 2:** Chạy `npm test -- --run`, `npm run build`, `npm run i18n:check`. Mong đợi: số test đạt ≥ baseline (trừ test của phần đã gỡ ở Task 5), build thành công, không thiếu khoá i18n.
- [ ] **Step 3: Nghiệm thu mắt:** chụp 1440 và 390 cho Trang chủ, Sự kiện, Đặt vé (cả sơ đồ ghế), Vé của tôi, Bán lại, một trang Organizer, một trang Admin, 404. Soát theo mục Review Focus (tiêu đề dài, chế độ EN, hết vé/đóng bán, 320px, tương phản).
- [ ] **Step 4:** Báo lại: file nào đổi, phần nào đã gỡ, chỗ nào còn khác mockup và lý do.

### Task 12: Gói để nhóm commit

**Files:** Create: `../../TicketNhip_UI_C_de_commit.zip`, `docs/superpowers/plans/COMMIT-UI-C.md`

- [ ] **Step 1:** So sánh `frontend/src`, `frontend/index.html` và `frontend/package.json` với bản sao lưu `../../TicketNhip_lam_lai_UI_C.zip` (giải nén vào thư mục tạm riêng, so từng file). Lập danh sách file **mới / sửa / xoá** (Task 5 xoá component trang trí).
- [ ] **Step 2:** Tạo `COMMIT-UI-C.md` bằng tiếng Việt: danh sách file theo từng nhóm (token, common, layout, cards, Home, Event, Booking, Tickets/Resale, auth/policy, Organizer/Admin), gợi ý một commit cho mỗi nhóm kèm thông điệp commit, và lệnh để người commit làm theo (tạo nhánh `redesign-c`, `git add` đúng nhóm file, `git commit`, `git push origin redesign-c`). Ghi rõ: **không merge vào `main`**, và file bị xoá phải dùng `git rm`.
- [ ] **Step 3:** Nén các file thay đổi (giữ nguyên cấu trúc thư mục, dùng `tar -a -c -f` để đường dẫn dùng dấu `/`) cùng `COMMIT-UI-C.md` vào `TicketNhip_UI_C_de_commit.zip`. Loại `.env`, `node_modules`, `dist`, `.data`, `.git`. Kiểm tra danh sách file trong zip không có mục bị cấm.
- [ ] **Step 4:** Báo lại đường dẫn zip, kích thước và số file mới/sửa/xoá.