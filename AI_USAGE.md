# Sử dụng AI trong dự án TicketNow

Theo yêu cầu minh bạch của học phần CSDL Web. Công cụ: **Claude Code** (trợ lý lập trình AI của Anthropic, chạy trong terminal).

## Nguyên tắc nhóm đã áp dụng

- AI là **trợ lý**: đề xuất thiết kế, viết mã nháp, viết test, chạy lệnh kiểm tra. **Nhóm quyết định**:
  - phạm vi và thứ tự tính năng;
  - các quy tắc nghiệp vụ, ví dụ cách tính số dư rút tiền, mức sửa sự kiện sau khi duyệt, quy tắc huỷ / hoàn tiền;
  - việc chấp nhận hay sửa lại từng thay đổi.
- Mỗi tính năng có kế hoạch viết trước (`docs/plans/`, `docs/specs/`).
- Mỗi thay đổi đi kèm test tự động. Viết test trước, cho test thất bại, rồi mới cài đặt.
- Mọi quyết định AI tự đưa ra khi kế hoạch chưa nói rõ đều được ghi lại kèm lý do và lập luận, để nhóm đọc lại.
- **Commit và gộp mã.** Mặc định thành viên nhóm tự chia nhánh, tạo Issue / PR và commit bằng tài khoản GitHub của chính mình. Ngoại lệ: ngày 2027-01-01, theo yêu cầu của một thành viên, AI đã viết mã, commit và push thẳng lên hai nhánh `fix/ra-soat-admin` và `fix/bao-mat-checklist` bằng tài khoản Git của thành viên đó. AI không đụng vào `main`; hai nhánh này chỉ được gộp qua PR sau khi thành viên nhóm đọc lại.
- Mỗi thành viên phải **tự giải thích được** phần SQL mình phụ trách khi vấn đáp, không có AI hỗ trợ. Các file `backend/sql/queries/*.sql` có dòng "Người phụ trách" để nhóm điền.

## AI đã hỗ trợ những gì

| Hạng mục | Vai trò của AI | Nhóm kiểm soát / tự làm |
|---|---|---|
| **Thiết kế CSDL & migration** | Đề xuất lược đồ PostgreSQL và ràng buộc: CHECK, khoá ngoại nhiều cột, UNIQUE. Viết migration Alembic 0001–0008, gồm kiểm tra dữ liệu cũ và đếm dòng trước/sau khi chạy trên CSDL đã có dữ liệu | Chọn mô hình nghiệp vụ, duyệt từng ràng buộc, quyết định khi nào chạy migration trên CSDL dev |
| **Backend FastAPI** | Viết router / controller / service cho danh mục, tài khoản, đặt vé, Ban tổ chức, Admin, rút tiền, soát vé, sơ đồ khu / ghế | Quy tắc nghiệp vụ, nội dung thông báo lỗi tiếng Việt, đọc lại mã |
| **Giao dịch & đồng thời** | Cài đặt khoá dòng `FOR UPDATE` và `UPDATE` có điều kiện. Viết helper `tests/concurrency.py` để kiểm thử bằng **2 kết nối CSDL thật** và các test rollback (`database/docs/giao-dich-dong-thoi.md`) | Xác định các tình huống cạnh tranh cần chứng minh |
| **Truy vấn nâng cao** | Viết nháp 8 truy vấn SQL (CTE, hàm cửa sổ, EXISTS, FILTER, phân trang) và test đối chiếu với cách tính độc lập bằng Python (`database/docs/truy-van.md`) | Mỗi thành viên nhận phụ trách và giải thích truy vấn của mình |
| **Dữ liệu lớn & hiệu năng** | Script sinh 100 000 đơn (`app/seed_large.py`). Chọn 2 chỉ mục, viết công cụ đo `EXPLAIN (ANALYZE, BUFFERS)` trước/sau (`database/docs/du-lieu-lon.md`, `hieu-nang.md`) | Đánh giá kết quả đo và phần nhận xét |
| **Test** | Viết phần lớn bộ pytest (1 193 test, đo 2026-12-19) và Vitest (395 test), kể cả test giải mã QR bằng bộ đọc độc lập | Chạy lại test, bổ sung trường hợp |
| **Sao lưu / khôi phục** | Script `scripts/backup_restore.py` (pg_dump / pg_restore + đối chiếu số dòng). Chạy thử 2 lần và lập biên bản (`database/docs/sao-luu-khoi-phuc.md`) | Duyệt quy trình và chạy lại khi bảo vệ |
| **Triển khai** | Dockerfile, `docker-compose.yml` (3 dịch vụ: frontend, backend, CSDL), hướng dẫn tách 3 máy ảo (`docs/TRIEN_KHAI_DOCKER.md`) | Dựng máy ảo thật, cấu hình mạng / tường lửa |
| **Tài liệu** | ERD sinh tự động từ lược đồ (`database/docs/erd.png`), bảng API, `docs/FRONTEND_FEATURES_GUIDE.md` | Báo cáo cuối kỳ, slide |
| **Chatbot AI (thêm 2026-11-23)** | Thiết kế và viết chatbot: mô hình Claude chỉ được gọi 7 công cụ có kiểm soát quyền, bộ luật dự phòng khi chưa có khoá, khung chat `ChatWidget.jsx`, bộ test dùng client AI giả (`tests/test_chatbot.py`), test chống lộ khoá API (`tests/test_no_secret_leak.py`), tài liệu `database/docs/chatbot.md` | Nhóm chọn đưa chatbot vào đề tài, giữ và tự quản lý khoá API (không đưa vào mã), chạy tay bộ câu hỏi với mô hình thật trước buổi thuyết trình |
| **Rà soát theo thông báo đồ án (2026-11-23)** | Đối chiếu repo với từng mục của thông báo, sinh lại ERD (29 bảng), nâng CSDL lớn lên migration 0025 và đo lại EXPLAIN, thêm test rollback khi đặt vé, test hạ / nâng toàn bộ migration, sinh tin bán lại trong dữ liệu lớn, xuất OpenAPI, soạn hướng dẫn commit vòng 12 | Nhóm quyết định việc nào làm, đọc lại và tự commit; số đo đều do lệnh thật chạy ra |
| **Kiểm thử bảo mật (2026-12-19)** | Tấn công thử ứng dụng theo checklist pentest của thầy (18 nhóm, 35 lỗ hổng tối thiểu), vá các điểm yếu tìm thấy, viết `tests/test_pentest.py` và biên bản `docs/KIEM_THU_BAO_MAT.md` | Nhóm đã chốt: mật khẩu 8 ký tự, gửi email đặt lại mật khẩu, tối đa 10 ảnh mỗi sự kiện. Nhóm cần đọc lại các bản vá |
| **Rà soát trang Quản trị và pentest đợt 2 (2027-01-01)** | Tìm và sửa lỗi trang Quản trị; đối chiếu lại checklist pentest, kiểm tra chỉ đọc trên web thật; viết xác thực 2 lớp, hạn mức dùng chung, cảnh báo qua email, giới hạn dung lượng ảnh (migration 0037), CSP; viết test, cập nhật biên bản và báo cáo; tự commit và push lên nhánh riêng | Nhóm yêu cầu phạm vi. Nhóm cần đọc lại mã, duyệt PR, sao lưu CSDL rồi tự triển khai |
| **Chống DoS và quá tải (2027-01-01)** | Giới hạn request theo IP và bộ nhớ đệm ở nginx, thời hạn câu lệnh SQL, tự thử lại khi máy chủ bận, kịch bản thử tải `scripts/load/`; đo trên bản Docker cục bộ; tự commit và push lên nhánh riêng | Nhóm yêu cầu phạm vi. Nhóm cần đọc lại mã, duyệt PR và kiểm trên máy chủ thật |
| **Dữ liệu demo (2026-12-19)** | Công cụ dời ngày sự kiện cũ (`app/refresh_dates.py`), tìm ảnh có giấy phép mở trên Wikimedia Commons cho 44 sự kiện (`app/seed_images.py`), trang ghi nguồn ảnh `/nguon-anh` | Nhóm yêu cầu ưu tiên ảnh Việt Nam và đổi các ảnh có ca sĩ thật |
| **Giao diện** | Bản khung (wireframe) ban đầu. Vẽ lại bản phác các màn hình trên Figma theo web đang chạy (02/01/2027). Sửa `QrCode.jsx` để sinh mã QR thật, quét được ở cổng soát vé | **Nhóm tự viết giao diện chính thức** theo Figma và theo hợp đồng API trong guide |

## Lỗi / hạn chế của AI đã gặp và cách xử lý

- AI từng vẽ mã QR "minh hoạ" không quét được ở bản khung ban đầu. AI tự phát hiện khi rà soát luồng soát vé; sau đó đã thay bằng thư viện QR thật và thêm test giải mã.
- Dữ liệu sinh tự động lúc đầu quá đồng dạng (mọi email đều giống nhau), làm planner ước lượng sai khi chọn chỉ mục. Đã sửa bộ sinh để dữ liệu giống thật hơn, và chạy `VACUUM ANALYZE` trước khi đo.
- Thông tin AI đưa ra (phiên bản thư viện, số liệu, tên test) đều được kiểm lại bằng cách chạy lệnh thật; không chép số liệu khi chưa chạy.
- Khi sinh dữ liệu bán lại, AI đo chỉ mục `ix_resale_listings_browse` và thấy gần như không nhanh hơn (4,5 → 3,8 ms) vì bảng quá nhỏ; kết quả được ghi nguyên văn trong `database/docs/hieu-nang.md`, không dùng làm bằng chứng tăng tốc.
- Chế độ AI thật của chatbot **chưa được thử với mô hình thật** khi viết (chưa có khoá API; web thật có khoá từ 2027-01-02 mới thử tay một câu, chưa chạy hết bộ câu hỏi); các test chế độ AI dùng client giả để kiểm vòng gọi công cụ và phân quyền. Chất lượng câu chữ cần nhóm kiểm tay.
- Một số test cũ hết hạn theo thời gian vì dữ liệu mẫu dùng ngày cố định; AI đã dời ngày trong `seed/catalog.json` (cách vá tạm, sẽ hết hạn lại). Ngày 2026-12-19 đã thay bằng công cụ dời ngày, và test tự tính ngày theo hôm nay.
- Khi tìm ảnh, AI từng gắn ảnh chân dung ca sĩ thật cho sự kiện hư cấu. Ảnh có giấy phép mở nhưng dễ khiến người xem hiểu nhầm là ca sĩ đó biểu diễn, nên đã đổi sang ảnh khán giả, sân khấu, pháo hoa và đèn lồng.
- Khoá đăng nhập do AI viết lúc đầu chỉ tính theo từng cặp IP và tài khoản, không chặn được kiểu dò một mật khẩu trên nhiều tài khoản. Lỗi này chỉ lộ ra khi tấn công thử; đã thêm hạn mức theo IP.
