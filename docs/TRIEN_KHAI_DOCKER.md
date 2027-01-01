# Triển khai bằng Docker — 3 máy ảo (Frontend / Backend / CSDL + lưu trữ)

| Máy ảo | Dịch vụ compose | Image | Cổng | Ghi chú |
|---|---|---|---|---|
| **VM-DB** (CSDL + lưu trữ) | `db` | `postgres:18-alpine` | 5433 → 5432 | volume `db-data` (dữ liệu), thư mục `./.data/backups` (bản sao lưu) |
| **VM-BE** (Backend) | `backend` | build `backend/Dockerfile` (Python 3.14, FastAPI, uvicorn) | 8000 | khi khởi động: chờ CSDL → `alembic upgrade head` → nạp danh mục → uvicorn |
| **VM-FE** (Frontend) | `frontend` | build `frontend/Dockerfile` (Node 22 build → nginx 1.27) | 8080 → 80 | phục vụ React; `/api/*` chuyển sang `BACKEND_URL` (cùng nguồn → cookie phiên hoạt động) |

File liên quan: `docker-compose.yml`, `.env.example` (gốc), `backend/Dockerfile`, `backend/docker-entrypoint.sh`, `frontend/Dockerfile`, `frontend/nginx/`, `scripts/duckdns_https.sh`, `frontend/.env.example`.

## A. Chạy thử cả 3 dịch vụ trên một máy

```bash
cp .env.example .env          # rồi đổi POSTGRES_PASSWORD, ADMIN_PASSWORD
docker compose up -d --build
docker compose ps             # cả 3 "healthy"
# mở http://localhost:8080 — đăng nhập quản trị bằng ADMIN_EMAIL / ADMIN_PASSWORD trong .env
```

## B. Tách 3 máy ảo

Ví dụ IP: VM-DB `192.168.56.11`, VM-BE `192.168.56.12`, VM-FE `192.168.56.13`. Trên **mỗi** máy ảo:
1. Cài Docker Engine + Compose plugin.
2. Chép mã nguồn (hoặc `git clone`).
3. `cp .env.example .env`, sửa theo bảng dưới.

| Máy | Sửa trong `.env` | Lệnh chạy |
|---|---|---|
| VM-DB | `POSTGRES_PASSWORD`, `DB_PORT=5433` | `docker compose up -d db` |
| VM-BE | cùng `POSTGRES_*` như VM-DB; `DB_HOST=192.168.56.11`, `DB_HOST_PORT=5433`, `ADMIN_PASSWORD` | `docker compose up -d --build --no-deps backend` |
| VM-FE | `BACKEND_URL=http://192.168.56.12:8000` | `docker compose up -d --build --no-deps frontend` |

- `--no-deps`: chỉ chạy dịch vụ của máy đó. Compose không cố khởi động `db` hay `backend` trên máy hiện tại.
- Tường lửa:
  - VM-DB chỉ mở 5433 cho IP của VM-BE;
  - VM-BE chỉ mở 8000 cho IP của VM-FE;
  - người dùng chỉ truy cập VM-FE (cổng 8080, hoặc 80/443 qua reverse proxy).
- Giới hạn đăng nhập / gọi API tính theo IP mà nginx của VM-FE gửi sang (`X-Forwarded-For $remote_addr`). Hai điều kiện:
  - cổng 8000 của VM-BE chỉ mở cho VM-FE; mở rộng hơn thì client gọi thẳng và tự khai IP giả được;
  - nếu đặt thêm proxy HTTPS **trước** nginx này, khai báo `set_real_ip_from <IP proxy>;` và `real_ip_header X-Forwarded-For;`, nếu không mọi người dùng bị tính chung một IP.
- Mật khẩu CSDL dùng trong `DATABASE_URL`: nếu có ký tự đặc biệt (`@ : / ?`), phải mã hoá URL (vd. `@` → `%40`).
- Đặt `PUBLIC_URL` trên VM-BE đúng địa chỉ người dùng gõ, ví dụ `http://<IP máy frontend>:8080`. Để trống thì liên kết đặt lại mật khẩu lấy theo header `Host`, kẻ tấn công đổi được.
- Muốn "Quên mật khẩu" hoạt động thì đặt `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` trên VM-BE, cùng với `PUBLIC_URL`. Dùng Gmail thì phải bật xác minh 2 bước rồi tạo "mật khẩu ứng dụng". Các bước: mục H.
- Có HTTPS thì đặt `COOKIE_SECURE=true`. Chạy `http://IP` thì để `false`; nếu không, trình duyệt bỏ cookie phiên và mọi trang cần đăng nhập đều lỗi.

## C. Sao lưu / khôi phục trong Docker

Các lệnh chạy trên VM-DB. Bản sao lưu nằm ở `./.data/backups` của máy (volume `/backups` trong container).

```bash
# sao lưu
docker compose exec db sh -c 'pg_dump -Fc --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /backups/ticketnhip_$(date +%Y%m%d-%H%M).dump'
# khôi phục vào CSDL mới rồi đối chiếu số dòng (xem database/docs/sao-luu-khoi-phuc.md)
docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" ticketnhip_restore && pg_restore --no-owner --exit-on-error -U "$POSTGRES_USER" -d ticketnhip_restore /backups/<tên>.dump'
```

Cách khác: chạy `backend/scripts/backup_restore.py` từ một máy có Python, trỏ `--database-url` tới `192.168.56.11:5433`. Script này tự đếm và so số dòng.

## D. Kiểm tra nhanh

```bash
curl http://<VM-BE>:8000/api/health          # {"ok": true, ...}
curl http://<VM-FE>:8080/api/categories       # qua nginx → backend
docker compose logs -f backend                # xem migration + seed khi khởi động
docker compose exec backend python -m app.seed_images --apply    # gắn ảnh minh hoạ (một lần sau khi dựng; không chạy thì sự kiện mẫu hiện ô giữ chỗ)
docker compose exec backend python -m app.refresh_dates --apply  # sự kiện mẫu đã quá ngày thì dời về tương lai
python scripts/smoke_release.py --base-url http://<VM-FE>:8080   # kiểm cả chuỗi trang → nginx → API → CSDL (chỉ đọc)
curl -I http://<VM-FE>:8080/                  # phải có X-Frame-Options, X-Content-Type-Options, Referrer-Policy
```

## E. Sự cố đã gặp khi chạy thử (2026-11-08, Windows + Docker Desktop, Compose v5.6)

- `docker compose up --build` dừng với thông báo `additional privileges requested: pass "--allow=fs.read=C:\Users\…\OneDrive"`.
  - Nguyên nhân: Compose v5 build bằng `bake`, mà thư mục dự án nằm trong OneDrive.
  - Cách xử lý: build từng image (tên trùng tên compose dùng), rồi chạy compose không kèm `--build`:
    ```bash
    docker build -t ticketnhip-backend ./backend
    docker build -t ticketnhip-frontend ./frontend
    docker compose up -d
    ```
  - Trên máy ảo Linux (dự án không nằm trong OneDrive), `docker compose up -d --build` chạy bình thường.
- Kết quả chạy thử:
  - cả 3 container *healthy*;
  - backend tự chạy migration 0001 → 0008 và nạp danh mục;
  - qua nginx `:8080`: `/api/health` → `{"ok":true,"postgres":"18.6"}`, trang React mở đúng (kể cả đường dẫn sâu như `/ban-to-chuc`);
  - đăng nhập: cookie `tn_session` có `HttpOnly` và `SameSite=lax`, không có `Secure` (`COOKIE_SECURE=false`), và được gửi lại ở các request sau;
  - đăng ký → đặt vé → "Vé của tôi" → Admin tra mã vé → đăng xuất đều đúng.
- `docker compose down` giữ lại volume `ticketnhip_db-data`. Muốn xoá sạch dữ liệu thì dùng `docker compose down -v`.

## F. CI/CD (GitHub Actions)

File `.github/workflows/ci.yml`, ba bước **build → test → deploy**:

| Job | Chạy khi | Làm gì |
|---|---|---|
| `backend` | mọi push / Pull Request | PostgreSQL 18 thật; `alembic upgrade head` trên CSDL trống; `pytest`; kiểm tra `docs/openapi.json` còn khớp mã |
| `frontend` | mọi push / Pull Request | `npm ci`, `npm test` (Vitest), `npm run build`; `i18n:check` chỉ báo (còn khoá thiếu từ trước) |
| `docker` | sau khi `backend` và `frontend` đạt | `docker compose build backend frontend` — kiểm tra Dockerfile dựng được |
| `deploy` | chỉ khi push vào `main` **và** biến `DEPLOY_ENABLED = true` | SSH vào máy chủ, `git reset --hard origin/main`, `docker compose up -d --build`, rồi gọi `/api/health` để xác nhận API lên |

**Bật deploy** (làm một lần, sau khi máy chủ đã chạy được `docker compose` theo mục A hoặc B):

1. Trên máy chủ: clone repo vào một thư mục cố định, tạo `.env` ở thư mục gốc (xem `.env.example`), chạy thử `docker compose up -d`.
2. Tạo khoá SSH riêng cho CI (`ssh-keygen -t ed25519`), thêm khoá công khai vào `~/.ssh/authorized_keys` của máy chủ.
3. GitHub → Settings → *Secrets and variables* → *Actions*:
   - **Secrets**: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` (khoá riêng), `DEPLOY_PATH` (thư mục repo trên máy chủ).
   - **Variables**: `DEPLOY_ENABLED` = `true`.
   - Tạo *Environment* tên `production` (có thể bắt buộc người duyệt trước khi deploy).
4. Gộp một Pull Request vào `main`; job `deploy` chạy. Chụp màn hình lần chạy xanh làm **minh chứng một lần triển khai thành công**.

Chưa bật `DEPLOY_ENABLED` thì job `deploy` bị bỏ qua và pipeline vẫn xanh. Lưu ý: file workflow **chưa được chạy trên GitHub**; các lệnh trong job `backend` và `frontend` đã chạy tay thành công ở máy phát triển (pytest 1 020 test, Vitest 390 test, `npm run build`).

## G. Tên miền và HTTPS miễn phí bằng DuckDNS

Trạng thái (19/12/2026): cấu hình đã viết, **chưa chạy thử** với Docker và tên miền thật.

1. Vào https://www.duckdns.org, đăng nhập, tạo tên miền con (vd. `ten` → `ten.duckdns.org`). Trang đó hiện **token**: coi như mật khẩu, chỉ dán vào `.env`.
2. Trên VM-FE, sửa `.env`:
   ```
   HTTPS_DOMAIN=ten.duckdns.org
   DUCKDNS_TOKEN=<token>
   FRONTEND_PORT=80
   HTTPS_PORT=443
   ```
3. Chạy trên VM-FE (thay bằng IP của VM-FE). Bước thử dùng chứng chỉ giả, trình duyệt sẽ cảnh báo:
   ```bash
   docker compose build frontend
   STAGING=1 sh scripts/duckdns_https.sh 192.168.56.13   # chạy thử
   sh scripts/duckdns_https.sh 192.168.56.13             # chứng chỉ thật
   ```
4. Trên VM-BE, sửa `.env` rồi chạy `docker compose up -d --no-deps backend`:
   ```
   PUBLIC_URL=https://ten.duckdns.org
   COOKIE_SECURE=true
   ```
5. Kiểm tra và chụp ảnh làm minh chứng:
   ```bash
   curl -I http://ten.duckdns.org/     # 301, Location: https://ten.duckdns.org/
   curl -I https://ten.duckdns.org/    # 200, có Strict-Transport-Security
   ```
   Mở bằng trình duyệt: có ổ khoá, đăng nhập được, Console không báo mixed content.

Lưu ý:

- Dịch vụ `acme` phải luôn chạy để tự gia hạn (chứng chỉ sống 90 ngày). nginx nạp lại chứng chỉ mỗi 12 giờ.
- IP nội bộ (`192.168.…`) thì chỉ máy trong mạng đó mở được web. Muốn ai cũng vào được thì VM-FE cần IP công khai, mở cổng 80 và 443.
- Một số modem chặn tên miền trỏ về IP nội bộ. Khi đó đổi DNS của máy sang 1.1.1.1, hoặc thêm dòng `192.168.56.13 ten.duckdns.org` vào file hosts.
- Camera soát vé cần HTTPS khi mở từ điện thoại, nên có HTTPS thì mới quét QR bằng điện thoại được.

### Sửa web sau khi đã có tên miền

Tên miền không đổi khi sửa code. Sửa và thử ở máy cá nhân, đưa lên Git, rồi trên máy ảo tương ứng:

```bash
git pull
docker compose up -d --build --no-deps frontend   # VM-FE: sửa giao diện
docker compose up -d --build --no-deps backend    # VM-BE: sửa API; tự chạy migration mới
```

Sao lưu CSDL (mục C) trước khi cập nhật bản có migration. Web gián đoạn vài giây lúc container khởi động lại.

## H. Gửi email bằng Gmail

1. Tài khoản Gmail dùng để gửi (nên lập riêng cho nhóm): bật **Xác minh 2 bước**, rồi vào https://myaccount.google.com/apppasswords tạo **mật khẩu ứng dụng**. Google chỉ hiện 16 ký tự này một lần.
2. Trên VM-BE, sửa `.env` (KHÔNG commit, KHÔNG gửi qua chat):
   ```
   PUBLIC_URL=https://ten.duckdns.org
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=<địa chỉ Gmail>
   SMTP_PASSWORD=<16 ký tự, viết liền>
   ```
3. Nạp cấu hình mới rồi gửi email thử:
   ```bash
   docker compose up -d --build --no-deps backend
   docker compose exec backend python -m app.check_mail --to <email của bạn>
   ```
   Lệnh báo rõ biến nào còn thiếu hoặc vì sao gửi lỗi.
4. Trên web: **Đăng nhập → Quên mật khẩu?**, nhập email đã đăng ký, mở liên kết trong thư (hiệu lực 15 phút, dùng một lần).

Tài khoản chỉ có số điện thoại chưa nhận được liên kết (chưa có SMS).

Khi đã cấu hình SMTP, hệ thống còn tự gửi các email sau (`backend/app/services/notify.py`):

| Khi nào | Gửi cho ai |
|---|---|
| Đăng ký tài khoản, đổi / đặt lại mật khẩu | Chủ tài khoản |
| Thanh toán xong: vé kèm mã QR | Email nhận vé của đơn |
| Vé bán lại có người mua | Người bán |
| Huỷ sự kiện: lý do, số tiền hoàn | Từng đơn đã mua; Ban tổ chức nếu Quản trị gỡ |
| Duyệt / trả lại sự kiện | Ban tổ chức |
| Chuyển / từ chối yêu cầu rút tiền | Ban tổ chức hoặc người bán lại |

Email gửi nền sau khi giao dịch đã lưu; gửi lỗi chỉ ghi log, không ảnh hưởng đơn hàng và không tự gửi lại. Gmail giới hạn số thư mỗi ngày (khoảng 500).

## I. Đăng nhập bằng Google

1. Vào https://console.cloud.google.com, tạo một project (vd. `TicketNow`).
2. Mở **Google Auth Platform** (OAuth consent screen): nhập tên ứng dụng và email hỗ trợ, chọn đối tượng **External**. Bấm **Publish app** để mọi tài khoản Google đều đăng nhập được; để ở chế độ Testing thì chỉ các email trong danh sách thử dùng được.
3. **Clients → Create client → Web application**. Ở **Authorized JavaScript origins**, thêm đúng địa chỉ web (không có `/` ở cuối):
   - `https://ten.duckdns.org`
   - `http://localhost` và `http://localhost:<cổng>` nếu muốn thử trên máy cá nhân

   Không cần điền *Authorized redirect URIs*.
4. Chép **Client ID** vào `.env` trên VM-BE: `GOOGLE_CLIENT_ID=....apps.googleusercontent.com`. Client ID là thông tin công khai; **không dùng** client secret.
5. Sao lưu CSDL (mục C, vì có migration 0026), rồi `docker compose up -d --build --no-deps backend` và `docker compose up -d --build --no-deps frontend`. VM-BE phải ra được Internet để tải khoá công khai của Google.

Email Google trùng với tài khoản đã đăng ký bằng mật khẩu: web hỏi mật khẩu **một lần** để liên kết. Google báo `origin_mismatch` nghĩa là địa chỉ ở bước 3 chưa khớp (đổi xong có thể mất vài phút).

## J. Thanh toán chuyển khoản VietQR (tự xác nhận bằng SePay)

Khách quét QR, chuyển tiền thật vào tài khoản của nhóm; SePay báo về máy chủ và web tự sinh vé. Bản demo chỉ thu tối đa `PAY_AMOUNT` (mặc định 5.000 ₫) mỗi đơn dù giá vé cao hơn; sổ đơn và báo cáo doanh thu vẫn ghi theo giá vé.

1. Đăng ký https://my.sepay.vn và liên kết tài khoản ngân hàng nhận tiền. Có ngân hàng SePay chỉ nhận qua tài khoản ảo (VA), ví dụ **BIDV**: khi đó `BANK_ACCOUNT` phải là số VA. Điền số tài khoản chính thì tiền vẫn về nhưng SePay không báo, khách trả rồi mà không có vé.
2. Tạo một khoá ngẫu nhiên: `openssl rand -hex 24`.
3. Trên SePay, tạo webhook: sự kiện **tiền vào**, URL `https://ten.duckdns.org/api/payments/sepay`, chứng thực **API Key** = khoá ở bước 2, kiểu nội dung **application/json**.
4. Trên VM-BE, thêm vào `.env`:

   ```
   BANK_CODE=<mã ngân hàng đã liên kết SePay, vd. BIDV>
   BANK_ACCOUNT=<số tài khoản; BIDV: số VA của SePay>
   BANK_HOLDER=<TÊN CHỦ TÀI KHOẢN KHÔNG DẤU>
   PAY_AMOUNT=5000
   SEPAY_WEBHOOK_KEY=<khoá ở bước 2>
   ```
5. Sao lưu CSDL (mục C, vì có migration 0029), rồi build lại backend và frontend.
6. Kiểm tra backend đã nhận cấu hình, phải hiện `{'auto': True, 'maxAmount': 5000}`:

   ```bash
   docker compose exec backend python -c "from app.services import payments; print(payments.public_config())"
   ```

   Sửa `.env` sau này thì chạy `docker compose up -d --no-deps backend`; `docker compose restart` không đọc lại `.env`.

   `None`: thiếu `BANK_ACCOUNT` hoặc sai `BANK_CODE`. `'auto': False`: thiếu `SEPAY_WEBHOOK_KEY`.
7. Đặt thử một vé và chuyển 5.000 ₫. Vé phải tự hiện trong vài giây.

| Cấu hình | Kết quả |
|---|---|
| Trống `BANK_ACCOUNT` hoặc sai `BANK_CODE` | Thanh toán mô phỏng: khách bấm là có vé, **không** thu tiền |
| Có tài khoản, trống `SEPAY_WEBHOOK_KEY` | QR thật, nhưng khách tự bấm "Tôi đã chuyển khoản" là có vé (**không** kiểm tra tiền) |
| Có đủ | Chỉ sinh vé khi tiền về; ẩn và chặn thẻ, ví |

Tiền về mà không ra vé (thiếu tiền, đơn hết 15 phút, chuyển hai lần, sai nội dung) vẫn được ghi lại. Xem và đánh dấu đã hoàn ở **Quản trị → Tiền → Đối soát** (migration 0030); web không tự chuyển tiền, phải hoàn tay bằng app ngân hàng trước. Xem bằng SQL:

```sql
SELECT received_at, amount, order_id, status, content FROM bank_transactions WHERE status <> 'matched' AND resolution IS NULL ORDER BY id DESC;
```

Tên miền phải trỏ tới IP công khai thì SePay mới gọi được webhook. Chạy 3 laptop qua hotspot (`192.168.137.x`) thì tiền về nhưng vé không tự hiện.

Huỷ sự kiện chỉ đổi trạng thái trong hệ thống, không tự chuyển tiền lại cho khách.

## K. Ngày đông khách và khi bị tấn công

**Trước giờ mở bán:** Ban tổ chức đặt "Số người mua cùng lúc" của sự kiện (mặc định 50). Mọi người còn lại tự vào hàng chờ.

**Web đang chậm, tìm IP dội nhiều nhất** (máy frontend):

```bash
docker compose logs --since 5m frontend | grep -oE '[0-9]+(\.[0-9]+){3} - ' | sort | uniq -c | sort -rn | head
```

- Một vài IP: nginx đã tự trả 429. Muốn chặn hẳn thì vào Azure → Network security group của máy frontend → thêm luật *Deny* cho IP đó, số ưu tiên nhỏ hơn luật mở cổng 443.
- Hàng trăm IP (DDoS): giới hạn theo IP không đủ. Khi bảo vệ đồ án, tạm chỉ cho IP của phòng học vào cổng 80/443 bằng luật Azure. Lâu dài, mua tên miền riêng và đặt sau Cloudflare; `duckdns.org` không dùng được với Cloudflare vì nhóm không quản lý máy chủ tên miền. Khi đó phải cấu hình `real_ip` cho nginx, nếu không mọi khách bị tính chung một IP.
- Mức giới hạn nằm ở `frontend/nginx/00-limits.conf`. Cả lớp chung một Wi-Fi là một IP; nếu khách thật bị báo "thao tác quá nhanh" thì tăng `rate` rồi build lại frontend.
