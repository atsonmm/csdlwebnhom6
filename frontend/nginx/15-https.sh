#!/bin/sh
# Chọn cấu hình nginx, chạy TRƯỚC bước thay biến (20-envsubst-on-templates.sh) của ảnh nginx.
# Chưa có chứng chỉ thì vẫn chạy HTTP: nginx không khởi động được nếu file chứng chỉ bị thiếu.
set -e
T="${TEMPLATE_DIR:-/etc/nginx}"
C="${CERT_DIR:-/etc/nginx/certs}"
if [ -n "$HTTPS_DOMAIN" ] && [ -s "$C/fullchain.pem" ] && [ -s "$C/key.pem" ]; then
  echo "[https] Bật HTTPS cho $HTTPS_DOMAIN"
  cp "$T/variants/https.conf.template" "$T/templates/default.conf.template"
  # Chứng chỉ được gia hạn khoảng 60 ngày một lần: nạp lại định kỳ để dùng bản mới
  (while sleep 43200; do nginx -s reload; done) >/dev/null 2>&1 &
else
  [ -z "$HTTPS_DOMAIN" ] || echo "[https] Chưa có chứng chỉ cho $HTTPS_DOMAIN, tạm chạy HTTP. Chạy scripts/duckdns_https.sh" >&2
  cp "$T/variants/http.conf.template" "$T/templates/default.conf.template"
fi
