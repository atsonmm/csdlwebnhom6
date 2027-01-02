"""API Quản trị sàn (giai đoạn 2): sổ đơn toàn sàn, Ban tổ chức, báo cáo, tra mã vé, xem trước / gỡ sự kiện, rút tiền.
Mọi route chỉ dành cho vai trò admin.
Router chỉ khai báo đường dẫn + quyền; xử lý nằm ở app/controllers/admin_controller.py"""
from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.orm import Session
from app.middlewares.auth import require_role
from app.config.database import get_db
from app.models.users import User
from app.controllers import admin_controller as ctrl
from app.schemas.organizer import CancelIn, DecideWithdrawalIn, LockIn, ReasonIn, ResolveMoneyIn

router = APIRouter(tags=["Quản trị sàn — vận hành"])
ADMIN = require_role("admin")


@router.get("/admin/orders")
def admin_orders(q: str = "", eventId: str = "", organizerId: str = "", status: str = "all",
                 day_from: str = Query("", alias="from"), to: str = "", page: str = "1", pageSize: str = "20",
                 _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Sổ đơn toàn sàn: cùng tham số với /organizer/orders, thêm organizerId; mỗi đơn kèm orgName (null = sàn tự bán)"""
    return ctrl.admin_orders(q, eventId, organizerId, status, day_from, to, page, pageSize, _admin, db)


@router.get("/admin/order-events")
def admin_order_events(organizerId: str = "", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Sổ đơn gom theo sự kiện: mỗi sự kiện có đơn một dòng (số đơn, vé, đã soát, doanh thu), sự kiện có đơn mới nhất trước"""
    return ctrl.admin_order_events(organizerId, _admin, db)


@router.get("/admin/organizers")
def admin_organizers(_admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Danh sách Ban tổ chức trên sàn"""
    return ctrl.admin_organizers(_admin, db)


@router.get("/admin/organizers/{organizer_id}/events")
def admin_organizer_events(organizer_id: str, _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Sự kiện của một Ban tổ chức (mọi trạng thái) kèm số vé, doanh thu, phase"""
    return ctrl.admin_organizer_events(organizer_id, _admin, db)


@router.get("/admin/reports")
def admin_reports(day_from: str = Query("", alias="from"), to: str = "", eventId: str = "", organizerId: str = "",
                  groupBy: str = "day", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Báo cáo toàn sàn: như /organizer/reports, thêm byOrganizer (sàn tự bán = organizerId null) và totals.platformRevenue, totals.resaleFee"""
    return ctrl.admin_reports(day_from, to, eventId, organizerId, groupBy, _admin, db)


@router.get("/admin/tickets/{code}")
def admin_ticket(code: str, _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Tra cứu mã vé (chỉ xem): vé + đơn + sự kiện, kể cả đơn đã hoàn"""
    return ctrl.admin_ticket(code, _admin, db)


@router.post("/admin/events/{event_id}/cancel")
def admin_cancel_event(event_id: str, tasks: BackgroundTasks, body: CancelIn | None = None, _admin: User = Depends(ADMIN),
                       db: Session = Depends(get_db)) -> dict:
    """Gỡ / huỷ sự kiện vi phạm: luôn huỷ mềm (không xoá), lý do 5–300 ký tự bắt buộc, hoàn mọi đơn đã trả"""
    return ctrl.admin_cancel_event(event_id, body, _admin, db, tasks)


@router.get("/admin/withdrawals")
def admin_withdrawals(status: str = "pending", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Yêu cầu rút tiền toàn sàn (status = pending | paid | rejected | all), kèm tên + số dư khả dụng của BTC"""
    return ctrl.admin_withdrawals(status, _admin, db)


@router.post("/admin/withdrawals/{withdrawal_id}/decide")
def admin_decide_withdrawal(withdrawal_id: str, body: DecideWithdrawalIn, tasks: BackgroundTasks, _admin: User = Depends(ADMIN),
                            db: Session = Depends(get_db)) -> dict:
    """Đánh dấu đã chuyển (paid) hoặc từ chối (rejected, cần lý do 3–300 ký tự); chỉ xử lý được yêu cầu đang chờ"""
    return ctrl.admin_decide_withdrawal(withdrawal_id, body, _admin, db, tasks)


@router.get("/admin/events/stale")
def admin_stale_events(days: str = "7", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Sự kiện đang mở bán nhưng không có đơn đã thanh toán trong `days` ngày (1–90, mặc định 7)"""
    return ctrl.admin_stale_events(days, _admin, db)


@router.get("/admin/events/{event_id}")
def admin_event_preview(event_id: str, _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Xem trước hồ sơ sự kiện ở MỌI trạng thái: event (cùng JSON trang khán giả, related rỗng), summary, organizer"""
    return ctrl.admin_event_preview(event_id, _admin, db)


@router.get("/admin/resale-withdrawals")
def admin_resale_withdrawals(status: str = "pending", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Yêu cầu rút tiền bán lại của người bán (khách) toàn sàn"""
    return ctrl.admin_resale_withdrawals(status, _admin, db)


@router.post("/admin/resale-withdrawals/{withdrawal_id}/decide")
def admin_decide_resale_withdrawal(withdrawal_id: str, body: DecideWithdrawalIn, tasks: BackgroundTasks, _admin: User = Depends(ADMIN),
                                   db: Session = Depends(get_db)) -> dict:
    """Đánh dấu đã chuyển / từ chối (kèm lý do) một yêu cầu rút tiền bán lại"""
    return ctrl.admin_decide_resale_withdrawal(withdrawal_id, body, _admin, db, tasks)


@router.get("/admin/refund-requests")
def admin_refund_requests(status: str = "pending", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Yêu cầu hoàn tiền đơn của khách: status = pending | paid | rejected | cancelled | all"""
    return ctrl.admin_refund_requests(status, _admin, db)


@router.post("/admin/refund-requests/{request_id}/decide")
def admin_decide_refund(request_id: str, body: DecideWithdrawalIn, tasks: BackgroundTasks, _admin: User = Depends(ADMIN),
                        db: Session = Depends(get_db)) -> dict:
    """paid: Admin đã chuyển khoản → đơn hoàn, vé hết hiệu lực, chỗ mở bán lại. rejected (kèm lý do): vé dùng lại được"""
    return ctrl.admin_decide_refund(request_id, body, _admin, db, tasks)


@router.get("/admin/bank-transactions")
def admin_bank_transactions(status: str = "open", page: str = "1", _admin: User = Depends(ADMIN),
                            db: Session = Depends(get_db)) -> dict:
    """Sổ tiền chuyển khoản: status = open (không ra vé, chưa xử lý) | done | matched | all; kèm openCount, openAmount"""
    return ctrl.admin_bank_transactions(status, page, _admin, db)


@router.post("/admin/bank-transactions/{transaction_id}/resolve")
def admin_resolve_money(transaction_id: str, body: ResolveMoneyIn, _admin: User = Depends(ADMIN),
                        db: Session = Depends(get_db)) -> dict:
    """Đánh dấu đã hoàn tiền (refunded) hoặc bỏ qua (ignored), ghi chú 3–300 ký tự. Không tự chuyển tiền; 409 nếu đã xử lý / đã ra vé"""
    return ctrl.admin_resolve_money(transaction_id, body, _admin, db)


@router.get("/admin/audit")
def admin_audit(action: str = "", page: str = "1", _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Nhật ký thao tác của Admin (mới trước, 20 dòng / trang), lọc theo loại thao tác"""
    return ctrl.admin_audit(action, page, _admin, db)


@router.get("/admin/users")
def admin_users(q: str = "", role: str = "", locked: str = "", page: str = "1", _admin: User = Depends(ADMIN),
                db: Session = Depends(get_db)) -> dict:
    """Danh sách tài khoản: tìm tên / email / SĐT, lọc vai trò và trạng thái khoá"""
    return ctrl.admin_users(q, role, locked, page, _admin, db)


@router.post("/admin/users/{user_id}/lock")
def admin_lock_user(user_id: str, body: LockIn, _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Khoá (locked=true, bắt buộc lý do 5–300 ký tự) hoặc mở khoá tài khoản; khoá thu hồi mọi phiên đăng nhập"""
    return ctrl.admin_lock_user(user_id, body, _admin, db)


@router.get("/admin/resale-listings")
def admin_resale_listings(flag: str = "low", status: str = "listed", _admin: User = Depends(ADMIN),
                          db: Session = Depends(get_db)) -> dict:
    """Tin bán lại toàn sàn; flag=low chỉ lấy tin giá < 50% giá gốc; mỗi tin kèm flags (low_price, new_seller)"""
    return ctrl.admin_resale_listings(flag, status, _admin, db)


@router.post("/admin/resale-listings/{listing_id}/remove")
def admin_remove_listing(listing_id: str, body: ReasonIn, _admin: User = Depends(ADMIN), db: Session = Depends(get_db)) -> dict:
    """Gỡ tin bán lại vi phạm (lý do 5–300 ký tự): vé mở khoá, người đang giữ chỗ được nhả"""
    return ctrl.admin_remove_listing(listing_id, body, _admin, db)
