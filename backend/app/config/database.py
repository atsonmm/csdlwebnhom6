"""Kết nối PostgreSQL qua SQLAlchemy (đồng bộ)"""
from collections.abc import Iterator

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config.settings import settings


class Base(DeclarativeBase):
    pass


# Chỉ cho máy chủ web (script nạp dữ liệu, migration được chạy lâu): câu lệnh treo hoặc chờ khoá quá lâu thì PostgreSQL tự huỷ,
# nếu không vài request kẹt sẽ giữ hết kết nối của mọi khách khác
WEB_TIMEOUTS = "-c statement_timeout=15000 -c lock_timeout=8000 -c idle_in_transaction_session_timeout=60000"


def make_engine(url: str, options: str = "") -> Engine:
    # echo=True khi phát triển: in câu SQL thật ra log để trình bày
    # connect_timeout: PostgreSQL chưa bật thì báo lỗi sau vài giây thay vì treo mãi
    return create_engine(url, echo=settings.env == "dev", pool_pre_ping=True,
                         pool_size=5, max_overflow=settings.max_active_requests, connect_args={"connect_timeout": 3} | ({"options": options} if options else {}))  # rỗng: giữ options có sẵn trong URL


engine = make_engine(settings.database_url, WEB_TIMEOUTS)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
