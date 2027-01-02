"""Controller — xử lý request/response cho routers/admin.py: API Quản trị sàn (giai đoạn 2): sổ đơn toàn sàn, Ban tổ chức, báo cáo, tra mã vé, xem trước / gỡ sự kiện, rút tiền."""
from fastapi import BackgroundTasks
from sqlalchemy.orm import Session
from app.models.users import User
from app.middlewares.errors import not_found
from sqlalchemy import select
from app.models.catalog import Event
from app.services import admin_tools, bank_ledger, checkin, manage, notify, org_events, org_orders, org_reports, refunds, resale_payouts, withdrawals
from app.controllers.organizer_controller import parse_event_id
from app.schemas.organizer import CancelIn, DecideWithdrawalIn, LockIn, ReasonIn, ResolveMoneyIn
from app.services.org_orders import ID_RE


def admin_orders(q: str, eventId: str, organizerId: str, status: str, day_from: str, to: str, page: str, pageSize: str, _admin: User, db: Session) -> dict:
    # GET /admin/orders
    params = org_orders.parse_list_params(q=q, event_id=eventId, status=status, day_from=day_from, day_to=to,
                                          page=page, page_size=pageSize)
    return org_orders.list_orders(db, None, **params, filter_organizer=org_orders.parse_organizer_id(organizerId))


def admin_order_events(organizerId: str, _admin: User, db: Session) -> dict:
    # GET /admin/order-events
    return {"events": org_orders.events_with_orders(db, org_orders.parse_organizer_id(organizerId))}


def admin_organizers(_admin: User, db: Session) -> dict:
    # GET /admin/organizers
    return {"organizers": manage.admin_organizers(db)}


def admin_organizer_events(organizer_id: str, _admin: User, db: Session) -> dict:
    # GET /admin/organizers/{organizer_id}/events
    if not ID_RE.match(organizer_id) or int(organizer_id) > 2_147_483_647:
        raise not_found(manage.ORGANIZER_NOT_FOUND)
    return {"events": manage.admin_organizer_events(db, int(organizer_id))}


def admin_reports(day_from: str, to: str, eventId: str, organizerId: str, groupBy: str, _admin: User, db: Session) -> dict:
    # GET /admin/reports
    params = org_reports.parse_report_params(day_from=day_from, day_to=to, event_id=eventId, group_by=groupBy)
    return org_reports.report(db, None, **params, filter_organizer=org_orders.parse_organizer_id(organizerId))


def admin_ticket(code: str, _admin: User, db: Session) -> dict:
    # GET /admin/tickets/{code}
    return checkin.lookup(db, code)


def admin_cancel_event(event_id: str, body: CancelIn | None, _admin: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /admin/events/{event_id}/cancel — dùng chung org_events.cancel_event với BTC (organizer_id=None = mọi BTC)
    eid = parse_event_id(event_id, manage.EVENT_NOT_FOUND)
    try:
        title = db.scalar(select(Event.title).where(Event.id == eid))
        result = org_events.cancel_event(db, None, eid, (body or CancelIn()).reason, by="admin")
        reason = " ".join(str(result["event"]["cancelReason"]).split())
        admin_tools.log(db, _admin, "event_cancel", "event", eid, f"Huỷ sự kiện “{title}” — {reason}")
        db.commit()  # một transaction: đổi trạng thái sự kiện + hoàn đơn
    except Exception:
        db.rollback()
        raise
    notify.event_cancelled(tasks, db, eid)
    return result


def admin_withdrawals(status: str, _admin: User, db: Session) -> dict:
    # GET /admin/withdrawals
    return {"withdrawals": withdrawals.admin_list(db, status)}


def admin_decide_withdrawal(withdrawal_id: str, body: DecideWithdrawalIn, admin: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /admin/withdrawals/{withdrawal_id}/decide — UPDATE có điều kiện trong MỘT transaction
    wid = withdrawals.parse_id(withdrawal_id)
    try:
        result = withdrawals.decide(db, admin, wid, body.decision, body.note)
        w = result["withdrawal"]
        paid = body.decision == "paid"
        admin_tools.log(db, admin, "withdraw_paid" if paid else "withdraw_reject", "withdrawal", wid,
                        f"{'Chuyển' if paid else 'Từ chối'} {w['amount']:,} ₫ rút tiền của BTC".replace(",", ".")
                        + f" · {w['code']}" + (f" · mã GD {w['note']}" if paid and w["note"] else ""))
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.withdrawal_decided(tasks, db, w, False)
    return result


def admin_refund_requests(status: str, _admin: User, db: Session) -> dict:
    # GET /admin/refund-requests
    return {"refunds": refunds.admin_list(db, status)}


def admin_decide_refund(request_id: str, body: DecideWithdrawalIn, admin: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /admin/refund-requests/{id}/decide — yêu cầu + đơn + kho + nhật ký trong MỘT transaction
    if not ID_RE.match(request_id) or int(request_id) > 2_147_483_647:
        raise not_found(refunds.NOT_FOUND)
    try:
        r = refunds.decide(db, admin, int(request_id), body.decision, body.note)
        paid = r.status == "paid"
        admin_tools.log(db, admin, "order_refund" if paid else "order_refund_reject", "order", r.order_id,
                        f"{'Hoàn' if paid else 'Từ chối hoàn'} {r.amount:,} ₫ đơn {r.order_id}".replace(",", ".") + (f": {r.note}" if r.note else ""))
        result = {"id": r.id, "status": r.status}
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.refund_decided(tasks, db, r)
    return result


def admin_stale_events(days: str, _admin: User, db: Session) -> dict:
    # GET /admin/events/stale
    return manage.stale_events(db, days)


def admin_event_preview(event_id: str, _admin: User, db: Session) -> dict:
    # GET /admin/events/{event_id}
    return manage.admin_event_preview(db, parse_event_id(event_id, manage.EVENT_NOT_FOUND))


def admin_resale_withdrawals(status: str, _admin: User, db: Session) -> dict:
    # GET /admin/resale-withdrawals
    return {"withdrawals": resale_payouts.admin_list(db, status)}


def admin_decide_resale_withdrawal(withdrawal_id: str, body: DecideWithdrawalIn, admin: User, db: Session, tasks: BackgroundTasks) -> dict:
    # POST /admin/resale-withdrawals/{id}/decide — UPDATE có điều kiện trong MỘT transaction
    wid = withdrawals.parse_id(withdrawal_id)
    try:
        result = resale_payouts.decide(db, admin, wid, body.decision, body.note)
        w = result["withdrawal"]
        paid = body.decision == "paid"
        admin_tools.log(db, admin, "resale_withdraw_paid" if paid else "resale_withdraw_reject", "resale_withdrawal", wid,
                        f"{'Chuyển' if paid else 'Từ chối'} {w['amount']:,} ₫ rút tiền bán lại".replace(",", "."))
        db.commit()
    except Exception:
        db.rollback()
        raise
    notify.withdrawal_decided(tasks, db, w, True)
    return result


def _commit(db: Session, fn):
    try:
        result = fn()
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise


def admin_bank_transactions(status: str, page: str, _admin: User, db: Session) -> dict:
    # GET /admin/bank-transactions
    return bank_ledger.listing(db, status, page)


def admin_resolve_money(transaction_id: str, body: ResolveMoneyIn, admin: User, db: Session) -> dict:
    # POST /admin/bank-transactions/{id}/resolve — đánh dấu + nhật ký trong MỘT transaction
    return _commit(db, lambda: bank_ledger.resolve(db, admin, transaction_id, body.resolution, body.note))


def admin_audit(action: str, page: str, _admin: User, db: Session) -> dict:
    # GET /admin/audit
    return admin_tools.audit_list(db, action, page)


def admin_users(q: str, role: str, locked: str, page: str, _admin: User, db: Session) -> dict:
    # GET /admin/users
    return admin_tools.users_list(db, q, role, locked, page)


def admin_lock_user(user_id: str, body: LockIn, admin: User, db: Session) -> dict:
    # POST /admin/users/{user_id}/lock — khoá / mở khoá + thu hồi phiên + nhật ký trong MỘT transaction
    uid = withdrawals.parse_id(user_id)
    return _commit(db, lambda: admin_tools.set_lock(db, admin, uid, body.locked, body.reason))


def admin_resale_listings(flag: str, status: str, _admin: User, db: Session) -> dict:
    # GET /admin/resale-listings
    return admin_tools.listings(db, flag, status)


def admin_remove_listing(listing_id: str, body: ReasonIn, admin: User, db: Session) -> dict:
    # POST /admin/resale-listings/{listing_id}/remove
    return _commit(db, lambda: admin_tools.remove_listing(db, admin, listing_id, body.reason))
