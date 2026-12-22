"""Đơn vị hành chính (migration 0010): danh sách cho ô chọn của wizard + kiểm tra mã khi tạo / sửa sự kiện"""
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.locations import Province, Ward

PROVINCE_NOT_FOUND = "Không tìm thấy tỉnh / thành phố"
BAD_PROVINCE = "Tỉnh / thành phố không hợp lệ"
WARD_NOT_IN_PROVINCE = "Phường / xã không thuộc tỉnh / thành đã chọn"


def provinces(db: Session) -> list[dict]:
    rows = db.scalars(select(Province).order_by(Province.name)).all()
    return [{"code": p.code, "name": p.name, "shortName": p.short_name} for p in rows]


def wards(db: Session, raw_code: str) -> list[dict]:
    code = int(raw_code) if re.fullmatch(r"[0-9]{1,5}", raw_code) else None
    if code is None or db.get(Province, code) is None:
        raise HTTPException(404, PROVINCE_NOT_FOUND)
    rows = db.scalars(select(Ward).where(Ward.province_code == code).order_by(Ward.name)).all()
    return [{"code": w.code, "name": w.name} for w in rows]


def _code(raw: Any) -> int | None:
    """Mã trong body JSON: số nguyên dương (hoặc chuỗi chữ số); khác → None"""
    if isinstance(raw, bool):
        return None
    if isinstance(raw, int):
        return raw if raw > 0 else None
    if isinstance(raw, str) and re.fullmatch(r"[0-9]{1,9}", raw):
        return int(raw)
    return None


def resolve(db: Session, province_raw: Any, ward_raw: Any) -> tuple[Province, Ward | None]:
    """provinceCode (+ wardCode tuỳ chọn) của form → (tỉnh, phường); sai → 400"""
    pcode = _code(province_raw)
    province = db.get(Province, pcode) if pcode is not None else None
    if province is None:
        raise HTTPException(400, BAD_PROVINCE)
    if ward_raw is None or ward_raw == "":
        return province, None
    wcode = _code(ward_raw)
    ward = db.get(Ward, wcode) if wcode is not None else None
    if ward is None or ward.province_code != province.code:
        raise HTTPException(400, WARD_NOT_IN_PROVINCE)
    return province, ward
