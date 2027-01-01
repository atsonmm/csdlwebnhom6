# Máy ảo FRONTEND — build React/Vite rồi phục vụ bằng nginx; nginx chuyển /api sang máy ảo backend.
# Build: docker build -t ticketnhip-frontend ./frontend

# ---- giai đoạn 1: build
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- giai đoạn 2: phục vụ file tĩnh
FROM nginx:1.30-alpine
# Ảnh gốc ra chậm hơn bản vá của Alpine
RUN apk upgrade --no-cache
# Ảnh nginx tự thay ${BACKEND_URL} trong /etc/nginx/templates/*.template khi khởi động
COPY nginx/00-limits.conf /etc/nginx/conf.d/00-limits.conf
# 1024 kết nối mỗi tiến trình là quá ít khi có người cố giữ kết nối
RUN sed -i 's/worker_connections .*/worker_connections  8192;/; s/^worker_processes.*/&\nworker_rlimit_nofile 16384;/' /etc/nginx/nginx.conf
COPY nginx/app.inc.template /etc/nginx/templates/app.inc.template
COPY nginx/http.conf.template nginx/https.conf.template /etc/nginx/variants/
COPY nginx/15-https.sh /docker-entrypoint.d/15-https.sh
RUN chmod +x /docker-entrypoint.d/15-https.sh
COPY --from=build /app/dist /usr/share/nginx/html
ENV BACKEND_URL=http://backend:8000
EXPOSE 80 443
HEALTHCHECK --interval=15s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
