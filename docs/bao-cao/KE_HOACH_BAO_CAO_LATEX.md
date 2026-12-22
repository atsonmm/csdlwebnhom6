# Kế hoạch báo cáo LaTeX — TicketNow (MAT3385, GV Vũ Tiến Dũng)

Khuôn tham khảo: `parallel computing/bao_cao/main.tex` (báo cáo MAT3148 Ray Tracing, 43 trang).
Căn cứ nội dung: `docs/Thong_bao_Project_cuoi_ky_2026.md` (mục VI hồ sơ, VII tiêu chí, IX.3 LaTeX +0,5).
Biên dịch: **XeLaTeX** (MiKTeX đã có `xelatex`, `latexmk`; Overleaf chọn compiler XeLaTeX).

## 1. Hiện trạng `docs/bao-cao`
- `main.tex` (extreport 13pt) + 7 chương viết tay `chuong/0*.tex` (ngắn, còn nhiều `\todo`) + 8 chương `auto-*.tex` sinh từ `database/docs/*.md` bằng `build_report.py`/`md2tex.py`.
- 14 chương phẳng, xếp theo tài liệu chứ không theo tiêu chí chấm; các chương auto là biên bản minh chứng, không có phân tích hay kết luận chương.
- Lỗi: dòng `input{chuong/auto-ai-usage}` thiếu `\` nên in ra chữ thường thay vì chèn chương.
- Bìa, phân công, khoa, tháng/năm còn là `\todo`.

## 2. Học gì từ báo cáo MAT3148
| Thành phần MAT3148 | Áp dụng cho TicketNow |
|---|---|
| `report` 12pt, lề 3/2/2,5/2,5 cm, Times New Roman, giãn dòng 1.3 | Thay preamble hiện tại |
| Bìa có khung, logo `logo_crop.png`, tên trường, môn, mã môn, GV, nhóm + MSSV | Bìa MAT3385, chép logo sang `hinh/` |
| Header `fancyhdr`: tên đề tài trái, tên môn phải | "TicketNow — Nền tảng bán vé sự kiện" / "CSDL Web và HTTT" |
| `titlesec` "Chương N" căn giữa, `tocloft` "Chương / Hình / Bảng" | Giữ nguyên |
| `listings` "Đoạn mã", bảng `booktabs` + `arraystretch`, tikz, pgfplots | SQL, sơ đồ kiến trúc 3 VM, đồ thị EXPLAIN trước/sau |
| PHÂN CÔNG NHIỆM VỤ → MỞ ĐẦU (6 mục) → 3 chương → KẾT LUẬN → Phụ lục | Giữ khung, đổi nội dung chương |
| Mỗi chương có "Kết luận chương"; có mục "Đánh giá: đã đạt mục tiêu chưa?" | Bảng đối chiếu từng yêu cầu của thông báo ↔ minh chứng |

## 3. Bố cục đề xuất (chương ứng với tiêu chí điểm G)
0. **Bìa**: ĐHQGHN, ĐHKHTN · BÁO CÁO PROJECT CUỐI KỲ · TICKETNOW – NỀN TẢNG BÁN VÉ SỰ KIỆN · CƠ SỞ DỮ LIỆU WEB VÀ HỆ THỐNG THÔNG TIN · MAT3385 · GV Vũ Tiến Dũng · nhóm (họ tên, MSSV) · Hà Nội 2026.
1. **Phân công nhiệm vụ**: bảng đúng mục II.3 (họ tên/GitHub, vai trò, hạng mục, người kiểm tra, sản phẩm bàn giao, link Issue/PR). Có cả phần CSDL/SQL của từng người.
2. **Mục lục, danh mục hình, danh mục bảng**.
3. **MỞ ĐẦU**: tính cấp thiết · bài toán · mục tiêu và phạm vi (3 luồng, 3 nhóm quyền, 2 báo cáo) · công nghệ và phương pháp · nguồn tham khảo và phần nhóm tự làm · bố cục.
4. **Ch.1 Phân tích yêu cầu và kiến trúc** (API & giao diện 0,8): người dùng và phân quyền, 3 luồng nghiệp vụ (sơ đồ tikz), quy tắc nghiệp vụ, kiến trúc FE–BE–DB, quy ước API (`docs/openapi.json`), bản phác giao diện (mockup) và ảnh màn hình thật, xử lý trạng thái tải/rỗng/lỗi. Kết luận chương.
5. **Ch.2 Thiết kế CSDL** (1,5): ERD (`hinh/erd.pdf`, trang ngang), mô tả bảng, bảng "quy tắc ↔ nơi bảo vệ (CSDL/Backend) ↔ ca hợp lệ/không hợp lệ", 2 view, lịch sử migration. Kết luận chương.
6. **Ch.3 Dữ liệu, truy vấn và báo cáo** (1,5): 2 bộ dữ liệu, script sinh, bảng số dòng; ≥8–9 truy vấn với bảng "truy vấn ↔ kỹ thuật (JOIN/tổng hợp/EXISTS/CTE/window/phân trang) ↔ API dùng ↔ người phụ trách"; 2 báo cáo trên giao diện kèm ảnh. Kết luận chương.
7. **Ch.4 Transaction, đồng thời và hiệu năng** (0,8 + 0,7): đặt vé ghi nhiều bảng, test rollback giữa chừng, tranh chấp hai kết nối và cách khoá; 2 chỉ mục, EXPLAIN (ANALYZE, BUFFERS) trước/sau, đồ thị pgfplots, nhận xét trung thực. Kết luận chương.
8. **Ch.5 Kiểm thử, triển khai và vận hành** (0,7 + điểm cộng): kiểm thử tự động (số test), migration trên CSDL có dữ liệu, sao lưu/khôi phục, 3 VM + Docker (sơ đồ tikz), CI/CD, tên miền/HTTPS, chatbot (nguồn dữ liệu, phân quyền, bộ câu hỏi thử). Mục **"Đánh giá: đã đạt yêu cầu chưa?"**. Kết luận chương.
9. **KẾT LUẬN**: kết quả, hạn chế, hướng phát triển.
10. **Tài liệu tham khảo** (tài liệu thực hành Buổi 1–4, docs PostgreSQL/FastAPI/React, mẫu báo cáo nếu dùng).
11. **Phụ lục**: A. Sử dụng AI (`AI_USAGE.md`) · B. Minh chứng chi tiết (các `auto-*.tex` hiện có, hạ cấp thành mục) · C. Trích đoạn SQL/mã.

Nguyên tắc: thân bài viết tay, có phân tích và lấy số từ `database/docs`; biên bản dài để ở Phụ lục B hoặc dẫn link repo, không chép lặp (mục VI).

## 4. Các bước thực hiện
1. **Preamble**: tách `preamble.tex` chép từ MAT3148 (đổi header, màu, style listings cho SQL), sửa lỗi `\input` auto-ai-usage. Biên dịch thử bản rỗng.
2. **Bìa + phân công**: cần danh sách thành viên (xem mục 6).
3. **`build_report.py`**: thêm tuỳ chọn để `md2tex` sinh mục `\section` (không phải `\chapter`) cho Phụ lục B; `main.tex` chuyển sang `\appendix`.
4. **Viết Mở đầu + Ch.1–2** (dựa trên `01`, `02`, `03` hiện có, mở rộng).
5. **Viết Ch.3–4** (lấy số từ `du-lieu-lon.md`, `truy-van.md`, `giao-dich-dong-thoi.md`, `hieu-nang.md`; đồ thị pgfplots).
6. **Viết Ch.5 + Kết luận + bảng đối chiếu yêu cầu**.
7. **Hình**: ảnh màn hình 2 báo cáo, luồng đặt vé, chatbot, VM (chụp từ web đang chạy); sơ đồ tikz.
8. **Hoàn thiện**: `latexmk -xelatex`, kiểm không còn `\todo`, không có `??`, mục lục đúng; đóng gói zip Overleaf; commit lên nhánh riêng của repo `csdlwebnhom6` (không merge `main`).

## 5. Phụ thuộc số liệu
Theo `docs/KE_HOACH_THEO_THONG_BAO.md`, mục 2–6 (đo lại trên head 0025, chạy lại test, sinh lại ERD, Q9, test rollback) và mục 1 (3 VM) chưa xong. Vì vậy làm bước 1–4 trước. Ch.3–5 viết với số hiện có, đánh dấu `\todo{cập nhật}`, rồi chạy lại `build_report.py` khi số liệu mới có.

## 6. Cần nhóm cung cấp
- Họ tên, MSSV, GitHub của 3–4 thành viên; trưởng nhóm; tên nhóm; khoa; URL repo.
- Phân công thật (ai làm CSDL/BE/FE/hạ tầng, ai review ai).
- Tình trạng 3 VM, CI/CD, tên miền/HTTPS (có làm hay không).

## 7. Tiến độ (cập nhật 2026-11-24)
- XONG bước 1, 3, 4, 5, 6 (với số liệu hiện có) và phần bìa của bước 2:
  - `preamble.tex` theo khuôn MAT3148 (report 12pt, Times, fancyhdr, titlesec, listings PgSQL, tikz/pgfplots); logo `hinh/logo_crop.png`.
  - Thân bài viết tay: `chuong/00-bia`, `00-phan-cong`, `mo-dau`, `c1-yeu-cau-kien-truc`, `c2-thiet-ke-csdl`, `c3-du-lieu-truy-van`,
    `c4-giao-dich-hieu-nang` (đồ thị pgfplots EXPLAIN), `c5-kiem-thu-trien-khai` (bảng "Đánh giá: đã đạt yêu cầu chưa?"), `ket-luan`, `tai-lieu`.
  - `md2tex.convert(..., top="section")` + `build_report.py`: AI_USAGE = Phụ lục A, các biên bản còn lại = mục của Phụ lục B (nhãn `pl:*`).
  - Chương viết tay cũ chuyển vào `chuong/_cu/` (không còn dùng).
  - `main.pdf` biên dịch sạch (XeLaTeX, 3 lượt), không còn tham chiếu lỗi.
- CÒN LẠI (các `	odo` đỏ trong PDF):
  - Bìa + phân công: tên nhóm, họ tên/MSSV/GitHub các thành viên, vai trò, người kiểm tra, link Issue/PR (`00-bia`, `00-phan-cong`).
  - "Người phụ trách" Q1–Q9 (`c3`), số dòng bộ demo trên head 0025 (`c3`).
  - Ảnh: mockup Figma + màn hình thật (`c1`), hai báo cáo (`c3`).
  - 3 VM, CI/CD, tên miền/HTTPS, chạy tay chatbot với mô hình thật (`c5`, `ket-luan`); tên tài liệu thực hành (`tai-lieu`).
  - Bước 8: đóng gói zip Overleaf, commit lên nhánh riêng của `csdlwebnhom6` (cần người dùng đồng ý).
