# Thiết kế: Admin tự kiểm tra hồ sơ sự kiện (thay "Kiểm tra tự động")

Ngày: 2026-11-27 · Trạng thái: chờ duyệt

## Mục đích
Việc đánh giá hồ sơ phải do người giữ tài khoản admin làm. Máy không chấm đạt/không đạt nữa.
Thiết kế này thay các luật checklist đã chốt ngày 2026-11-22.

## Các hướng đã cân nhắc
- A. Bỏ hẳn bảng kiểm tra: gọn nhất, nhưng dễ sót mục.
- B. Checklist thủ công 8 mục: giữ được thứ tự kiểm tra, admin tự quyết. **Đã chọn.**

## Cách hoạt động
Cột phải, mục "Kiểm tra hồ sơ" (thay "Kiểm tra tự động"). Mỗi dòng gồm:
- Tên mục, bấm được: chuyển sang tab "Hồ sơ chi tiết" (nếu đang ở tab khác), cuộn tới đúng phần và làm nổi phần đó.
- Hai nút "Đạt" / "Không đạt". Mặc định chưa đánh; bấm lại nút đang chọn thì bỏ đánh.
- Dòng đếm "Đã kiểm tra x/8".
- Mở xem không tự đánh dấu; chỉ admin bấm nút mới đánh.

| Mục | Phần hồ sơ được mở |
|---|---|
| Poster & banner | Hình ảnh (và Ảnh giới thiệu nằm gần đó) |
| Mô tả sự kiện | Mô tả |
| Thời gian & suất diễn | Suất diễn; ngày mở/đóng bán nằm ở Thông tin chung nên chuyển hai dòng này sang phần Suất diễn |
| Giá vé | Hạng vé |
| Sức chứa & sơ đồ | Sơ đồ chỗ, hiện kèm tổng vé phát hành; không có sơ đồ thì mở Hạng vé |
| Tài khoản nhận tiền | Ban tổ chức đã khai & thông tin nhận tiền (chưa có thì hiện phần trống ghi "Không có") |
| Điều khoản | Điều khoản |
| Trùng sự kiện khác | Phần mới "Sự kiện có thể trùng" |

## Duyệt và trả lại
- Duyệt: đủ 8 mục "Đạt" thì duyệt luôn. Nếu còn mục chưa đánh hoặc "Không đạt" thì hiện hộp xác nhận,
  liệt kê hai nhóm đó, nút "Vẫn duyệt".
- Trả lại: lý do của các mục "Không đạt" được tick sẵn. Admin vẫn sửa tick và ghi thêm được. Giới hạn 300 ký tự như cũ.
- Đánh dấu không lưu lại: đóng hồ sơ hoặc mở hồ sơ khác thì về trống.

## Giữ nguyên
- Phần "Sự kiện có thể trùng": danh sách link mở tab mới, không chấm điểm. Máy vẫn tìm theo cùng tên,
  địa điểm và giờ bắt đầu, trong các sự kiện chờ duyệt hoặc đã duyệt. Không có thì ghi
  "Không tìm thấy theo tên + địa điểm + giờ".
- Chữ đỏ "Thiếu / Chưa điền" trong hồ sơ chi tiết. Giá 0 ₫ vẫn tô đỏ.
- Chặn duyệt khi đã qua giờ diễn (máy chủ) hoặc ban tổ chức bị khoá.
- Lý do trả lại lần trước, thẻ hồ sơ ban tổ chức, Gỡ sự kiện, tab "Xem như khán giả".

## Phạm vi thay đổi
- Backend: bỏ hàm chấm điểm và trường `checklist` trong khối `review`; giữ `duplicateEvents`. Không migration.
- Truy vấn tìm trùng đang nằm trong `checklist()` (`review_desk.py`): tách thành hàm riêng
  `duplicate_events(db, ev)`, `review_block` gọi trực tiếp.
- Frontend: `ReviewParts.jsx`, `EventPreview.jsx`. 8 mục (khoá, tên, phần hồ sơ đích, lý do trả lại) thành hằng số
  ở frontend. Mỗi khối trong `DetailTab` có `id` cố định để cuộn tới. Bấm mục thì đặt tab `detail` trước, rồi mới cuộn.
- Test:
  - `EventPreview.test.jsx`: "không có lỗi thì duyệt thẳng" đổi thành "đủ 8 Đạt thì duyệt thẳng"; thêm test
    "chưa đánh gì thì hiện xác nhận"; đổi tên vùng "Bảng kiểm tra tự động"; test tick sẵn lý do dựa trên mục admin đánh
    "Không đạt"; thêm test bấm mục thì mở đúng phần.
  - `test_review_desk.py`: chỉ bỏ phần kiểm trạng thái pass/warn/fail; giữ các assert về trùng, `organizerStats`,
    `previousRejection`, `detail`.
- Tài liệu: `docs/FRONTEND_FEATURES_GUIDE.md`.

## Không làm
- Không lưu đánh dấu vào CSDL, không thêm ghi chú riêng cho từng mục, không đổi quy trình duyệt ở máy chủ.
