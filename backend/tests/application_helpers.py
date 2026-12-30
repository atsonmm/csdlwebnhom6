"""Hồ sơ đăng ký Ban tổ chức dùng chung cho test"""
from sqlalchemy import select

from app.models.users import Organizer, User

COMPANY = {
    "kind": "company", "orgName": "  Công ty   ABC ", "taxCode": "0101234567", "category": "nhac-song",
    "description": "Chuyên tổ chức hoà nhạc và liveshow tại Hà Nội.", "website": "https://abc.vn", "logoUrl": None,
    "contactName": "Nguyễn Văn An", "contactTitle": "Giám đốc", "phone": "+84 912 345 678", "email": "LienHe@abc.vn",
    "provinceCode": 1, "address": "1 Tràng Tiền, Hoàn Kiếm",
    "payout": {"bankName": "BIDV", "accountNumber": "1234567890", "accountHolder": "CONG TY ABC", "branch": ""},
    "acceptTerms": True,
}
PERSON = COMPANY | {"kind": "individual", "orgName": "An Nguyễn Live", "taxCode": "",
                    "payout": COMPANY["payout"] | {"accountHolder": "NGUYEN VAN AN"}}


def become_organizer(client, db, name: str = "BTC Thử") -> dict:
    """Biến tài khoản đang đăng nhập thành Ban tổ chức (như sau khi Admin duyệt) → JSON người dùng"""
    me = client.get("/api/auth/me").json()["user"]
    db.add(Organizer(user_id=me["id"], org_name=name, phone="0912345678", description=""))
    db.scalar(select(User).where(User.id == me["id"])).role = "organizer"
    db.commit()
    return client.get("/api/auth/me").json()["user"]
