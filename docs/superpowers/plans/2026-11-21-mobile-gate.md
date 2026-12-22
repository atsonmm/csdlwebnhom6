# Tối ưu điện thoại & chế độ soát vé tại cổng — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Làm cả app dùng tốt một tay trên điện thoại 320–430px và dựng chế độ soát vé tại cổng quét liên tục, kết quả nhìn một giây là biết.

**Architecture:** (1) Nền tảng điện thoại dùng chung (viewport, safe-area, vùng chạm, manifest). (2) Công cụ kiểm tra tự động + tuyến xem thử chỉ có ở dev để chụp/kiểm các trang cần đăng nhập. (3) Chế độ soát vé: tách `GateView` thành hook (`useGateScan`) + các thành phần giao diện (camera, tấm kết quả, nhập tay, phản hồi rung/âm) và dùng cho cả tuyến toàn màn hình lẫn tab dashboard. (4) Khách: QR toàn màn hình trong Vé của tôi. (5) Quét điện thoại từng nhóm trang, sửa theo báo cáo kiểm tra.

**Tech Stack:** React 19, Vite 8, Tailwind v4, react-router-dom 7, `qr-scanner` (đã có), Vitest + Testing Library (+ fake timers), Web APIs: Wake Lock, Vibration, WebAudio.

**Spec:** `docs/superpowers/specs/2026-11-21-mobile-gate-design.md` (phong cách: `2026-11-21-redesign-c-design.md`).

## Global Constraints
- Chỉ sửa `ticketnhip/frontend`. **Không đổi backend**; dùng `POST /api/organizer/checkin` như hiện tại (`{ code }` → `{ result: 'checked-in' | 'already', ticket, showToday, progress }`, lỗi → `ApiError` có `message`).
- Mẫu C: màu theo token (`accent`, `danger`, `ok`, `dark`…), tiêu đề serif, nhãn Inter; thêm token **không** vượt `danger #a8321f`; cảnh báo "đã soát" dùng amber `#a87400` đã có.
- Điện thoại: vùng chạm ≥ **44px**; ô nhập chữ ≥ **16px** (tránh iOS phóng to); chữ thân bài ≥ **14px**, nhãn ≥ 11px; không cuộn ngang ở **320/360/390**; thanh dính ở đáy chừa `env(safe-area-inset-bottom)`.
- Soát vé: mã trùng trong **3000 ms** bị bỏ qua; mã đang chờ máy chủ bị bỏ qua (giữ); xanh tự tắt sau **2500 ms**; vàng/đỏ nằm tới khi chạm; rung: hợp lệ 1×80 ms, đã soát 2×120 ms, lỗi 3×200 ms (cách nhau 80 ms); âm: hợp lệ 1 tiếng cao ngắn, đã soát 2 tiếng, lỗi 1 tiếng thấp dài; lựa chọn âm/rung lưu `localStorage` khoá `gate.feedback`.
- Chữ Việt là khoá i18n cho khu khách (`t()`); khu Organizer giữ tiếng Việt (không dịch).
- Không commit trong thư mục này (git cũ). Mỗi task kết thúc bằng bước kiểm tra; sao lưu: `TicketNhip_lam_lai_UI_C.zip`.

## Review Focus
- Camera bị từ chối / không có camera / máy chỉ có camera trước: phải hiện hướng dẫn rõ và còn đường nhập tay.
- Quét liên tiếp **cùng một vé** (khách đưa lại) hoặc hai vé khác nhau trong 1 giây: mỗi mã chỉ gửi một lần trong cửa sổ trùng; vé thứ hai không bị nuốt.
- Mất mạng giữa chừng / máy chủ chậm: có biểu ngữ "Mất kết nối", lần quét thất bại hiện đỏ kèm lý do (không im lặng), quay lại quét được ngay.
- Màn hình tự tắt giữa ca (Wake Lock bị từ chối hoặc không hỗ trợ): không lỗi, chỉ không giữ sáng.
- Cỡ chữ hệ thống lớn (200%), xoay ngang, tai thỏ / thanh cử chỉ: nút không bị che, kết quả vẫn đọc được.

---

### Task 0: Công cụ kiểm tra điện thoại + tuyến xem thử (chỉ dev)

**Files:**
- Create: `scripts/mobile-audit.mjs`, `src/dev/previews.jsx`, `src/dev/fixtures.js`
- Modify: `src/routes/AppRoutes.jsx` (thêm tuyến `/__dev/:name` **chỉ khi** `import.meta.env.DEV`), `package.json` (script `audit:mobile`)
- Test: `src/dev/previews.test.jsx`

**Interfaces:** Produces: `PREVIEWS: Record<string, () => JSX.Element>` gồm `checkout`, `question`, `tickets`, `gate`, `booking-seats`, `organizer-orders`; `scripts/mobile-audit.mjs --base http://localhost:5173 --widths 390,360,320 --out ../docs/superpowers/plans/mobile-audit.md` in báo cáo: mỗi tuyến × độ rộng: `overflowX` (scrollWidth > innerWidth), danh sách phần tử tương tác < 44×44 px (bỏ qua liên kết trong đoạn văn), ô nhập có `font-size` < 16px, phần tử `position: fixed|sticky` che cuối nội dung.

- [ ] **Step 1: Viết test lỗi** `previews.test.jsx`: (a) `import { PREVIEWS }` có đủ 6 khoá và mỗi khoá render không ném lỗi (bọc `MemoryRouter` + providers qua `renderPage`); (b) trong `AppRoutes` build production không có tuyến `/__dev` — kiểm bằng cách đọc nguồn: `expect(readFileSync('src/routes/AppRoutes.jsx','utf8')).toMatch(/import\.meta\.env\.DEV/)`.
- [ ] **Step 2:** Chạy `npm test -- --run src/dev`. Expected: FAIL (module chưa có).
- [ ] **Step 3:** Dựng `fixtures.js` (đơn 3 vé, hold 14:32, lịch sử soát) và `previews.jsx` (mỗi preview bọc trong cùng provider như `renderPage`; API giả bằng `fakeApi`-style cục bộ, **không** gọi mạng). `AppRoutes`: `{import.meta.env.DEV && <Route path="/__dev/:name" element={<DevPreview />} />}` (nạp động để không vào bản build).
- [ ] **Step 4:** Viết `mobile-audit.mjs` điều khiển Chrome qua CDP (Node 22 có `WebSocket` sẵn; dùng cách mở Chrome không đầu như `shoot.mjs` của skill, hồ sơ riêng trong thư mục tạm). Với mỗi tuyến công khai (`/`, `/su-kien/<slug lấy từ /api/home>`, `/chinh-sach/...`, 404) và mỗi `/__dev/*`: đặt khung nhìn `width×800` với `deviceScaleFactor=3`, `mobile=true`, đọc các chỉ số ở trên bằng `Runtime.evaluate`.
- [ ] **Step 5: Kiểm tra:** `npm test -- --run src/dev` PASS; `npm run build` rồi `grep -R "__dev" dist` **không có kết quả**; `npm run audit:mobile` ra file báo cáo nền (`mobile-audit.md`) — ghi số vi phạm ban đầu làm mốc.

### Task 1: Nền tảng điện thoại dùng chung

**Files:** Modify: `index.html`, `src/styles/index.css`, `src/components/common/Button.jsx`, `src/components/common/IconButton.jsx`; Create: `public/manifest.webmanifest`, `public/icon.svg`. Test: `src/test/mobileFoundations.test.js`.

**Interfaces:** Produces: tiện ích CSS `pb-safe`, `pt-safe`, `px-safe` (dùng `env(safe-area-inset-*)`), `tap-44` (`min-height/min-width: 44px`), `no-overscroll` (`overscroll-behavior: contain`); `Button` kích cỡ mới `sm`/`xs` cao ≥ 44px **dưới `md`** (giữ nhỏ ở màn hình rộng): `h-11 md:h-8`, `h-11 md:h-7`.

- [ ] **Step 1: Viết test lỗi** `mobileFoundations.test.js`: `index.html` có `viewport-fit=cover` và `<link rel="manifest">`; `manifest.webmanifest` có `name:"TicketNow"`, `display:"standalone"`, `theme_color:"#1f4d3a"`, `start_url:"/"`, biểu tượng `icon.svg` kiểu `any maskable`; `index.css` định nghĩa 5 tiện ích trên; `Button` ở `size="sm"` chứa lớp `h-11`.
- [ ] **Step 2:** Chạy test. Expected: FAIL.
- [ ] **Step 3:** Sửa các file trên. `index.css`: `@layer base { input, select, textarea { font-size: max(16px, 1em) } }` chỉ dưới `640px` (media query) để không phình giao diện máy tính; `html { -webkit-text-size-adjust: 100% }`.
- [ ] **Step 4: Kiểm tra:** test PASS; toàn bộ `npm test -- --run` PASS; `npm run build` thành công.

### Task 2: Hook và tiện ích soát vé

**Files:** Create: `src/hooks/useWakeLock.js`, `src/hooks/useGateFeedback.js`, `src/hooks/useGateScan.js`, `src/hooks/useOnline.js`. Test: `src/hooks/gate.test.js`.

**Interfaces:**
- `useWakeLock(active: boolean): { supported: boolean, held: boolean }` — gọi `navigator.wakeLock.request('screen')` khi `active`, nhả khi tắt/ẩn tab, xin lại khi tab hiện lại; không hỗ trợ/bị từ chối → `held=false`, không ném lỗi.
- `useGateFeedback(): { enabled: boolean, setEnabled(b), play(kind: 'checked-in'|'already'|'error'): void }` — rung bằng `navigator.vibrate` (nếu có) và âm bằng WebAudio (khởi tạo `AudioContext` khi có cử chỉ người dùng đầu tiên); lưu `localStorage['gate.feedback']`.
- `useOnline(): boolean` — theo `navigator.onLine` + sự kiện `online/offline`.
- `useGateScan({ dedupeMs = 3000 }): { scan(raw: string): Promise<void>, last, history, progress, busy }` — `last = { id, kind: 'checked-in'|'already'|'error', ticket, showToday, message, at }`; gọi `api('/organizer/checkin', { method:'POST', body:{ code } })`; bỏ qua mã đang chờ và mã trùng trong `dedupeMs` (so sánh không phân biệt hoa/thường, cắt khoảng trắng); `history` tối đa 10; `dismiss()` xoá `last`.

- [ ] **Step 1: Viết test lỗi** (`gate.test.js`, `vi.useFakeTimers`): `scan('K7QF-29XM')` hai lần cách 1 s → `api` gọi **1 lần**; sau 3,1 s gọi lần nữa; hai mã khác nhau trong 1 s → **2 lần**; lỗi API → `last.kind==='error'` với `message`; `history` giữ 10 mục mới nhất; `useGateFeedback.play('error')` gọi `navigator.vibrate([200,80,200,80,200])`; `enabled=false` thì không rung, không phát âm; `useWakeLock(true)` gọi `request('screen')` một lần và nhả khi unmount; thiếu `navigator.wakeLock` → không ném lỗi; `useOnline` đổi theo sự kiện `offline`.
- [ ] **Step 2:** Chạy `npm test -- --run src/hooks/gate.test.js`. Expected: FAIL.
- [ ] **Step 3:** Viết 4 hook theo Interfaces. Mẫu rung: hợp lệ `[80]`, đã soát `[120,80,120]`, lỗi `[200,80,200,80,200]`. Âm bằng `OscillatorNode` (hợp lệ 880 Hz 120 ms; đã soát 2×660 Hz 100 ms; lỗi 220 Hz 400 ms), âm lượng 0,15.
- [ ] **Step 4: Kiểm tra:** test PASS; `GateView.test.jsx` hiện có vẫn PASS (chưa đổi `GateView`).

### Task 3: Camera soát vé (liên tục, đèn pin, đổi camera)

**Files:** Modify: `src/pages/Organizer/components/QrScanner.jsx`; Create: `src/pages/Organizer/components/GateCamera.jsx`. Test: `GateCamera.test.jsx`.

**Interfaces:** `QrScanner` nhận thêm `facing='environment'`, `onReady({ hasFlash, cameras })`, `controlRef` lộ `{ toggleFlash(), switchCamera(), flashOn }`, `maxScansPerSecond=8`. `GateCamera({ onCode, paused, onState })` = khung vuông có viền ngắm, nút đèn pin (ẩn nếu `!hasFlash`), nút đổi camera (ẩn nếu 1 camera), thông báo lỗi có hướng dẫn: *từ chối quyền* → "Vào cài đặt trình duyệt để cho phép camera, hoặc nhập mã tay", *không có camera* → "Thiết bị không có camera".

- [ ] **Step 1: Viết test lỗi** (mock `qr-scanner`): mặc định `preferredCamera:'environment'`; có `hasFlash()` → hiện nút "Đèn pin" và bấm gọi `toggleFlash`; `listCameras` trả 2 → hiện "Đổi camera" và bấm gọi `setCamera(id kế tiếp)`; `hasCamera()` false → hiện thông báo "không có camera"; `start()` ném `NotAllowedError` → hiện hướng dẫn cấp quyền; `paused=true` gọi `pause()`.
- [ ] **Step 2:** Chạy. Expected: FAIL.
- [ ] **Step 3:** Cài đặt theo Interfaces; nút ≥ 44px; `playsInline muted`; huỷ scanner khi unmount.
- [ ] **Step 4: Kiểm tra:** test PASS; `GateView.test.jsx` (mock `./QrScanner`) vẫn PASS.

### Task 4: Màn hình soát vé điện thoại (toàn màn hình)

**Files:** Create: `src/pages/Organizer/gate/GateScreen.jsx`, `ResultSheet.jsx`, `ManualSheet.jsx`, `GateHeader.jsx`; Modify: `src/pages/Organizer/components/GateView.jsx` (dùng chung hook; hiển thị `GateScreen` dưới `lg`, giữ bố cục hai cột cũ từ `lg`), `src/routes/AppRoutes.jsx` (tuyến `/ban-to-chuc/soat-ve`), `src/pages/Organizer/OrganizerDashboard.jsx` (thêm nút "Mở chế độ toàn màn hình"). Test: `GateScreen.test.jsx`.

**Interfaces:** Consumes: `useGateScan`, `useGateFeedback`, `useWakeLock`, `useOnline`, `GateCamera`. Produces: `GateScreen()` — bố cục từ trên xuống: **thanh đầu** (tên sự kiện của vé vừa soát nếu có, tiến độ `checkedIn/total` dạng thanh + số, nút âm/rung, nút đóng); **camera** chiếm ≥ 50% chiều cao; **vùng đáy dính** (chừa safe-area) với nút lớn "Nhập mã" (mở `ManualSheet`) và "Lịch sử (n)"; **`ResultSheet`** phủ toàn chiều ngang phía trên camera. `ResultSheet({ scan, onDismiss })`: xanh `bg-ok text-white`, vàng `bg-[#a87400] text-white`, đỏ `bg-danger text-white`; tiêu đề serif ≥ 40px ("HỢP LỆ", "ĐÃ SOÁT LÚC hh:mm", "KHÔNG HỢP LỆ"); dòng 2: hạng vé + ghế cỡ ≥ 24px; dòng 3: tên người mua, mã đơn; "Vé không phải suất hôm nay" là dải amber nổi bật; `role="alert"` cho vàng/đỏ, `role="status"` cho xanh; xanh tự gọi `onDismiss` sau 2500 ms, vàng/đỏ chạm bất kỳ đâu hoặc nút "Quét tiếp" mới tắt.

- [ ] **Step 1: Viết test lỗi** `GateScreen.test.jsx` (mock `GateCamera` lộ `onCode`; `vi.useFakeTimers`): (a) mở trang **không** có `input` nào đang focus và camera được dựng ngay; (b) quét mã hợp lệ → thấy "HỢP LỆ", hạng vé + ghế, rung `[80]` được gọi, sau 2500 ms tấm kết quả biến mất; (c) "đã soát" → tiêu đề có giờ, **không** tự biến mất sau 5 s, chạm vào mới tắt; (d) lỗi API → "KHÔNG HỢP LỆ" kèm `message`, rung 3 nhịp; (e) quét cùng mã 2 lần trong 1 s → `api` gọi 1 lần; (f) "Nhập mã" mở bảng trượt có ô `inputMode="text"` `autoCapitalize="characters"` `enterKeyHint="go"`, gõ mã + Enter → gọi API và đóng bảng; (g) `navigator.onLine=false` → biểu ngữ "Mất kết nối — chưa soát được" và nút Nhập mã bị vô hiệu; (h) bật/tắt âm-rung lưu vào `localStorage['gate.feedback']`; (i) tiến độ `41/120` hiện ở thanh đầu; (j) `showToday:false` → dải "Vé không phải suất hôm nay".
- [ ] **Step 2:** Chạy `npm test -- --run src/pages/Organizer/gate`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt các thành phần và tuyến `/ban-to-chuc/soat-ve` (bọc bởi cùng cổng đăng nhập/quyền Organizer như `/ban-to-chuc`: tái dùng `Access` hiện có). Toàn màn hình: `min-h-dvh`, `touch-action: manipulation`, `no-overscroll`, `pb-safe`; không dùng `DashboardShell`.
- [ ] **Step 4:** Sửa `GateView` dùng `useGateScan` và `GateScreen` dưới `lg` (hai cột cũ từ `lg` giữ nguyên chữ, cùng hook).
- [ ] **Step 5: Kiểm tra:** `GateScreen.test.jsx` PASS; **toàn bộ 6 test `GateView.test.jsx` vẫn PASS** (nếu một test cũ đặt kỳ vọng vào cấu trúc DOM cũ thì chỉnh kỳ vọng, không đổi ý nghĩa); `npm run audit:mobile` cho `/__dev/gate` ở 320/360/390: không tràn ngang, vùng chạm ≥ 44px.

### Task 5: Khách — "Hiện mã" toàn màn hình

**Files:** Create: `src/components/booking/TicketQrSheet.jsx`; Modify: `src/components/booking/ETicket.jsx` (nút "Hiện mã" ở cuống QR của mỗi vé còn hiệu lực). Test: `TicketQrSheet.test.jsx` + thêm 1 test vào `MyTicketsPage.test.jsx`.

**Interfaces:** `TicketQrSheet({ ticket, order, onClose })`: hộp thoại toàn màn hình nền trắng, `role="dialog" aria-modal`, QR cỡ `min(86vw, 420px)`, bên dưới mã vé (chữ lớn), hạng vé + ghế, tên sự kiện + ngày giờ; nút "Đóng" ≥ 44px; giữ màn hình sáng bằng `useWakeLock(true)`; Esc đóng; khoá cuộn nền.

- [ ] **Step 1: Viết test lỗi:** bấm "Hiện mã" trên thẻ vé → có `dialog` chứa ảnh QR kích thước lớn hơn cuống (thuộc tính `width` ≥ 280) và mã vé; Esc/nút Đóng đóng lại và trả focus về nút "Hiện mã"; vé đang bán lại/đã bán lại **không** có nút; khi mở gọi `wakeLock.request('screen')`.
- [ ] **Step 2:** Chạy. Expected: FAIL.
- [ ] **Step 3:** Cài đặt; tái dùng `QrCode` (cho phép `size` lớn, giữ viền trắng 16px quanh mã).
- [ ] **Step 4: Kiểm tra:** test PASS; các test MyTickets hiện có PASS; trên 390px nút "Hiện mã" cao ≥ 44px.

### Task 6: Quét điện thoại các trang công khai và luồng mua vé

**Files:** Modify theo báo cáo `mobile-audit.md` — dự kiến: `components/layout/header/*` (menu, ô tìm kiếm), `pages/Event/EventPage.jsx` (thanh mua vé đáy dính chừa safe-area và `pb` cho nội dung), `components/booking/TicketPickers.jsx`, `FullscreenPicker.jsx`, `VenueMap.jsx`/`ZoneMap.jsx`/`SeatMap.jsx` (vùng chạm ghế, thu phóng bằng hai ngón), `components/booking/PaymentStep.jsx` + `pages/Booking/QuestionPage.jsx` (`inputMode`, `autoComplete`, `enterKeyHint`), `CheckoutFrame.jsx` (thanh đếm giờ không che nội dung), `pages/MyTickets/*`, `pages/Resale/*`. Test: thêm test hành vi cho từng sửa (bên dưới).

- [ ] **Step 1:** Chạy `npm run audit:mobile`, lập danh sách vi phạm theo trang trong `mobile-audit.md`, xếp theo mức độ: tràn ngang > vùng chạm < 44px > chữ ô nhập < 16px > chữ < 12px > che nội dung.
- [ ] **Step 2: Viết test lỗi cho từng nhóm sửa** (mỗi nhóm một test): ô điện thoại có `inputMode="tel"` + `autoComplete="tel"`; email có `inputMode="email"` + `autoComplete="email"`; tên có `autoComplete="name"`; nút tăng/giảm số vé có vùng ≥ 44px (kiểm lớp `size-11`/`h-11 w-11`); thanh mua vé ở đáy trang sự kiện có `pb-safe` và nội dung chính có `pb-24` dưới `lg`; hộp thoại ghế/khu đóng được bằng nút ≥ 44px.
- [ ] **Step 3:** Sửa lần lượt. Ghế trên sơ đồ: vùng chạm hiệu dụng ≥ 44px (thêm phần tử trong suốt lớn hơn quanh ghế nhỏ hoặc chuyển sang chế độ chọn theo khu khi `scale` nhỏ); hỗ trợ kéo/thu phóng bằng chạm (pointer events) nếu chưa có.
- [ ] **Step 4: Kiểm tra:** `npm run audit:mobile` cho mọi tuyến công khai và `/__dev/checkout`, `/__dev/question`, `/__dev/tickets`, `/__dev/booking-seats`: **0** tràn ngang, **0** vùng chạm < 44px (trừ liên kết trong đoạn văn), **0** ô nhập < 16px; toàn bộ test PASS.

### Task 7: Organizer & Admin trên điện thoại (phần liên quan soát vé)

**Files:** Modify: `pages/Organizer/components/OrdersView.jsx` (bảng → thẻ dưới `md`, ô tìm mã vé nổi bật), `pages/Admin/components/TicketLookup.jsx`, `components/layout/DashboardShell.jsx` (thanh trên có nút nhanh "Soát vé" → `/ban-to-chuc/soat-ve`), `pages/Organizer/create/EventWizard.jsx` và `MapBuilder.jsx` (thông báo "Nên dùng máy tính để dựng sơ đồ" dưới `md`, không chặn). Test: thêm test cho `OrdersView`, `DashboardShell`.

- [ ] **Step 1: Viết test lỗi:** `OrdersView` ở khung `390px` (đặt `window.innerWidth`/`matchMedia` giả) hiển thị danh sách thẻ thay vì `<table>` hoặc bọc bảng trong vùng cuộn có nhãn; `DashboardShell` có liên kết "Soát vé" trên thanh điện thoại; `MapBuilder` dưới `md` hiện dải gợi ý dùng máy tính.
- [ ] **Step 2:** Chạy. Expected: FAIL.
- [ ] **Step 3:** Cài đặt. Giữ nguyên dữ liệu và hành vi; chỉ đổi cách bày.
- [ ] **Step 4: Kiểm tra:** test PASS; `audit:mobile` cho `/__dev/organizer-orders` đạt tiêu chí.

### Task 8: Nghiệm thu

**Files:** Create: `docs/superpowers/plans/mobile-gate-acceptance.md` (danh sách kiểm thủ công + kết quả). Modify: `README.md` (mục "Soát vé bằng điện thoại": cần HTTPS, cách mở `/ban-to-chuc/soat-ve`).

- [ ] **Step 1:** Chạy `npm test -- --run`, `npm run build`, `npm run i18n:check`, `npm run audit:mobile`. Expected: tất cả đạt, báo cáo kiểm tra 0 vi phạm theo tiêu chí ở thiết kế mục 5.
- [ ] **Step 2: Thử qua HTTPS** (camera chỉ chạy với HTTPS/localhost): chạy dev bằng chứng chỉ tự ký (`vite --host --https` hoặc `mkcert`) và mở từ điện thoại trong cùng mạng; ghi cách làm vào README.
- [ ] **Step 3: Kiểm thủ công trên máy thật** (điền vào `mobile-gate-acceptance.md`): iPhone Safari và Android Chrome — cấp quyền camera; quét vé hợp lệ (xanh, rung/âm, tự tắt ~2,5 s); quét lại cùng vé (vàng, giờ soát); mã sai (đỏ); vé khác ngày (dải amber); đèn pin; đổi camera; khoá/tắt màn hình (Wake Lock); bật chế độ máy bay giữa ca (biểu ngữ mất kết nối, quét lại được khi có mạng); xoay ngang; cỡ chữ hệ thống lớn; khách mở "Hiện mã" ở độ sáng thấp.
- [ ] **Step 4:** Báo lại: số vi phạm trước/sau, những gì chưa làm (mục 4 của thiết kế), và quyết định cho các câu hỏi mở.