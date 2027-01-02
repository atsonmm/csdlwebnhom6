# Kiểm thử bảo mật TicketNow

Làm theo `CHECKLIST_PENTEST.docx` của thầy (18 nhóm và bảng lỗ hổng tối thiểu). Đợt 1: **19/12/2026**. Đợt 2: **01/01/2027**, sau khi web đã chạy ở https://ticketnow.duckdns.org.

## Phạm vi

- Chỉ kiểm ứng dụng của nhóm, trên máy phát triển. Không có tấn công từ chối dịch vụ.
- Phần lớn phép thử là test tự động, chạy trên CSDL riêng `ticketnow_test`.
- Một số phép thử gọi thẳng máy chủ: API chạy tạm với `ENV=prod` (chỉ đọc) và giao diện mở bằng Chrome không cửa sổ.
- Đợt 2 có kiểm thêm trên web thật, chỉ bằng yêu cầu đọc bình thường: header, TLS, file nhạy cảm, CORS, phương thức lạ, 5 cổng. Không dò mật khẩu, không gửi mã tấn công, không đổi dữ liệu.
- Bản vá của đợt 2 được thử trên bản Docker đầy đủ (nginx, 2 tiến trình backend, PostgreSQL) chạy ở máy phát triển. **Web thật chỉ có các bản vá này sau khi nhóm gộp nhánh và triển khai**, xem mục "Phải làm khi triển khai".

Cách đọc cột kết quả:

| Ký hiệu | Nghĩa |
|---|---|
| **Đạt** | Đã tấn công thử và hệ thống chặn được |
| **Đã sửa** | Tìm ra điểm yếu trong đợt này, đã vá và có test |
| **Còn rủi ro** | Biết là yếu, chưa sửa; xem mục "Rủi ro còn lại" |
| **Không áp dụng** | Dự án không dùng công nghệ đó |
| **Chưa kiểm** | Chưa thử được, ghi rõ lý do |

Chạy lại:

```bash
cd backend && .venv/Scripts/python.exe -m pytest tests/test_pentest.py tests/test_security_hardening.py tests/test_security_checklist.py -v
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

### Đợt 2 (01/01/2027)

| # | Điểm yếu | Cách sửa | Bằng chứng |
|---|---|---|---|
| 11 | Trang không có Content-Security-Policy và Permissions-Policy | Thêm ở nginx; API có CSP riêng, cấm hết | Mở 5 trang bằng Chrome: không lỗi, nút Google và bản đồ vẫn hiện, script lạ và script chèn thẳng bị chặn. `test_api_csp_blocks_everything` |
| 12 | HSTS chỉ 7 ngày; lộ phiên bản nginx và PostgreSQL | HSTS 180 ngày, `server_tokens off`, `/api/health` chỉ trả `{"ok": true}` | `curl -I`, `test_health_does_not_reveal_versions` |
| 13 | Mật khẩu phổ biến như `12345678` vẫn đăng ký được | Chặn mật khẩu toàn số, lặp ký tự, và từ phổ biến kể cả khi thêm số ở hai đầu (`matkhau123`) | `test_common_passwords_are_refused` |
| 14 | Quản trị chỉ có một lớp mật khẩu | Xác thực 2 lớp bằng ứng dụng Authenticator (TOTP). Đăng nhập Google và đặt lại mật khẩu cũng không đi vòng qua được; một mã không dùng được hai lần | 7 test `totp` / `second_factor` trong `test_security_checklist.py`, thử lại trên bản Docker |
| 15 | Phiên Quản trị sống 30 ngày; đổi mật khẩu không đăng xuất thiết bị khác | Phiên Quản trị 12 giờ; đổi mật khẩu thì đăng xuất mọi thiết bị khác | `test_admin_session_is_12_hours_and_customer_30_days`, `test_change_password_signs_out_other_devices` |
| 16 | Ô "mật khẩu hiện tại" khi đổi mật khẩu dò được không giới hạn | Sai 5 lần thì khoá 15 phút | `test_change_password_cannot_be_brute_forced` |
| 17 | Hạn mức đếm riêng từng tiến trình nên thực tế gấp đôi, và mất khi khởi động lại | Đếm chung ở bảng `rate_counters`; CSDL lỗi thì tạm đếm trong bộ nhớ | `test_quota_is_shared_between_processes`, `test_login_lock_is_shared_and_clears`; bản Docker 2 tiến trình khoá đúng sau 5 lần |
| 18 | Không ai được báo khi có tấn công | Một IP gây 20 sự kiện bảo mật trong 10 phút thì ghi log mức CRITICAL và gửi email tới `ALERT_EMAIL` | `test_watcher_alerts_once_per_ip_and_caps_total`, `test_attack_sends_an_email_without_secrets` (email giả) |
| 19 | Admin xử lý báo cáo vi phạm không để lại nhật ký | Ghi vào `admin_audit_log` | `test_report_reaches_admin_and_is_resolved` |
| 20 | Không giới hạn tổng dung lượng ảnh, ảnh thừa không được dọn | Mỗi tài khoản 200 MB; lệnh `python -m app.clean_uploads` dọn ảnh thừa cũ hơn 8 ngày | `test_total_upload_size_is_limited`, `test_clean_uploads_removes_only_old_unused_images` |
| 21 | Image Docker và thư viện có lỗ hổng đã có bản vá | nginx 1.27 → 1.30, cập nhật gói Alpine, gỡ `pip` khỏi image backend, nâng `parse5` | Trivy: còn 0 lỗ hổng mức cao / nghiêm trọng **có bản vá** ở cả hai image; `npm audit`: 0 |
| 22 | nginx không giới hạn số request và kết nối theo IP: 200 kết nối làm khách thường chờ 3,2 giây mỗi lần mở trang chủ | Mỗi IP tối đa 40 request/giây (API) và 100 request/giây (trang công khai, ảnh), vượt thì nhận 429; trang công khai đệm 3 giây, ảnh đệm lâu dài | Đo bằng k6, xem "Chống DoS và quá tải" |
| 23 | Kết nối gửi nhỏ giọt (slowloris) được giữ tới 60 giây, mỗi tiến trình nginx chỉ nhận 1 024 kết nối | Cắt sau 10 giây, nâng lên 8 192 kết nối | 3 000 kết nối nhỏ giọt bị cắt hết sau 13 giây, khách thường không bị ảnh hưởng |
| 24 | Câu lệnh SQL treo hoặc chờ khoá giữ kết nối CSDL vô hạn | PostgreSQL tự huỷ sau 15 giây (chờ khoá: 8 giây), khách nhận 503 "thử lại" | `test_stuck_query_is_cancelled_and_answers_503`, `test_web_connections_have_timeouts` |
| 25 | Log Docker không giới hạn, bị dội request thì đầy đĩa | Tối đa 5 file 20 MB mỗi dịch vụ | `docker-compose.yml` |
| 26 | Hạng vé của sự kiện mẫu đã bán vượt sức chứa trong `catalog.json` thì backend không khởi động lại được (lộ ra khi thử tải) | Nạp lại danh mục không hạ sức chứa dưới số vé đã bán | `test_reseed_survives_more_sold_than_catalog_capacity` |

## Kết quả theo 18 nhóm

| Nhóm (mã OWASP 2025) | Đã thử | Kết quả |
|---|---|---|
| 1. Thu thập thông tin (A02) | Gọi `/.env`, `/.git/config`, `/backend/.env`, `/backup.sql`, `/server-status` trên bản `ENV=prod` và trên web thật: chỉ nhận về trang chủ, không lộ file nào. `/api/docs` và `/api/openapi.json` trả 404. Cổng 22, 5432, 5433, 8000, 8080 của web thật không kết nối được | **Đã sửa** (12) |
| 2. Xác thực (A07) | Gọi mọi API riêng tư khi chưa đăng nhập; dò mật khẩu; token đặt lại hết hạn, dùng hai lần, dùng song song; vượt lớp thứ hai bằng Google, đặt lại mật khẩu, dùng lại mã | **Đã sửa** (1, 2, 6, 8, 13, 14, 16); **còn rủi ro** R2, R4, R9 |
| 3. Phân quyền (A01) | Khách gọi toàn bộ API Ban tổ chức và Quản trị; Ban tổ chức gọi API Quản trị; đọc, huỷ, thanh toán đơn của người khác; sửa sự kiện, sơ đồ, soát vé của Ban tổ chức khác | **Đạt** |
| 4. Phiên đăng nhập (A07) | Cố định phiên, phiên hết hạn, đăng xuất, thuộc tính cookie, CSRF bằng form từ trang khác. Không dùng JWT | **Đạt**; **đã sửa** (15); **còn rủi ro** R3 |
| 5. Injection (A05) | 13 chuỗi tấn công SQL, lệnh hệ điều hành, template, LDAP vào 10 lời gọi API | **Đạt**; NUL **đã sửa** (3) |
| 6. XSS (A05) | Lưu trữ: chèn thẻ `<script>` và `onerror` vào tên, mô tả, địa điểm, lưu ý; giao diện hiện thành chữ. Phản xạ và DOM: tìm trong `frontend/src` không có chỗ nào chèn HTML thô (`innerHTML`, `dangerouslySetInnerHTML`, `eval`…) ngoài file test; 6 URL chứa mã độc mở bằng Chrome không chạy mã, nhưng các trang đó không hiện lại tham số nên đây chỉ là bằng chứng phụ | **Đạt** |
| 7. Xử lý file (A01, A06) | Tải HTML giả ảnh, file quá 2 MB, đường dẫn `../` nhiều kiểu mã hoá, vượt tổng dung lượng | **Đạt**; **đã sửa** (10, 20) |
| 8. Phía máy chủ (A01, A08) | Đặt URL nội bộ, `file://`, `javascript:` làm ảnh. Mã nguồn không đọc XML, không dùng `pickle`, `eval` hay lệnh hệ điều hành | **Đạt** (SSRF); còn lại **không áp dụng** |
| 9. Cấu hình sai (A02) | CORS từ trang lạ, phương thức lạ, header, liệt kê thư mục, cả ở nginx của web thật. Mật khẩu quản trị mặc định chỉ có tác dụng khi `ENV=dev` | **Đã sửa** (7, 11, 12) |
| 10. Lộ dữ liệu (A02, A04) | Tìm trường riêng tư trong API công khai; tìm khoá API, khoá riêng, `.env`, file backup trong mã và lịch sử Git | **Đạt**; log **đã sửa** (9) |
| 11. Mã hoá (A04) | Mật khẩu băm scrypt; token phiên và token đặt lại chỉ lưu SHA-256. Web thật: HTTP chuyển sang HTTPS, TLS 1.0 và 1.1 bị từ chối, 1.2 và 1.3 dùng được, chứng chỉ Let's Encrypt hạn 29/03/2027 | **Đạt**; HSTS **đã sửa** (12); **còn rủi ro** R10 |
| 12. Logic nghiệp vụ (A06) | Tự đặt giá, số lượng âm, lẻ, rất lớn; thanh toán đơn hết hạn; gửi lại yêu cầu; hai người mua vé cuối cùng | **Đạt** |
| 13. API (A01, A06) | BOLA, BFLA, gửi thêm `role`, `status`, `total`; hạn mức; dữ liệu trả về | **Đạt** |
| 14. Phía trình duyệt (A02) | Nhúng iframe, tham số chuyển hướng, dữ liệu trong localStorage, script lạ. Không dùng WebSocket | **Đạt**; **đã sửa** (11) |
| 15. Thư viện (A03) | `npm audit`: 0 lỗ hổng. `pip-audit`: còn 1 (Pillow, R11). Quét 2 image bằng Trivy | **Đã sửa** (5, 21); **còn rủi ro** R11 |
| 16. Xử lý lỗi (A10) | Gây lỗi bất ngờ, JSON hỏng, JSON lồng 9 000 lớp, CSDL từ chối giá trị | **Đã sửa** (3) |
| 17. Log và cảnh báo (A09) | Đọc log sau khi đăng nhập sai, truy cập trái quyền, chèn dòng log giả; gây 23 lần đăng nhập sai liên tiếp | **Đã sửa** (4, 18, 19) |
| 18. Tài nguyên (A06) | Trang 100 triệu dòng, thân request quá lớn, ảnh quá lớn, câu hỏi chatbot dài, tổng dung lượng ảnh, hạn mức qua nhiều tiến trình. Dội request từ 1 và 8 IP, slowloris, 300 người tranh 100 vé | **Đã sửa** (6, 17, 20, 22–25); **còn rủi ro** R12 |

## Bảng lỗ hổng tối thiểu (35 mục)

| Lỗ hổng | Kết quả | Bằng chứng |
|---|---|---|
| Authentication Bypass | Đạt | `test_private_route_needs_login` |
| Brute Force / Rate Limiting | Đã sửa | `test_fifth_failure_locks_for_15_minutes`, `test_password_spraying_across_accounts_is_limited`, `test_login_lock_is_shared_and_clears`, `test_wrong_codes_lock_the_login` |
| Weak Password Policy | Đã sửa | Tối thiểu 8 ký tự, có chữ in hoa, chữ số, ký tự đặc biệt và không thuộc nhóm phổ biến: `test_register_validation_messages`, `test_common_passwords_are_refused` |
| Password Reset | Đã sửa | `test_reset_link_uses_configured_site_not_host_header`, `test_reset_token_single_use`, `test_reset_token_expired`, `test_prod_never_returns_dev_reset_url` |
| IDOR / BOLA | Đạt | `test_get_hold_of_other_user_404`, `test_confirm_other_user_404`, `test_cancel_other_users_listing_404`, `test_other_organizer_map_404`, `test_other_org_404`, `test_other_org_ticket_404` |
| Privilege Escalation | Đạt | `test_organizer_cannot_call_admin_routes`, `test_register_ignores_role_and_id` |
| Session Management | Đã sửa | `test_session_fixation_cookie_is_replaced_on_login`, `test_expired_session_is_logged_out`, `test_cookie_attributes`, `test_change_password_signs_out_other_devices` (xem R3) |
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
| Security Misconfiguration | Đã sửa | `test_unexpected_methods_are_405`; nginx và cổng của web thật đã kiểm; tường lửa bên trong máy chủ do nhóm tự kiểm |
| SSL/TLS Weakness | Đạt | Web thật: chỉ TLS 1.2 và 1.3, chuyển hướng 301 sang HTTPS, chứng chỉ hợp lệ |
| Missing Security Headers | Đã sửa | `test_security_headers_on_every_response`; CSP, Permissions-Policy, HSTS 180 ngày ở nginx (11, 12) |
| CORS Misconfiguration | Đạt | `test_no_cors_for_other_sites` |
| Clickjacking | Đã sửa | `X-Frame-Options: DENY` có ở cả API và trang của web thật; thêm `frame-ancestors 'none'` |
| Open Redirect | Đạt | `test_no_redirect_parameter_is_followed` |
| Vulnerable Components | Đã sửa một phần | `npm audit` 0; Trivy 0 lỗ hổng có bản vá; còn Pillow và gói Debian chưa có bản vá (R11) |
| Exposed Secrets | Đạt | `test_no_api_key_in_source_or_docs`, `test_env_files_are_gitignored`; quét lịch sử hai repo: không có khoá |
| Business Logic | Đạt | `test_bad_quantity_never_creates_an_order`, `test_client_price_and_status_are_ignored`, `test_confirm_again_after_payment_returns_the_same_order_without_new_tickets` |
| Race Condition | Đạt | `test_parallel_buyers_never_oversell`, `test_parallel_same_seat_exactly_one_wins`, `test_two_withdrawals_cannot_overdraw` |
| Mass Assignment | Đạt | `test_register_ignores_role_and_id`, `test_client_price_and_status_are_ignored` |
| BFLA | Đạt | `test_customer_cannot_call_organizer_or_admin_route` (mọi API, không chọn mẫu) |
| Unrestricted Resource Consumption | Đã sửa | `test_huge_paging_and_inputs_are_bounded`, `test_body_over_20kb_is_413`, `test_total_upload_size_is_limited`, `test_quota_is_shared_between_processes` |
| Improper Error Handling | Đã sửa | `test_unhandled_exception_returns_500_without_trace`, `test_nul_character_in_json_is_bad_input` |
| Insufficient Logging & Monitoring | Đã sửa | `test_failed_login_and_forbidden_are_logged_without_secrets`, `test_attack_sends_an_email_without_secrets` |

## Chống DoS và quá tải (01/01/2027)

Đo bằng k6 trên bản Docker đủ 3 dịch vụ ở máy phát triển (12 nhân, backend 2 tiến trình). **Không bắn vào web thật**; máy ảo Azure yếu hơn nên số thật sẽ thấp hơn. Kịch bản: `scripts/load/`.

| Tình huống | Kết quả |
|---|---|
| Trước khi sửa: 200 kết nối dội trang chủ và danh sách sự kiện | Khách thường chờ 3,2 giây (trung vị), 3,9 giây (p95) |
| 1 IP dội 200 kết nối, khoảng 29 000 request/giây | 638 000 request bị từ chối 429. Khách ở IP khác: trang chủ 0,5 ms, số vé còn lại 49 ms (trung vị), không lỗi |
| 8 IP cùng dội, URL ngẫu nhiên để né bộ nhớ đệm | Khách thường: trang chủ 0,4 ms, số vé còn lại 0,8 giây (trung vị), 1,6 giây (p95), không lỗi |
| Slowloris 3 000 kết nối từ 1 IP | Bị cắt hết; khách thường: trang chủ 0,4 ms, số vé còn lại 16 ms, không lỗi |
| 300 người cùng mua hạng vé còn 100 vé, hàng chờ 50 người mỗi lượt | 250 người phải xếp hàng, chờ 17 giây (trung vị), lâu nhất 33 giây. Đúng 100 vé cho 100 người, 200 người nhận báo hết vé, không lỗi 5xx, không bán lố |
| Như trên nhưng máy đang chạy việc nặng khác | 231 lần trả 503 "đang đông khách", vẫn không bán lố |

Các lớp bảo vệ theo thứ tự: nginx (giới hạn theo IP, bộ nhớ đệm) → cổng chống quá tải của backend (`middlewares/overload.py`) → hàng chờ theo sự kiện (`services/event_queue.py`) → khoá dòng và ràng buộc `CHECK` ở `tier_stock`.

## Rủi ro còn lại

R1, R5, R6, R7, R8 của đợt 1 đã xử lý (mục 11, 12, 13, 17, 18, 20). Riêng tài khoản tạo trước ngày vá vẫn giữ mật khẩu cũ.

| # | Rủi ro | Mức | Đề xuất |
|---|---|---|---|
| R2 | Đăng ký trùng báo "đã được đăng ký", nên dò được email có tài khoản hay không. Hạn mức đăng ký 90 lần gọi mỗi giờ chỉ làm chậm lại | Thấp | Chấp nhận để dễ dùng |
| R3 | Phiên của khách và Ban tổ chức sống 30 ngày, không tự hết khi lâu không dùng | Thấp | Chấp nhận; phiên Quản trị đã rút còn 12 giờ |
| R4 | Tài khoản chỉ có số điện thoại không nhận được liên kết đặt lại mật khẩu vì chưa có SMS | Thấp | Tài khoản mới đã bắt buộc có email |
| R9 | Xác thực 2 lớp không tự bật: Quản trị phải tự cài, Bàn làm việc có dòng nhắc. Khoá TOTP lưu đọc được trong CSDL vì cần để tính mã | Trung bình | Bật ngay sau khi triển khai; giữ kín bản sao lưu CSDL |
| R10 | HSTS 180 ngày: nếu chứng chỉ hết hạn, người đã vào web sẽ không mở được trang | Thấp | Dịch vụ `acme` tự gia hạn; kiểm tra lại trước 29/03/2027 |
| R11 | Pillow 13.0.0 có CVE-2026-137940, chưa có bản vá. Lỗi nằm ở `ImageMath` với ảnh TIFF; dự án không dùng `ImageMath` và chỉ nhận JPG, PNG, WebP nên không khai thác được. Image backend còn 54 cảnh báo mức cao của gói Debian chưa có bản vá | Thấp | Build lại image định kỳ |
| R12 | DDoS lớn từ hàng trăm IP trở lên, hoặc làm nghẽn đường truyền: giới hạn theo IP không đủ, phần mềm trên máy chủ không tự chống được | Trung bình | Dùng tên miền riêng đặt sau Cloudflare; cách xử lý tạm ở `docs/TRIEN_KHAI_DOCKER.md` mục K |
| R13 | Nhiều tài khoản cùng giữ vé mà không trả tiền thì chiếm chỗ trong hàng chờ tới 15 phút | Thấp | Hết giờ tự nhả; Ban tổ chức tăng mức "số người mua cùng lúc" (tối đa 1 000) |

## Phải làm khi triển khai

1. **Sao lưu CSDL** trước, vì có migration 0037. Migration này đăng xuất mọi tài khoản Quản trị một lần.
2. Trên **cả ba** máy lấy `docker-compose.yml` mới (giới hạn log). Build lại **cả** `backend` và `frontend`: `docker compose up -d --build backend frontend`.
3. Đổi mật khẩu Quản trị, rồi vào **Thông tin tài khoản → Xác thực 2 lớp** để bật. Mất điện thoại thì chạy `docker compose exec backend python -m app.reset_totp <email>`.
4. Đặt `ALERT_EMAIL` trong `.env` (cần có `SMTP_*`) để nhận cảnh báo.
5. Giữ `APP_ENV=prod`, `COOKIE_SECURE=true`, `PUBLIC_URL` đúng địa chỉ web. **Không bao giờ** chạy `dev` trên máy chủ: chế độ này trả thẳng liên kết đặt lại mật khẩu của bất kỳ ai.
6. Kiểm lại trên web thật: `curl -I https://ticketnow.duckdns.org` phải có `Content-Security-Policy` và `Server: nginx` không kèm số phiên bản; thử quét vé bằng camera ở cổng (đợt 2 mới thử được worker đọc QR, chưa thử với camera thật).
7. Chạy `docker compose logs --tail=20 frontend` trên máy frontend: cột đầu phải là IP thật của khách. Nếu mọi dòng cùng một IP nội bộ (172.x, 10.x) thì mọi khách đang chung một hạn mức, phải sửa mạng trước khi dùng.
