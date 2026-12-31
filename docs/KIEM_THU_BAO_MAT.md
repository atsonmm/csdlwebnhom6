# Kiểm thử bảo mật TicketNhịp

Làm theo `CHECKLIST_PENTEST.docx` của thầy (18 nhóm và bảng lỗ hổng tối thiểu). Ngày chạy: **19/12/2026**.

## Phạm vi

- Chỉ kiểm ứng dụng của nhóm, trên máy phát triển. Không có tấn công từ chối dịch vụ.
- Phần lớn phép thử là test tự động, chạy trên CSDL riêng `ticketnhip_test`.
- Một số phép thử gọi thẳng máy chủ: API chạy tạm với `ENV=prod` (chỉ đọc) và giao diện mở bằng Chrome không cửa sổ.
- Chưa có máy ảo, tên miền hay HTTPS, nên phần hạ tầng **chưa kiểm được** và được ghi đúng như vậy.

Cách đọc cột kết quả:

| Ký hiệu | Nghĩa |
|---|---|
| **Đạt** | Đã tấn công thử và hệ thống chặn được |
| **Đã sửa** | Tìm ra điểm yếu trong đợt này, đã vá và có test |
| **Còn rủi ro** | Biết là yếu, chưa sửa; xem mục "Rủi ro còn lại" |
| **Không áp dụng** | Dự án không dùng công nghệ đó |
| **Chưa kiểm** | Cần máy ảo hoặc HTTPS |

Chạy lại:

```bash
cd backend && .venv/Scripts/python.exe -m pytest tests/test_pentest.py tests/test_security_hardening.py -v
cd frontend && npm audit && npm test
```

## Điểm yếu tìm thấy và đã sửa

| # | Điểm yếu | Cách sửa | Test |
|---|---|---|---|
| 1 | Dò mật khẩu rải trên nhiều tài khoản không bị chặn, vì khoá đăng nhập chỉ tính theo từng cặp IP và tài khoản | Thêm hạn mức 100 lần đăng nhập mỗi 15 phút cho một IP | `test_password_spraying_across_accounts_is_limited` |
| 2 | Liên kết đặt lại mật khẩu lấy tên miền từ header `Host` do người gửi tự đặt, nên có thể trỏ sang trang giả | Thêm cấu hình `PUBLIC_URL`; đặt rồi thì bỏ qua `Host` | `test_reset_link_uses_configured_site_not_host_header` |
| 3 | Ký tự NUL (`%00`) trong URL hoặc JSON làm máy chủ trả lỗi 500 | Trả lỗi 400 "Dữ liệu gửi lên không hợp lệ" | `test_nul_character_in_json_is_bad_input` |
| 4 | Đăng nhập sai và truy cập trái quyền không để lại dấu vết | Ghi log mã lỗi, đường dẫn, IP; không ghi mật khẩu, cookie hay tham số | `test_failed_login_and_forbidden_are_logged_without_secrets` |
| 5 | Vite 8.3 có lỗ hổng mức nghiêm trọng (GHSA-p4f5-76q4-ffq7) khi máy chủ phát triển mở ra mạng | Nâng lên Vite 8.4.4. Trước đó cũng khó bị khai thác vì máy chủ chỉ nghe localhost và bản chạy thật không dùng Vite | `npm audit` báo 0 lỗ hổng |
| 6 | Quên mật khẩu, đăng ký và chatbot không giới hạn số lần gọi | Thêm hạn mức theo IP | `test_forgot_password_is_limited`, `test_chatbot_is_limited` |
| 7 | Thiếu header bảo mật; nginx nối thêm `X-Forwarded-For` nên kẻ tấn công tự đổi được IP | Gắn header ở API và nginx; nginx ghi đè bằng IP thật. Phần nginx **chưa chạy thử** | `test_security_headers_on_every_response` |
| 8 | Mật khẩu chỉ cần 6 ký tự | Tăng lên 8 ký tự | `test_register_validation_messages` |
| 9 | Liên kết đặt lại mật khẩu bị in ra log máy chủ, ai đọc được log sẽ chiếm được tài khoản | Gửi qua email, bỏ hẳn dòng log | `test_reset_link_is_emailed_over_tls_and_works`, `test_prod_without_smtp_does_not_log_the_link` |
| 10 | Ban tổ chức tải ảnh không giới hạn, có thể làm đầy đĩa | Giảm thiểu, chưa hết hẳn (R7). Mỗi sự kiện tối đa 10 ảnh giới thiệu; mỗi tài khoản tải tối đa 60 ảnh mỗi giờ | `test_at_most_10_images_in_description_and_intro_together`, `test_upload_flood_is_limited_per_account` |

## Kết quả theo 18 nhóm

| Nhóm (mã OWASP 2025) | Đã thử | Kết quả |
|---|---|---|
| 1. Thu thập thông tin (A02) | Gọi `/.env`, `/.git/config`, `/backend/.env`, `/admin`, `/server-status` trên bản `ENV=prod`: không lộ file nào. Vẫn thấy `/docs`, `server: uvicorn` và phiên bản PostgreSQL ở `/api/health`. Domain, DNS, cổng: chưa có máy chủ thật | **Còn rủi ro** (R6), phần domain **chưa kiểm** |
| 2. Xác thực (A07) | Gọi mọi API riêng tư khi chưa đăng nhập; dò mật khẩu; token đặt lại hết hạn, dùng hai lần, dùng song song. OTP/MFA không có | **Đã sửa** (1, 2, 6, 8); **còn rủi ro** R1, R2, R4 |
| 3. Phân quyền (A01) | Khách gọi toàn bộ API Ban tổ chức và Quản trị; Ban tổ chức gọi API Quản trị; đọc, huỷ, thanh toán đơn của người khác; sửa sự kiện, sơ đồ, soát vé của Ban tổ chức khác | **Đạt** |
| 4. Phiên đăng nhập (A07) | Cố định phiên, phiên hết hạn, đăng xuất, thuộc tính cookie, CSRF bằng form từ trang khác. Không dùng JWT | **Đạt**; **còn rủi ro** R3 |
| 5. Injection (A05) | 13 chuỗi tấn công SQL, lệnh hệ điều hành, template, LDAP vào 10 lời gọi API | **Đạt**; NUL **đã sửa** (3) |
| 6. XSS (A05) | Lưu trữ: chèn thẻ `<script>` và `onerror` vào tên, mô tả, địa điểm, lưu ý; giao diện hiện thành chữ. Phản xạ và DOM: tìm trong `frontend/src` không có chỗ nào chèn HTML thô (`innerHTML`, `dangerouslySetInnerHTML`, `eval`…) ngoài file test; 6 URL chứa mã độc mở bằng Chrome không chạy mã, nhưng các trang đó không hiện lại tham số nên đây chỉ là bằng chứng phụ | **Đạt** |
| 7. Xử lý file (A01, A06) | Tải HTML giả ảnh, file quá 2 MB, đường dẫn `../` nhiều kiểu mã hoá | **Đạt**; số lượng ảnh đã giảm thiểu (10), **còn rủi ro** R7 |
| 8. Phía máy chủ (A01, A08) | Đặt URL nội bộ, `file://`, `javascript:` làm ảnh. Mã nguồn không đọc XML, không dùng `pickle`, `eval` hay lệnh hệ điều hành | **Đạt** (SSRF); còn lại **không áp dụng** |
| 9. Cấu hình sai (A02) | CORS từ trang lạ, phương thức lạ, header, liệt kê thư mục. Mật khẩu quản trị mặc định chỉ có tác dụng khi `ENV=dev` | **Đã sửa** (7); nginx **chưa kiểm** |
| 10. Lộ dữ liệu (A02, A04) | Tìm trường riêng tư trong API công khai; tìm khoá API, khoá riêng, `.env`, file backup trong mã và lịch sử Git | **Đạt**; log **đã sửa** (9) |
| 11. Mã hoá (A04) | Mật khẩu băm scrypt; token phiên và token đặt lại chỉ lưu SHA-256. HTTPS/TLS chưa có | **Đạt** phần lưu trữ; TLS **chưa kiểm** |
| 12. Logic nghiệp vụ (A06) | Tự đặt giá, số lượng âm, lẻ, rất lớn; thanh toán đơn hết hạn; gửi lại yêu cầu; hai người mua vé cuối cùng | **Đạt** |
| 13. API (A01, A06) | BOLA, BFLA, gửi thêm `role`, `status`, `total`; hạn mức; dữ liệu trả về | **Đạt** |
| 14. Phía trình duyệt (A02) | Nhúng iframe, tham số chuyển hướng, dữ liệu trong localStorage. Không dùng WebSocket | **Đạt** ở API; header của trang do nginx **chưa kiểm** |
| 15. Thư viện (A03) | `pip-audit`: 0 lỗ hổng. `npm audit`: 1 nghiêm trọng, đã vá, còn 0. Image Docker chưa quét | **Đã sửa** (5); image **chưa kiểm** |
| 16. Xử lý lỗi (A10) | Gây lỗi bất ngờ, JSON hỏng, JSON lồng 9 000 lớp, CSDL từ chối giá trị | **Đã sửa** (3) |
| 17. Log và cảnh báo (A09) | Đọc log sau khi đăng nhập sai, truy cập trái quyền, chèn dòng log giả | **Đã sửa** (4); chưa có cảnh báo tự động (R5) |
| 18. Tài nguyên (A06) | Trang 100 triệu dòng, thân request quá lớn, ảnh quá lớn, câu hỏi chatbot dài. Không thử tải nặng | **Đạt**; **còn rủi ro** R7 |

## Bảng lỗ hổng tối thiểu (35 mục)

| Lỗ hổng | Kết quả | Bằng chứng |
|---|---|---|
| Authentication Bypass | Đạt | `test_private_route_needs_login` |
| Brute Force / Rate Limiting | Đã sửa | `test_fifth_failure_locks_for_15_minutes`, `test_password_spraying_across_accounts_is_limited` |
| Weak Password Policy | Đã sửa | Tối thiểu 8 ký tự: `test_reset_short_password_400_and_token_still_usable`, `test_register_validation_messages` (xem R1) |
| Password Reset | Đã sửa | `test_reset_link_uses_configured_site_not_host_header`, `test_reset_token_single_use`, `test_reset_token_expired`, `test_prod_never_returns_dev_reset_url` |
| IDOR / BOLA | Đạt | `test_get_hold_of_other_user_404`, `test_confirm_other_user_404`, `test_cancel_other_users_listing_404`, `test_other_organizer_map_404`, `test_other_org_404`, `test_other_org_ticket_404` |
| Privilege Escalation | Đạt | `test_organizer_cannot_call_admin_routes`, `test_register_ignores_role_and_id` |
| Session Management | Đạt | `test_session_fixation_cookie_is_replaced_on_login`, `test_expired_session_is_logged_out`, `test_cookie_attributes` (xem R3) |
| JWT Security | Không áp dụng | Phiên là chuỗi ngẫu nhiên lưu ở máy chủ, không dùng JWT |
| SQL Injection | Đạt | `test_injection_payloads_are_plain_text`, `test_message_is_never_used_as_sql` |
| NoSQL Injection | Không áp dụng | Chỉ có PostgreSQL; toán tử `$ne` vẫn bị từ chối: `test_nosql_style_operators_do_not_log_in` |
| XSS | Đạt | `EventAbout.test.jsx`, `test_description_strips_html`, `test_script_in_name_is_returned_as_json_text`; không có chỗ chèn HTML thô trong `frontend/src` |
| OS Command Injection | Đạt | `test_injection_payloads_are_plain_text`; mã chạy thật không gọi lệnh hệ điều hành |
| SSTI | Đạt | `test_injection_payloads_are_plain_text`; không có máy dựng template phía máy chủ |
| CSRF | Đạt | `test_cross_site_form_post_is_rejected`, `test_cookie_attributes` (SameSite=Lax) |
| SSRF | Đạt | `test_image_url_must_be_an_uploaded_file` |
| XXE | Không áp dụng | Không nhận hay đọc XML |
| Insecure Deserialization | Không áp dụng | Chỉ nhận JSON; không dùng `pickle` |
| Path Traversal / LFI / RFI | Đạt | `test_upload_name_cannot_leave_the_folder`, `test_cannot_escape_dist_with_dot_dot` |
| Unrestricted File Upload | Đạt | `test_upload_rejects_disguised_html`, `test_broken_or_fake_image_is_refused`, `test_image_size_limits`, `test_upload_too_big_413`, `test_upload_requires_organizer` |
| Dữ liệu rác (ký tự tàng hình, emoji, Unicode hỏng, sai kiểu) | Đạt | `test_junk_input.py` gửi rác vào mọi API ghi dữ liệu, `test_clean_text.py` |
| Sensitive Information Disclosure | Đạt | `test_public_api_never_returns_private_fields`, `test_prod_without_smtp_does_not_log_the_link` |
| Security Misconfiguration | Chưa kiểm đủ | API đạt: `test_unexpected_methods_are_405`; máy ảo, tường lửa, nginx chưa có |
| SSL/TLS Weakness | Chưa kiểm | Chưa có HTTPS |
| Missing Security Headers | Đã sửa | `test_security_headers_on_every_response`; chưa có CSP và HSTS (R8) |
| CORS Misconfiguration | Đạt | `test_no_cors_for_other_sites` |
| Clickjacking | Đã sửa | `test_security_headers_on_every_response` (`X-Frame-Options: DENY`); trang do nginx phục vụ chưa kiểm |
| Open Redirect | Đạt | `test_no_redirect_parameter_is_followed` |
| Vulnerable Components | Đã sửa | `pip-audit` và `npm audit`: 0 lỗ hổng; image Docker chưa quét |
| Exposed Secrets | Đạt | `test_no_api_key_in_source_or_docs`, `test_env_files_are_gitignored`; quét lịch sử hai repo: không có khoá |
| Business Logic | Đạt | `test_bad_quantity_never_creates_an_order`, `test_client_price_and_status_are_ignored`, `test_confirm_again_after_payment_returns_the_same_order_without_new_tickets` |
| Race Condition | Đạt | `test_parallel_buyers_never_oversell`, `test_parallel_same_seat_exactly_one_wins`, `test_two_withdrawals_cannot_overdraw` |
| Mass Assignment | Đạt | `test_register_ignores_role_and_id`, `test_client_price_and_status_are_ignored` |
| BFLA | Đạt | `test_customer_cannot_call_organizer_or_admin_route` (mọi API, không chọn mẫu) |
| Unrestricted Resource Consumption | Đạt một phần | `test_huge_paging_and_inputs_are_bounded`, `test_body_over_20kb_is_413` (xem R7) |
| Improper Error Handling | Đã sửa | `test_unhandled_exception_returns_500_without_trace`, `test_nul_character_in_json_is_bad_input` |
| Insufficient Logging & Monitoring | Đã sửa một phần | `test_failed_login_and_forbidden_are_logged_without_secrets` (xem R5) |

## Rủi ro còn lại

| # | Rủi ro | Mức | Đề xuất |
|---|---|---|---|
| R1 | Mật khẩu tối thiểu 8 ký tự nhưng chưa chặn mật khẩu phổ biến như `12345678`. Tài khoản tạo trước 19/12 có thể còn mật khẩu ngắn hơn | Thấp | Chặn danh sách mật khẩu phổ biến |
| R2 | Đăng ký trùng báo "đã được dùng", nên dò được email có tài khoản hay không. Hạn mức đăng ký (90 lần gọi mỗi giờ, mỗi lần đăng ký gọi 2 lần: xin mã và nhập mã) chỉ làm chậm lại | Thấp | Chấp nhận để dễ dùng, hoặc xác minh qua email |
| R3 | Phiên sống 30 ngày, không tự hết khi lâu không dùng | Thấp | Rút ngắn cho tài khoản Quản trị |
| R4 | Tài khoản chỉ có số điện thoại không nhận được liên kết đặt lại mật khẩu vì chưa có SMS. Chưa gửi thử qua máy chủ email thật | Thấp | Điền `SMTP_*` rồi gửi thử; cân nhắc bắt buộc có email |
| R5 | Có log bảo mật nhưng không ai được báo khi có tấn công | Thấp | Đặt cảnh báo khi dựng máy ảo |
| R6 | Cổng 8000 cho xem `/docs`, tên máy chủ và phiên bản PostgreSQL. nginx chỉ chuyển `/api`, nên chỉ lộ nếu mở cổng 8000 | Thấp | Chỉ cho máy frontend gọi cổng 8000 |
| R7 | Tải ảnh bị giới hạn theo giờ chứ không có tổng dung lượng: một tài khoản cố tình vẫn tải được khoảng 2,9 GB mỗi ngày. Hạn mức gọi API đếm riêng trong từng tiến trình, chạy 2 tiến trình thì giới hạn thực tế gần gấp đôi. Ảnh đã tải lên nhưng không dùng chưa được dọn | Trung bình | Đặt tổng dung lượng cho mỗi tài khoản; đếm chung bằng Redis hoặc ở nginx; thêm lệnh dọn ảnh thừa |
| R8 | Chưa có CSP. HSTS đã viết sẵn trong cấu hình HTTPS của nginx, chưa chạy thử | Thấp | Thêm CSP sau khi thử với camera soát vé |

## Phải làm khi dựng máy ảo

1. `APP_ENV=prod`. **Không bao giờ** chạy `dev` trên máy ảo: chế độ này trả thẳng liên kết đặt lại mật khẩu của bất kỳ ai.
2. Đổi `ADMIN_PASSWORD` và `POSTGRES_PASSWORD` trước lần chạy đầu; giá trị trong `.env.example` là công khai.
3. Đặt `PUBLIC_URL` đúng địa chỉ người dùng gõ và điền `SMTP_*` để gửi được email đặt lại mật khẩu; `COOKIE_SECURE=true` khi có HTTPS.
4. Tường lửa: cổng PostgreSQL chỉ cho máy backend, cổng 8000 chỉ cho máy frontend.
5. Kiểm lại trên máy ảo: header của trang, IP thật trong log, TLS, quét cổng, quét image Docker.
