# Máy ảo BACKEND — FastAPI + Alembic (Python 3.14). Build: docker build -t ticketnhip-backend ./backend
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app/backend

# Cài thư viện trước (tận dụng cache khi chỉ đổi mã nguồn)
COPY requirements.txt .
# Cài xong thì gỡ pip: lúc chạy không cần, và pip kèm theo bản setuptools cũ có lỗ hổng (CVE-2025-47273)
RUN pip install -r requirements.txt && pip uninstall -y pip

COPY . .

# Chạy bằng người dùng thường, không dùng root
# /data/uploads: ảnh sự kiện do BTC upload (gắn volume uploads-data ở docker-compose.yml)
RUN useradd --create-home --uid 10001 app && mkdir -p /data/uploads && chown -R app:app /app /data
USER app

EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4).status == 200 else 1)"

ENTRYPOINT ["sh", "docker-entrypoint.sh"]
