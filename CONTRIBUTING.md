# Hướng dẫn làm việc nhóm với Git & GitHub

Tài liệu cho cả 4 thành viên. Mọi người đọc hết **một lần** trước khi bắt đầu.

---

## 1. Nguyên tắc vàng

1. **Không ai push thẳng lên `main`.** Mỗi người làm trên nhánh riêng, xong thì tạo **Pull Request (PR)** để trưởng nhóm merge. Ngoại lệ duy nhất: trưởng nhóm push nền móng ban đầu.
2. **Chỉ sửa file mình phụ trách** (xem bảng ở [README](README.md)).
3. File dùng chung `src/App.jsx`: chỉ **dán thêm dòng ngay dưới dòng đánh dấu của mình** (`// ── [NGƯỜI X] …`). Không sửa, không xoá, không đổi thứ tự dòng của người khác. Nhờ vậy 3 nhánh merge vào nhau **không bị xung đột**.
4. **`npm run build` phải chạy thành công trước khi push.**
5. **Mỗi commit làm một việc**, message viết theo quy ước ở mục 4.

---

## 2. Cài đặt lần đầu (mỗi người làm 1 lần)

### 2.1. Cài phần mềm
- **Git:** <https://git-scm.com/downloads>, cài với tuỳ chọn mặc định.
- **Node.js LTS (≥ 20):** <https://nodejs.org>
- **VS Code** (khuyên dùng).

Kiểm tra bằng cách mở Terminal (trong VS Code bấm `` Ctrl + ` ``):
```bash
git --version
node -v
```

### 2.2. Khai báo tên & email cho Git
```bash
git config --global user.name "Nguyễn Văn A"
git config --global user.email "email-dang-ky-github@gmail.com"
```
> ⚠️ Email phải **trùng với email tài khoản GitHub**. Nếu không, commit vẫn lên repo nhưng **không được tính** vào trang cá nhân của bạn (ô xanh contributions).

### 2.3. Nhận lời mời vào repo
Trưởng nhóm gửi lời mời. Bạn mở email hoặc <https://github.com/notifications>, bấm **Accept invitation**.

### 2.4. Clone repo về máy
> 💡 Nên đặt repo ở thư mục **ngoài OneDrive/Google Drive** (ví dụ `D:\code`), vì đồng bộ `node_modules` rất chậm và dễ lỗi.

```bash
cd D:/code
git clone https://github.com/<TAI-KHOAN-TRUONG-NHOM>/ticketnhip.git
cd ticketnhip
npm install
npm run dev
```
Lần đầu push, Git sẽ mở trình duyệt để bạn đăng nhập GitHub. Cứ đăng nhập bình thường là xong.

---

## 3. Quy trình mỗi lần làm việc

```bash
# ① Cập nhật main mới nhất
git switch main
git pull

# ② Tạo nhánh của mình (chỉ lần đầu; các lần sau dùng: git switch <tên-nhánh>)
git switch -c feat/ten-nhanh

# ③ Code… rồi xem đã thay đổi những gì
git status

# ④ Chọn file cho commit và commit (lặp lại cho từng commit nhỏ)
git add src/components/sections/TenFile.jsx
git commit -m "feat(phan): mô tả ngắn gọn"

# ⑤ Kiểm tra build
npm run build

# ⑥ Đẩy nhánh lên GitHub
git push -u origin feat/ten-nhanh        # lần đầu
git push                                  # các lần sau
```

**⑦ Tạo Pull Request:** vào trang repo trên GitHub. Sẽ có thanh vàng **"Compare & pull request"**, bấm vào, ghi tiêu đề và mô tả, rồi bấm **Create pull request**.

**⑧ Sau khi trưởng nhóm merge:**
```bash
git switch main
git pull
git branch -d feat/ten-nhanh     # xoá nhánh cũ ở máy
```

---

## 4. Quy ước commit message

```
<loại>(<phạm vi>): <mô tả ngắn, tiếng Việt, ≤ 72 ký tự>
```

| Loại | Dùng khi | Ví dụ |
|---|---|---|
| `feat` | Thêm tính năng / giao diện mới | `feat(hero): slider banner trang chủ` |
| `fix` | Sửa lỗi | `fix(header): menu mobile không đóng khi bấm Esc` |
| `style` | Chỉnh CSS, màu, khoảng cách (không đổi logic) | `style(card): tăng bóng đổ khi hover` |
| `refactor` | Sắp xếp lại code, không đổi chức năng | `refactor(ui): tách IconButton khỏi Header` |
| `docs` | Tài liệu, README | `docs: thêm hướng dẫn chạy dự án` |
| `chore` | Cấu hình, thư viện, việc lặt vặt | `chore: thêm swiper vào dependencies` |

✅ Nên: `feat(blog): lọc bài viết theo chuyên mục`
❌ Tránh: `update`, `sửa`, `abc`, `final`, `final2`

---

## 5. Bị xung đột (conflict) thì làm sao?

Nếu GitHub báo **"This branch has conflicts"**:
```bash
git switch feat/ten-nhanh
git pull origin main
```
VS Code sẽ tô màu chỗ xung đột:
```
<<<<<<< HEAD
dòng của bạn
=======
dòng của người khác
>>>>>>> main
```
Với `App.jsx`, bấm **"Accept Both Changes"** (giữ cả hai), rồi xoá dòng trùng nếu có. Sau đó:
```bash
npm run build
git add src/App.jsx
git commit -m "fix: giải quyết xung đột với main"
git push
```

---

## 6. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `Author identity unknown` | Làm lại mục 2.2 |
| `! [rejected] … (fetch first)` khi push | Chạy `git pull` rồi `git push` lại |
| `Permission denied` / `403` khi push | Chưa nhận lời mời (mục 2.3) hoặc đăng nhập nhầm tài khoản |
| Lỡ `git add` nhầm file | `git restore --staged <file>` |
| Commit sai message (**chưa push**) | `git commit --amend -m "message mới"` |
| Lỡ sửa nhầm file của người khác | `git restore <file>` (trả file về như cũ) |
| Trang trắng, console báo `Invalid hook call` | Tắt `npm run dev`, chạy `npx vite --force` |
| Sau `git pull` code báo thiếu thư viện | Chạy lại `npm install` |
