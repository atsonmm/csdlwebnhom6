# HANDOFF — Làm lại giao diện TicketNhịp theo mẫu C

Tài liệu bàn giao cho người (hoặc Claude) làm tiếp trên máy khác. Máy này không thấy cuộc trò chuyện cũ, nên mọi quyết định đã chốt đều ghi ở đây.

## 1. Mục tiêu và lý do
- Làm lại **toàn bộ giao diện frontend** (`ticketnhip/frontend`) theo **mẫu C ("Báo")**.
- Lý do: giao diện cũ (cam/vàng/xanh dương rực, bo tròn, thẻ nghiêng, huy hiệu ngôi sao, thẻ thành viên nhiều màu) bị nhóm và thầy nhận xét là "như AI làm" và "trẻ con, như bán vé phim hoạt hình".
- Hướng mới: nghiêm túc, gọn, kiểu tạp chí. Ảnh sự kiện thật, đường kẻ mảnh, ít trang trí.
- Phạm vi đã chốt: **toàn bộ frontend** (mọi trang trong `src/pages`, kể cả Organizer và Admin).

## 2. Chỉ đổi giao diện, KHÔNG đổi chức năng
- Không thêm tính năng mà app chưa có. Những thứ **chỉ có trong mockup, không có trong app**, đừng đưa vào: trần giá bán lại 120%, phí dịch vụ 60.000 ₫, hạng "Combo 2 người", nút "Thêm vào ví" / "Chuyển cho bạn", dải "100% / 2 phút / Hoàn tiền".
- Giữ nguyên hành vi thật: giữ chỗ **15 phút** (mockup ghi 10 phút là sai), chọn ghế/khu bằng **sơ đồ** (mockup Đặt vé dùng nút tăng giảm chỉ để minh hoạ), luồng Booking → Question → Payment, API, hook, i18n.
- Dữ liệu và tên trong mockup (Gió Bấc Live, Lam Ngọc, giá, địa điểm...) chỉ là minh hoạ. App thật lấy dữ liệu từ API.

## 3. Mẫu tham chiếu (làm theo, không tự đổi thiết kế)
Thư mục `mockup-ticketnhip/`:
- Mẫu C: `c/home.html`, `c/event.html`, `c/booking.html`, `c/tickets.html` (dùng chung `styles.css` + `theme-c.css` ở thư mục cha). Mở bằng trình duyệt, cần mạng để tải font.
- Ảnh chụp: `anh/c-home-1440.png`, `c-home-390.png` (điện thoại), `c-event-1440.png`, `c-booking-1440.png`, `c-tickets-1440.png`.
- Mẫu C có bố cục giống mẫu A (`home.html`, `event.html`...); C khác A ở màu, font và vài chi tiết. Các mẫu B, D, E đã bị loại.
- Chỉ Trang chủ có bản điện thoại (390px). Các trang khác tự làm responsive theo cùng tinh thần.

## 4. Hệ thiết kế mẫu C (đưa vào khối `@theme` trong `frontend/src/styles/index.css`)
Màu:
- nền `#f0ece2`, bề mặt (thẻ, ô nhập) `#faf7ef`
- chữ `#17201b`, chữ phụ `#3b443d`, chữ mờ `#6a6f66`
- đường kẻ `#d8d3c4`
- điểm nhấn (nút chính, link, tag) xanh rêu `#1f4d3a`, hover `#163a2b`
- thành công `#1f6b45`
- nền khối tối và footer `#13251c` / `#0d1a13`
- **Không dùng tím.**

Font (đều hỗ trợ tiếng Việt, tải từ Google Fonts):
- Tiêu đề: **Newsreader** (serif), weight 500, chữ thường, `letter-spacing` -0.015em, `line-height` ~1.05
- Nội dung: **Inter** 400/500/600
- Số tiền dùng `font-variant-numeric: tabular-nums`

Hình khối:
- Bo góc gần như bằng 0 (2px), viền mảnh 1px, **không bóng đổ cứng, không thẻ nghiêng**
- Nút: hành động chính (Mua vé, Tiếp tục, Thanh toán) và nút Đăng nhập trên header nền xanh rêu chữ trắng; nút phụ nền đen chữ trắng; nút thứ ba chỉ viền đen; cao 42px (lớn 52px)
- Thẻ sự kiện: ảnh dọc 3:4, ngày màu xanh rêu, tên serif, địa điểm xám, giá đậm
- Hover: thẻ nhích lên 2px, ảnh phóng 1.03; chỉ chuyển động nhẹ
- Khối "Bán lại vé" nền xanh đậm; footer nền xanh đen
- Logo: chữ TicketNhịp serif, chấm tròn xanh phía trước

## 5. Những phần trang chủ đã bỏ hoặc đơn giản hoá
Mockup trang chủ chỉ giữ: Hero, dải tin cậy (không đưa vào app), Sự kiện nổi bật, Cuối tuần này (dạng bảng), Nhạc sống, Bán lại vé, Theo thành phố (chữ), Tin và mẹo, Footer.
Bỏ: StarBadges, PosterBoard, MemberPasses, CouponBanner (chỉ còn một khối ưu đãi nhỏ nếu cần), hàng Sân khấu. CityExplorer đổi từ postcard nghiêng thành chữ. Nếu app thật vẫn cần những phần đó thì giữ chức năng, **vẽ lại theo phong cách C** (không huy hiệu tròn nhiều màu, không thẻ nghiêng).

## 6. Quy tắc khi sửa code
- Chữ tiếng Việt là khoá i18n: dùng `t('...')` trong component, `tx(...)` ngoài component (không gọi ở mức module). Thêm chuỗi mới thì thêm bản tiếng Anh vào `src/i18n/en.json` và chạy `npm run i18n:check`.
- Dùng lại component chung (`Button`, `Section`, `Tabs`, `Container`...) khi đổi style, đừng nhân bản.
- Organizer và Admin hiện để nguyên tiếng Việt (không dịch EN). Giữ nguyên chuyện đó.
- Ảnh trong mockup là ảnh thay thế từ Wikimedia Commons (CC BY / CC BY-SA), **không dùng làm ảnh thật của app**. App lấy ảnh từ API.
- Sau mỗi phần: `npm test` (Vitest) và mở trình duyệt xem ở 1440px và 390px.
- Địa chỉ trong mockup chỉ đến cấp đường/quận, không số nhà.

## 7. Cách chạy trên máy mới (làm đúng thứ tự, backend TRƯỚC)
Cần Node 22.13+, Python 3.12+, PostgreSQL 18, Git.
1. Tạo file `.env` từ 3 file mẫu: `ticketnhip/.env.example`, `ticketnhip/backend/.env.example`, `ticketnhip/frontend/.env.example`. **File `.env` thật không nằm trong zip**, tự đặt mật khẩu.
2. Dựng backend theo `backend/README.md` mục 1–3: tạo `.venv` (thư mục `.venv` **không nằm trong zip**), `pip install -r requirements.txt`, tạo CSDL PostgreSQL, `alembic upgrade head`, nạp dữ liệu mẫu (`python -m app.seed --demo`).
3. Chỉ sau đó mới chạy: `cd frontend && npm install && npm run dev` (giao diện :5173 + API :8000). Nếu bỏ bước 2, `npm run dev` sẽ không khởi động được API và các trang không có dữ liệu.
- Lỗi thường gặp trên Windows: nếu psycopg báo "no pq wrapper available" hoặc "Application Control policy has blocked this file", chạy trước:
  `$env:PATH = "C:\Program Files\PostgreSQL\18\bin;$env:PATH"; $env:PSYCOPG_IMPL='python'`
- Nếu Docker Desktop đang chạy stack `ticketnhip`, đặt `$env:API_PROXY_TARGET='http://127.0.0.1:8000'` hoặc `docker compose stop` để Vite không gọi nhầm backend Docker.
- Nếu API báo 500 `UndefinedColumn`: chạy `alembic upgrade head` trong `backend` (sao lưu CSDL trước).
- Thư mục `.data` (CSDL cục bộ, nhật ký, ảnh upload) **không nằm trong zip**; dữ liệu mẫu nạp ở bước 2.

## 8. Làm việc với Git và nhóm
- Repo nhóm: chỉ **commit và push nhánh riêng** (đề xuất `redesign-c`). **Không merge vào `main`/`master`**, không squash-merge PR; người trong nhóm tự merge ở cuối.
- Zip này là **bản chụp thư mục `WeB/ticketnhip`** của người gửi (không có `.git`, không có remote). Đây là cây mã đầy đủ duy nhất đã kiểm tra: repo nhóm `atsonmm/csdlwebnhom6` (bản clone trên máy người gửi, đã kiểm tra ngày 2026-11-21) chỉ có `frontend/.env.example` và `frontend/index.html` trên các nhánh giao diện, **không có mã nguồn frontend** (`frontend/src`).
- Vì vậy **đừng chép đè** thư mục này vào repo nhóm trước khi hỏi nhóm. Hãy `git fetch` repo nhóm, xác nhận nhóm đang giữ frontend ở đâu, rồi mới tạo nhánh `redesign-c` và đưa thay đổi lên.
- Việc làm lại toàn bộ frontend sẽ chạm vào phần của cả 4 người, và các gói `ban-giao/nguoi-1..4` sẽ lỗi thời. Báo nhóm trước khi bắt đầu.

## 9. Cài skill thiết kế (nếu dùng Claude Code)
Chạy: `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend" -g -y` (cần Node 22+ và Chrome/Edge).
Skill này có cảnh báo rủi ro Critical (Gen) và Med (Snyk) từ công cụ quét, và chạy với quyền đầy đủ của agent, nên đọc `SKILL.md` trước khi dùng. Skill chỉ là công cụ phụ; thiết kế đã chốt nằm ở mục 3 và 4.
Nhắc Claude bên đó: **bố cục, màu, font lấy từ `mockup-ticketnhip/c/*.html`; hành vi, con số và tính năng lấy từ app hiện tại và mục 2** (mockup còn ghi 09:42, Combo 2 người, Thêm vào ví... đó là chỗ mockup sai, không làm theo). Không tự đổi thiết kế, chỉ đổi giao diện.
Thư mục `mockup-ticketnhip` còn chứa các mẫu A, B, D, E đã bị loại. **Chỉ làm theo mẫu C** (`c/`, `theme-c.css`, `styles.css`).