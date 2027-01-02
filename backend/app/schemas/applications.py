"""Body request của hồ sơ đăng ký Ban tổ chức: nhận mọi kiểu rồi tự kiểm tra để câu báo lỗi luôn là tiếng Việt"""
from typing import Any

from pydantic import BaseModel


class ApplicationIn(BaseModel):
    kind: Any = ""  # individual | company
    orgName: Any = ""
    taxCode: Any = ""  # bắt buộc với company
    category: Any = ""
    description: Any = ""
    website: Any = ""
    logoUrl: Any = None  # ảnh đã tải lên bằng POST /organizer/upload?kind=logo
    contactName: Any = ""
    contactTitle: Any = ""
    phone: Any = ""
    email: Any = ""
    provinceCode: Any = None
    address: Any = ""
    payout: Any = None  # {bankName, accountNumber, accountHolder, branch}
    acceptTerms: Any = False


class DecideApplicationIn(BaseModel):
    decision: Any = ""  # approve | reject
    reason: Any = ""
    version: Any = None  # bản Admin đang xem; khách sửa sau đó thì phải xem lại
