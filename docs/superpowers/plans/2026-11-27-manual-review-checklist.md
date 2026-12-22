# Checklist duyệt hồ sơ thủ công: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay "Kiểm tra tự động" bằng checklist 8 mục do admin tự đánh; bấm tên mục thì mở đúng phần hồ sơ BTC đã nhập.

**Architecture:** 8 mục là hằng số ở frontend, đánh dấu chỉ nằm trong state của `EventPreview`. Backend bỏ phần chấm điểm, chỉ còn tìm sự kiện có thể trùng. Làm frontend trước (nó bỏ qua trường `checklist` thừa), backend sau, nên giữa hai task web vẫn chạy.

**Tech Stack:** React 19, Vitest + Testing Library, FastAPI + SQLAlchemy, pytest (CSDL `ticketnhip_test`).

**Spec:** `docs/superpowers/specs/2026-11-27-manual-review-checklist-design.md`

## Global Constraints

- Máy không chấm đạt/không đạt. Mở xem một mục không tự đánh dấu.
- Không lưu đánh dấu, không migration, không đổi `manage.review`.
- Chữ trang Admin viết thẳng tiếng Việt (không qua i18n). Lý do trả lại tối đa 300 ký tự (`MAX_REASON`).
- Giữ nguyên: chặn duyệt khi đã qua giờ diễn hoặc BTC bị khoá, chữ đỏ "Thiếu / Chưa điền", giá 0 ₫ tô đỏ, thẻ BTC, lý do trả lại lần trước, Gỡ sự kiện, tab "Xem như khán giả".
- **Không chạy lệnh git làm thay đổi repo (không tạo nhánh, add, commit, stash, checkout).** Mọi file sẽ sửa đang là file chưa được git theo dõi, nằm trong khoảng 290 thay đổi chưa commit trên `master`, nên không tách được một commit chỉ chứa tính năng này. Task 1 Step 0 sao lưu file gốc để xem diff.
- Đường dẫn: chạy trong thư mục `ticketnhip` bằng đường dẫn tương đối (tên thư mục "Tài liệu" ở dạng NFD).

## Review Focus

1. Bấm tên mục khi đang ở tab "Xem như khán giả": phải chuyển tab rồi mới cuộn.
2. Bấm lại cùng một mục sau khi đã tự cuộn đi chỗ khác: vẫn phải cuộn lại.
3. Đổi `eventId` khi màn đang mở: đánh dấu cũ không được dính sang hồ sơ mới.
4. Đánh "Không đạt" cả 8 mục rồi ghi thêm: tổng vượt 300 ký tự thì nút trả lại bị khoá; bỏ bớt tick thì gửi được (riêng 8 lý do ghép lại là 282 ký tự, chưa vượt).
5. Hồ sơ không có sơ đồ hoặc không có `organizerForm`: "Sức chứa" mở Hạng vé, "Tài khoản nhận tiền" vẫn có phần đích ghi "Không có".

Cả 5 đều có test ở Task 1.

---

### Task 1: Checklist thủ công ở giao diện

**Files:**
- Modify: `frontend/src/pages/Admin/components/ReviewParts.jsx`
- Modify: `frontend/src/pages/Admin/components/EventPreview.jsx`
- Test: `frontend/src/pages/Admin/components/EventPreview.test.jsx`

**Interfaces:**
- Consumes: khối `review` của API: `duplicateEvents`, `detail`, `organizerStats`, `previousRejection` (không dùng `checklist`).
- Produces (`ReviewParts.jsx`):
  - `REVIEW_ITEMS: {key, label, anchor, reason}[]`, đúng thứ tự dưới đây. `reason` giữ nguyên chữ của `REJECT_REASONS` hiện có; hằng này thay `REJECT_REASONS`.

    | key | label | anchor |
    |---|---|---|
    | media | Poster & banner | ho-so-media |
    | description | Mô tả sự kiện | ho-so-mo-ta |
    | schedule | Thời gian & suất diễn | ho-so-suat-dien |
    | pricing | Giá vé | ho-so-hang-ve |
    | capacity | Sức chứa & sơ đồ | ho-so-so-do (`detail.map` null thì ho-so-hang-ve) |
    | bank | Tài khoản nhận tiền của BTC | ho-so-nhan-tien |
    | terms | Điều khoản | ho-so-dieu-khoan |
    | duplicate | Trùng sự kiện khác | ho-so-trung |

  - `marks: Record<key, 'pass' | 'fail'>`; không có khoá nghĩa là chưa đánh.
  - `Checklist({ marks, onMark(key, value), onOpen(key), canMark })`
  - `ApproveWarnDialog({ failed, unchecked, busy, onConfirm, onClose })`: hai mảng phần tử `REVIEW_ITEMS`
  - `RejectDialog({ marks, busy, onConfirm, onClose })`
  - `DetailTab({ d, prices, duplicates, focus })`: `focus` là anchor đang được làm nổi, hoặc null

- [ ] **Step 0: Sao lưu file gốc** (cho cả Task 1 và 2) vào thư mục `orig/` trong scratchpad, giữ cấu trúc thư mục: ba file ở trên, `backend/app/services/review_desk.py`, `backend/tests/test_review_desk.py`, `docs/FRONTEND_FEATURES_GUIDE.md`.

- [ ] **Step 1: Sửa test trước.** Bỏ `checklist` khỏi fixture `REVIEW`. Nút đánh dấu có tên `` `Đạt: ${label}` `` và `` `Không đạt: ${label}` ``. Giữ nguyên các test không liên quan checklist. Thay/thêm:
  - `manual checklist starts unmarked`: region "Kiểm tra hồ sơ" có "Đã kiểm tra 0/8", 16 nút đánh dấu đều `aria-pressed="false"`; không còn chữ "Kiểm tra tự động".
  - `mark toggles and counts; opening an item does not mark it`: bấm "Đạt: Giá vé" → pressed, "1/8"; bấm lại → "0/8"; bấm tên "Giá vé" → vẫn "0/8".
  - `approve with nothing marked asks to confirm`: dialog "Xác nhận duyệt dù chưa đạt hết" chứa "Còn 8 mục chưa xác nhận đạt", `onReview` chưa được gọi; bấm "Vẫn duyệt" → `('approve', '')`.
  - `confirm dialog separates failed from unchecked`: đánh "Không đạt: Điều khoản" → nhóm "Không đạt" chứa "Điều khoản", nhóm "Chưa kiểm tra" chứa "Giá vé".
  - `all 8 marked Đạt approves directly`: `onReview` được gọi `('approve', '')`, không có dialog.
  - `reject pre-ticks only items marked Không đạt`: đánh Không đạt `Poster & banner` và `Trùng sự kiện khác`, đánh Đạt `Mô tả sự kiện`; chỉ hai checkbox đầu được tick; gõ "Bổ sung ngay" → `('reject', 'Thiếu poster hoặc banner; Trùng với sự kiện đã có trên sàn; Bổ sung ngay')`.
  - `eight failed plus a note over 300 chars locks reject until one is unticked`: đánh Không đạt cả 8; gõ ghi chú dài `301 - REVIEW_ITEMS.map((x) => x.reason).join('; ').length - 2` ký tự (tổng đúng 301) → nút "Xác nhận trả lại" disabled; bỏ tick một lý do → enabled.
  - `clicking an item switches tab and scrolls to its block, every time`: `vi.spyOn(Element.prototype, 'scrollIntoView')` (restore sau test; `src/test/setup.js` đã có bản giả); sang tab "Xem như khán giả", bấm "Điều khoản" → tab "Hồ sơ chi tiết" `aria-selected="true"`, spy chạy trên `#ho-so-dieu-khoan`, phần tử có `data-focus="true"`; bấm lần nữa → spy được gọi 2 lần.
  - `capacity falls back to tiers without a map, bank block exists without organizerForm`: fixture có `map: null`, không có `organizerForm`; bấm "Sức chứa & sơ đồ" → `#ho-so-hang-ve` được focus; bấm "Tài khoản nhận tiền của BTC" → `#ho-so-nhan-tien` chứa "Không có".
  - `duplicates are listed in the dossier, empty state otherwise`: `#ho-so-trung` có link "Show Trùng" `href="/quan-tri?xem=9"`, `target="_blank"`; với `duplicateEvents: []` có chữ "Không tìm thấy theo tên + địa điểm + giờ".
  - `schedule block holds sale open and close`: `#ho-so-suat-dien` chứa "Bắt đầu bán vé" và "Đóng bán vé".
  - `non-pending event has item links but no mark buttons`: `phase: 'on-sale'` → không có nút "Đạt: Giá vé", không có "Đã kiểm tra"; nút tên "Giá vé" vẫn có.
  - `marks reset when eventId changes`: render một component test giữ `eventId` trong state và có nút đổi sang 46 (thêm route fake `/admin/events/46`); đánh 1 mục, đổi → "0/8".
  - Test BTC bị khoá: giữ phần nút duyệt disabled, lý do khoá và note lý do cũ; bỏ phần kiểm icon và link trong region cũ.

- [ ] **Step 2: Chạy test, phải fail**

Run (trong `frontend`): `npx vitest run src/pages/Admin/components/EventPreview.test.jsx`
Expected: FAIL (không tìm thấy region "Kiểm tra hồ sơ").

- [ ] **Step 3: Viết `ReviewParts.jsx` theo Interfaces.**
  - `Checklist`: `section aria-label="Kiểm tra hồ sơ"`, tiêu đề cùng chữ, dòng "Đã kiểm tra x/8" (đếm cả Đạt và Không đạt). Tên mục là `button`. Nút đánh dấu có `aria-pressed` và `aria-label`, cao tối thiểu `h-9`. `canMark=false` thì ẩn nút và dòng đếm.
  - `ApproveWarnDialog`: `aria-label` "Xác nhận duyệt dù chưa đạt hết"; nhóm rỗng thì không hiện.
  - `RejectDialog`: tick sẵn mục `marks[key] === 'fail'`; nhãn phụ "· đang ✗" đổi thành "· Không đạt".
  - `DetailTab`: `Block` nhận `id`; khối có `id === focus` thì thêm `data-focus="true"` và `ring-2 ring-accent`; mọi khối đích có `scroll-mt-4`. Khối "Hình ảnh" = ho-so-media. Chuyển hai dòng bán vé từ "Thông tin chung" sang khối "Suất diễn". "Sơ đồ chỗ" hiện thêm "Tổng phát hành: N vé" (test cũ `Tổng phát hành: 85 vé` dùng fixture không sơ đồ nên vẫn chỉ khớp một chỗ). Khối nhận tiền luôn hiện, thiếu `organizerForm` thì ghi "Không có". Thêm khối "Sự kiện có thể trùng" (`ho-so-trung`) dùng lại danh sách link cũ kèm "đã duyệt" / "chờ duyệt".

- [ ] **Step 4: Nối trong `EventPreview.jsx`.**
  - State đánh dấu gắn với hồ sơ: `{ id: eventId, values: {} }`; `id` khác `eventId` hiện tại thì coi là rỗng. Bấm lại nút đang chọn thì xoá khoá.
  - `failed` / `unchecked` tính từ `REVIEW_ITEMS` + `marks`; `approve()` mở dialog khi một trong hai không rỗng.
  - `onOpen(key)`: `setTab('detail')` và đặt `focus = { id: eventId, anchor, seq }`, `seq` tăng mỗi lần bấm. Effect chỉ phụ thuộc `focus` (React gom hai lần set nên khi effect chạy tab đã render), gọi `getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })`. Chuyển tab bằng tay không làm tự cuộn lại. `focus.id` khác `eventId` thì bỏ qua.
  - `canMark = summary?.phase === 'pending'`.
  - Dòng nhắc dưới nút: `Còn {n} mục chưa đánh "Đạt" — duyệt sẽ có bước xác nhận.`
  - Sửa docstring: "kiểm tra tự động" → "checklist admin tự đánh".

- [ ] **Step 5: Chạy lại test**

Run: `npx vitest run src/pages/Admin`
Expected: PASS toàn bộ.

---

### Task 2: Bỏ chấm điểm ở backend, cập nhật tài liệu, kiểm tra cuối

**Files:**
- Modify: `backend/app/services/review_desk.py`
- Modify: `docs/FRONTEND_FEATURES_GUIDE.md` (mục mô tả khối `review`, dòng 769–770)
- Test: `backend/tests/test_review_desk.py`

**Interfaces:**
- Produces: `duplicate_events(db: Session, ev: Event) -> list[dict]` (phần tử `{id, title, status}`, tự đọc các suất đang active). `review_block` trả đúng 4 khoá: `organizerStats`, `duplicateEvents`, `previousRejection`, `detail`.

Biến môi trường cho mọi lệnh Python (PowerShell):
`$env:PATH = "C:\Program Files\PostgreSQL\18\bin;$env:PATH"; $env:PSYCOPG_IMPL='python'`

- [ ] **Step 1: Sửa test trước.**
  - `test_all_pass` đổi tên `test_review_block_shape`: `assert set(rv) == {"organizerStats", "duplicateEvents", "previousRejection", "detail"}`; giữ các assert còn lại (dups rỗng, previousRejection None, locked False, giá 200000).
  - Xoá `item()`, `test_media_description_terms_bank`, mọi test chỉ kiểm trạng thái mô tả/ảnh nằm trước `test_description_strips_html`, `test_description_strips_html`, `test_schedule_rules`, `test_pricing_rules`, `test_capacity_no_map_and_map_mismatch`.
  - Test trùng: chỉ giữ assert `duplicateEvents` (có `b`; sau khi `b` thành `rejected` thì `== []`).
  - `test_capacity_with_map_counts_seated_zone_once` đổi tên `test_detail_map_counts_seated_zone_once`: giữ `(d["standing"], d["seats"]) == (50, 10)`, bỏ assert `capacity`.
  - Giữ nguyên test thống kê BTC và lần trả lại trước. Bỏ import không còn dùng; sửa docstring đầu file.

- [ ] **Step 2: Chạy test, phải fail**

Run (trong `backend`): `.venv/Scripts/python.exe -m pytest tests/test_review_desk.py -q`
Expected: FAIL ở `test_review_block_shape` (còn khoá `checklist`).

- [ ] **Step 3: Sửa `review_desk.py`.** Tách khối "8. trùng lặp" (giữ nguyên điều kiện lọc) thành `duplicate_events`. Xoá `checklist`, `_item`, `_fmt`, `description_length`, `TAG_RE`, các hằng `DESC_*` / `CLOSE_*` và import thừa. Giữ `REASON_SEP`. Viết lại docstring module.

- [ ] **Step 4: Chạy test**

Run: `.venv/Scripts/python.exe -m pytest tests/test_review_desk.py tests/test_api_admin_preview.py -q`
Expected: PASS.

- [ ] **Step 5: Cập nhật `FRONTEND_FEATURES_GUIDE.md`:** bỏ `checklist` khỏi hợp đồng API; mô tả checklist thủ công, mục nào mở phần nào, quy tắc duyệt/trả lại, đánh dấu không lưu.

- [ ] **Step 6: Kiểm tra toàn bộ**
  - `frontend`: `npm test` và `npm run build` → PASS.
  - `backend`: `.venv/Scripts/python.exe -m pytest -q` → PASS. Test fail không do thay đổi này thì ghi lại kèm output, không sửa.
  - Tìm `checklist|description_length|REJECT_REASONS|Kiểm tra tự động` trong `frontend/src`, `backend/app`, `backend/tests`: chỉ còn assert phủ định và tên component `Checklist`.
  - So từng file với bản trong `orig/`, không có thay đổi ngoài phạm vi.
  - Trên web đang chạy (khởi động lại nếu API không tự nạp code): mở một hồ sơ chờ duyệt bằng admin, bấm đủ 8 mục, thử cả bề rộng điện thoại. Cần đăng nhập thì người dùng tự đăng nhập. Không bấm duyệt/trả lại trên dữ liệu đang có khi chưa được đồng ý.
