"""API công khai: tỉnh / thành và phường / xã sau sáp nhập (ô chọn địa chỉ của wizard tạo sự kiện)"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.services import locations

router = APIRouter(tags=["Địa giới hành chính"])


@router.get("/locations/provinces")
def list_provinces(db: Session = Depends(get_db)) -> dict:
    """34 tỉnh / thành (từ 01/07/2025), sắp theo tên; shortName là tên lưu ở events.city"""
    return {"provinces": locations.provinces(db)}


@router.get("/locations/provinces/{code}/wards")
def list_wards(code: str, db: Session = Depends(get_db)) -> dict:
    """Phường / xã / đặc khu của một tỉnh, sắp theo tên"""
    return {"wards": locations.wards(db, code)}
