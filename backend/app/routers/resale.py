"""API chợ vé bán lại (migration 0016) — khách đăng bán vé của mình, khách khác mua lại với vé mã mới.
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/resale_controller.py"""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.controllers import resale_controller as ctrl
from app.middlewares.auth import require_user
from app.middlewares.ratelimit import LoginLimiter, get_login_limiter
from app.models.users import User
from app.schemas.organizer import PayoutAccountIn
from app.schemas.resale import HoldIn, ListingIn, PriceIn, ResaleWithdrawalIn

router = APIRouter(prefix="/resale", tags=["Bán lại vé"])


@router.get("/events")
def events(db: Session = Depends(get_db)) -> dict:
    """Mọi sự kiện đang có vé bán lại (công khai): số vé, giá thấp nhất, suất gần nhất có vé"""
    return ctrl.events(db)


@router.get("/mine")
def mine(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Vé có thể bán lại, các tin của tôi, tổng tiền đã nhận"""
    return ctrl.mine(user, db)


@router.post("/listings", status_code=201)
def create(body: ListingIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Đăng bán {ticketCodes, price, allowPartial}: vé của mình, cùng suất + hạng, giá ≤ giá gốc"""
    return ctrl.create(body, user, db)


@router.patch("/listings/{listing_id}")
def update_price(listing_id: str, body: PriceIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Đổi giá tin đang bán {price} (chỉ người bán): giá ≤ giá gốc; 409 khi đang có người giữ chỗ mua"""
    return ctrl.update_price(listing_id, body, user, db)


@router.delete("/listings/{listing_id}")
def cancel(listing_id: str, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Gỡ tin (chỉ người bán); vé chưa bán được mở khoá"""
    return ctrl.cancel(listing_id, user, db)


@router.post("/listings/{listing_id}/buy", status_code=410)
def buy(listing_id: str, user: User = Depends(require_user)) -> dict:
    """Đã bỏ mua một bước: dùng /hold rồi /orders/{id}/confirm (giống luồng đặt vé thường)"""
    raise HTTPException(410, f"Dùng luồng giữ chỗ: POST /resale/listings/{listing_id}/hold")


@router.post("/listings/{listing_id}/hold", status_code=201)
def hold(listing_id: str, body: HoldIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Giữ chỗ mua lại {qty? | seatIds?, price?}: đơn 'pending' kind 'resale' hạn 15 phút, rồi thanh toán bằng /orders/{id}/confirm"""
    return ctrl.hold(listing_id, body, user, db)


@router.get("/earnings")
def earnings(user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Tiền bán lại (escrow): số dư giữ / rút được / đã rút, sổ từng đơn mua lại, các yêu cầu rút"""
    return ctrl.earnings(user, db)


@router.put("/payout")
def save_payout(body: PayoutAccountIn, tasks: BackgroundTasks, user: User = Depends(require_user), db: Session = Depends(get_db),
                limiter: LoginLimiter = Depends(get_login_limiter)) -> dict:
    """Lưu / đổi tài khoản nhận tiền bán lại {bankName, accountNumber, accountHolder, password}. 409 nếu đang có yêu cầu rút chờ xử lý. Gọi lần đầu không kèm `code` → 202, gửi mã 6 số qua email; gọi lại kèm `code` mới lưu."""
    return ctrl.save_payout(body, user, db, tasks, limiter)


@router.post("/withdrawals", status_code=201)
def request_withdrawal(body: ResaleWithdrawalIn, user: User = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    """Yêu cầu rút tiền bán lại {amount} về tài khoản đã lưu (PUT /resale/payout): tối thiểu 50.000 ₫, không quá số dư rút được. Gọi lần đầu không kèm `code` → 202, gửi mã 6 số qua email; gọi lại kèm `code` mới thực hiện."""
    return ctrl.request_withdrawal(body, user, db)
