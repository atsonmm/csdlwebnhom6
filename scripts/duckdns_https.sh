#!/bin/sh
# Trỏ tên miền DuckDNS về máy ảo frontend, lấy chứng chỉ Let's Encrypt và bật HTTPS. Chạy trên VM-FE, ở thư mục gốc dự án:
#   sh scripts/duckdns_https.sh <IP của VM-FE>            # lấy chứng chỉ thật
#   STAGING=1 sh scripts/duckdns_https.sh <IP của VM-FE>  # chạy thử trước: chứng chỉ giả, không tính vào hạn mức
# Cần trong .env: HTTPS_DOMAIN=ten.duckdns.org và DUCKDNS_TOKEN=... (không dán token vào dòng lệnh hay khung chat).
# Xác minh bằng bản ghi TXT (DNS-01) nên không phải mở cổng ra Internet, máy ảo IP nội bộ vẫn lấy được chứng chỉ.
set -eu

env_value() { sed -n "s/^$1=//p" .env | tail -n 1 | sed 's/[[:space:]]*#.*$//; s/[[:space:]]*$//' | tr -d '\r"'; }

[ -f .env ] || { echo "Không thấy .env: hãy chạy ở thư mục gốc dự án" >&2; exit 1; }
IP="${1:-}"
DOMAIN="$(env_value HTTPS_DOMAIN)"
TOKEN="$(env_value DUCKDNS_TOKEN)"
case "$DOMAIN" in *.duckdns.org) ;; *) echo "HTTPS_DOMAIN trong .env phải có dạng ten.duckdns.org" >&2; exit 1 ;; esac
[ -n "$TOKEN" ] || { echo "Chưa điền DUCKDNS_TOKEN trong .env" >&2; exit 1; }
echo "$IP" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}$' || { echo "Thiếu hoặc sai IP. Ví dụ: sh scripts/duckdns_https.sh 192.168.56.13" >&2; exit 1; }

echo "1/3 Trỏ $DOMAIN về $IP"
# URL đưa qua stdin để token không hiện trong danh sách tiến trình
ANSWER="$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip=%s"\n' "${DOMAIN%.duckdns.org}" "$TOKEN" "$IP" | curl -fsS --config -)"
[ "$ANSWER" = "OK" ] || { echo "DuckDNS từ chối: kiểm lại tên miền và token" >&2; exit 1; }

echo "2/3 Lấy chứng chỉ (khoảng 1-2 phút)"
SERVER=letsencrypt
[ "${STAGING:-0}" = "1" ] && SERVER=letsencrypt_test
docker compose --profile https up -d --no-deps acme
acme() { docker compose --profile https exec -T acme acme.sh "$@"; }
# Từ bản thử sang bản thật thì phải lấy lại, dù chứng chỉ thử còn hạn
FORCE=""
[ "$(docker compose --profile https exec -T acme cat /certs/server.txt 2>/dev/null || true)" = "$SERVER" ] || FORCE="--force"
rc=0
acme --issue --dns dns_duckdns -d "$DOMAIN" --keylength ec-256 --server "$SERVER" $FORCE || rc=$?
[ "$rc" = 0 ] || [ "$rc" = 2 ] || { echo "Không lấy được chứng chỉ (mã $rc), xem lỗi ở trên" >&2; exit 1; }  # 2 = chứng chỉ cũ còn hạn
acme --install-cert --ecc -d "$DOMAIN" --key-file /certs/key.pem --fullchain-file /certs/fullchain.pem
docker compose --profile https exec -T acme sh -c "echo $SERVER > /certs/server.txt"

echo "3/3 Bật HTTPS ở nginx"
docker compose up -d --no-deps frontend
docker compose restart --no-deps frontend
echo "Xong. Mở https://$DOMAIN"
echo "Nhớ đặt trên VM-BE: PUBLIC_URL=https://$DOMAIN và COOKIE_SECURE=true, rồi chạy lại backend."
