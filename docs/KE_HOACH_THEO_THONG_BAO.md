# Kế hoạch hoàn thiện theo Thông báo Project cuối kỳ 2026

Căn cứ: `huongdancuathay/Thong_bao_Project_cuoi_ky_2026 (1).pdf` + báo cáo đối chiếu repo ngày 2026-11-23.
Nguyên tắc: mỗi việc = 1 Issue -> 1 nhánh -> PR có người khác review. Không push/merge vào `main`. Repo chấm là clone `csdlwebnhom6`, không phải thư mục `ticketnhip/` này.

## Nhóm 1 - Bắt buộc / điểm G (làm trước)
| # | Việc | Điểm liên quan | Đầu ra |
|---|---|---|---|
| 1 | Dựng 3 VM thật (FE / BE / DB+storage), có mạng riêng, CSDL không mở công khai, backup/restore còn dữ liệu sau khởi động lại | Bắt buộc (mục V) | Biên bản dựng + ảnh/log minh chứng trong `docs/` |
| 2 | Nâng `ticketnhip_large` lên head 0025, chạy lại seed lớn + `row_counts.sql`, đo lại `explain_bench`/`perf_bench` (gồm index resale 0016+) | Dữ liệu 1,5 / Hiệu năng 0,7 | Cập nhật `du-lieu-lon.md`, `hieu-nang.md`, plans JSON |
| 3 | Chạy lại toàn bộ test (backend + frontend), cập nhật số "633 passed" | Kiểm thử 0,7 | Kết quả mới trong `giao-dich-dong-thoi.md` |
| 4 | Sinh lại ERD (`generate_erd.py`), đối chiếu tên bảng với model và `schema.sql` (thiếu 5 bảng từ migration 0016-0025) | Thiết kế 1,5 | `erd.svg/png/pdf` khớp schema |
| 5 | `truy-van.md`: thêm Q9 `resale_balance`, điền "Người phụ trách" (doc + header từng `.sql`) | SQL/view 1,5 | Tài liệu đủ 9 truy vấn, 2 view (nêu rõ view nào app dùng) |
| 6 | Thêm test rollback giữa chừng khi đặt vé (lỗi sau `order_items`, trước `tickets`/`tier_stock`, kiểm tra không còn dữ liệu) | Transaction 0,8 | Test mới trong `backend/tests` |
| 7 | Bảng phân công (README): họ tên, GitHub, vai trò, hạng mục, người kiểm tra, sản phẩm, link minh chứng; nêu cả phần CSDL/SQL | P 2,0 | README cập nhật |
| 8 | Hồ sơ nộp: tag release, cấp quyền repo private cho giảng viên, `AI_USAGE.md` cập nhật, OpenAPI xuất ra file, slide, báo cáo PDF | Hồ sơ | Checklist nộp |

## Nhóm 2 - Điểm cộng (rẻ trước)
- CI/CD (+0,25): build + test + deploy lên VM, phải có >= 1 lần deploy thành công (chỉ chạy test thì không tính). Làm sau mục 1.
- Tên miền/subdomain (+0,25) và HTTPS (+0,25), kèm `COOKIE_SECURE=true`. Làm sau mục 1.
- Báo cáo LaTeX (+0,5): nộp .tex + PDF, biên dịch lại được.
- Chatbot (tối đa +1,0): bot theo ý định, gọi các truy vấn có phân quyền sẵn (tra trạng thái đơn, thống kê); không cho chạy SQL tùy ý, không lộ khóa; có bộ câu hỏi thử + kết quả đối chiếu.

## Để sau / không tính điểm
i18n Admin/Organizer, lazy route/manualChunks, resize ảnh WebP, khóa phiên bản dependency. (Chỉ làm nếu dư thời gian.)

## Ràng buộc
- Điểm P chấm từng cá nhân: chia việc cho đúng người thật, mỗi người phải giải thích được phần của mình. V < 1,0 thì Project tối đa 4,0.
- Commit theo `huong-dan-commit`: không `Co-Authored-By`, không ghi tên công cụ AI.
- Tạo Issue/PR bằng `gh` là hành động ra ngoài, cần bạn xác nhận trước.

## Câu hỏi cần chốt
1. Danh sách thành viên + ai phụ trách việc nào.
2. 3 VM chạy ở đâu (VirtualBox/Hyper-V cục bộ hay cloud, ví dụ Oracle Always Free). Máy này vừa thiếu RAM nên 3 VM cục bộ có thể không khả thi.
3. Có làm chatbot không.
