"""Webhook SePay: báo có tiền vào tài khoản. Router chỉ khai báo đường dẫn + quyền"""
from fastapi import APIRouter, BackgroundTasks, Depends, Header
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.controllers import payments_controller as ctrl
from app.schemas.payments import SepayIn
from app.services import payments

router = APIRouter(prefix="/payments", tags=["Thanh toán"])


def sepay_key(authorization: str | None = Header(default=None)) -> None:
    payments.check_key(authorization)


@router.post("/sepay", dependencies=[Depends(sepay_key)])
def sepay(body: SepayIn, tasks: BackgroundTasks, db: Session = Depends(get_db)) -> dict:
    """SePay gọi khi tài khoản có biến động, kèm "Authorization: Apikey <khoá>". Gửi lại cùng giao dịch không xử lý hai lần."""
    return ctrl.sepay(body, db, tasks)
