"""Chợ vé bán lại — báo cáo ban tổ chức / admin KHÔNG đổi sau khi khách bán lại vé cho nhau; huỷ sự kiện đóng mọi tin"""
from datetime import timedelta

from sqlalchemy import select, text

from app.models.catalog import Event
from app.models.resale import ResaleListing, ResaleListingTicket
from app.models.sales import Order
from app.services import checkin, manage, org_orders, org_reports, resale, withdrawals
from app.utils.timefmt import VN
from tests.api_helpers import drop_org_event, make_org_event
from tests.booking_helpers import insert_order, make_customer
from tests.resale_helpers import BUYER


def snapshot(db, ev, org):
    db.expire_all()
    today = manage.now_utc().astimezone(VN).date()
    span = dict(day_from=today - timedelta(days=30), day_to=today)
    ledger = org_orders.list_orders(db, org, q="", event_id=None, status="all", day_from=None, day_to=None, page=1,
                                    page_size=50)
    return {
        "summary": manage.event_summaries(db, [ev]),
        "stats": manage.organizer_stats(db, org, 7),
        "report": org_reports.report(db, org, event_id=None, group_by="day", **span),
        "platform": {k: v for k, v in org_reports.report(db, None, event_id=None, group_by="day", **span)["totals"].items()
                     if k != "resaleFee"},  # phí bán lại là khoản riêng của sàn, có test riêng
        "top": org_reports.top_customers(db, org, **span),
        "balance": withdrawals.balances(db, [org]),
        "ledger": ledger["summary"],
        "view_sales": db.execute(text("SELECT sold, revenue FROM v_event_sales WHERE event_id = :e"), {"e": ev.id}).all(),
        "view_daily": db.execute(text("SELECT revenue, tickets FROM v_daily_revenue WHERE organizer_id = :o"),
                                 {"o": org}).all(),
    }


def test_reports_unchanged_after_resale(api, api_db, auth_db):
    ev = make_org_event(api_db, slug="ban-lai-bao-cao")
    try:
        seller = make_customer(api_db, "ban-bao-cao@x.vn")
        buyer = make_customer(api_db, "mua-bao-cao@x.vn")
        o = insert_order(api_db, seller, ev.slug, ev._test_show_id, [("ve-1", 3)])
        codes = [t["code"] for t in __import__("app.services.booking", fromlist=["x"]).orders_json(api_db, [o])[0]["tickets"]]
        before = snapshot(api_db, ev, ev.organizer_id)
        lst = resale.create_listing(api_db, seller, codes[:2], 150000, True)
        resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
        api_db.commit()
        after = snapshot(api_db, ev, ev.organizer_id)
        for key in before:
            assert after[key] == before[key], key
        ledger = org_orders.list_orders(api_db, ev.organizer_id, q="", event_id=None, status="all", day_from=None,
                                        day_to=None, page=1, page_size=50)
        kinds = {row["id"]: row.get("kind") for row in ledger["orders"]}
        assert "resale" in kinds.values()  # sổ đơn vẫn liệt kê đơn bán lại (gắn nhãn), nhưng không cộng tiền
    finally:
        drop_org_event(api_db, ev)


def test_checkin_progress_counts_valid_tickets_only(api, api_db, auth_db):
    ev = make_org_event(api_db, slug="ban-lai-soat")
    try:
        seller = make_customer(api_db, "ban-soat2@x.vn")
        buyer = make_customer(api_db, "mua-soat2@x.vn")
        o = insert_order(api_db, seller, ev.slug, ev._test_show_id, [("ve-1", 2)])
        from app.services import booking

        codes = [t["code"] for t in booking.orders_json(api_db, [o])[0]["tickets"]]
        lst = resale.create_listing(api_db, seller, codes[:1], 100000, True)
        new = resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
        api_db.commit()
        new_code = booking.orders_json(api_db, [new])[0]["tickets"][0]["code"]
        r = checkin.check_in(api_db, ev.organizer_id, new_code)
        api_db.commit()
        assert r["progress"] == {"checkedIn": 1, "total": 2}  # vé cũ đã chuyển không tính
    finally:
        drop_org_event(api_db, ev)


def test_cancel_event_closes_listings_and_refunds_resale(api, api_db, auth_db):
    ev = make_org_event(api_db, slug="ban-lai-huy")
    try:
        seller = make_customer(api_db, "ban-huy@x.vn")
        buyer = make_customer(api_db, "mua-huy@x.vn")
        o = insert_order(api_db, seller, ev.slug, ev._test_show_id, [("ve-1", 3)])
        from app.services import booking, org_events

        codes = [t["code"] for t in booking.orders_json(api_db, [o])[0]["tickets"]]
        sold = resale.create_listing(api_db, seller, codes[:1], 100000, True)
        resale_order = resale.buy(api_db, buyer, sold.id, None, None, "qr", BUYER)
        still = resale.create_listing(api_db, seller, codes[1:], 120000, True)
        api_db.commit()
        org_events.cancel_event(api_db, ev.organizer_id, ev.id, "Địa điểm bị thu hồi giấy phép")
        api_db.commit()
        api_db.expire_all()
        assert api_db.get(Event, ev.id).status == "cancelled"
        assert api_db.get(ResaleListing, still.id).status == "cancelled"
        assert set(api_db.scalars(select(ResaleListingTicket.status)
                                  .where(ResaleListingTicket.listing_id == still.id))) == {"cancelled"}
        assert api_db.get(Order, resale_order.id).status == "refunded"
        assert api_db.get(ResaleListing, sold.id).status == "sold"  # tin đã bán xong giữ nguyên lịch sử
    finally:
        drop_org_event(api_db, ev)


def test_admin_sees_resale_fee_until_the_event_is_cancelled(api, api_db, auth_db):
    """Phí bán lại (5% giá tin) cộng vào resaleFee của Admin, không lẫn vào fee thu của BTC; huỷ sự kiện thì không tính nữa"""
    from app.services import booking, org_events

    ev = make_org_event(api_db, slug="ban-lai-phi-san")
    try:
        seller = make_customer(api_db, "ban-phi@x.vn")
        buyer = make_customer(api_db, "mua-phi@x.vn")
        o = insert_order(api_db, seller, ev.slug, ev._test_show_id, [("ve-1", 2)])
        codes = [t["code"] for t in booking.orders_json(api_db, [o])[0]["tickets"]]
        today = manage.now_utc().astimezone(VN).date()

        def totals(org=None, back=0, **kw):
            day = today - timedelta(days=back)
            return org_reports.report(api_db, org, event_id=kw.pop("event_id", None), group_by="day",
                                      day_from=day, day_to=day, **kw)["totals"]

        home, fee = manage.overview(api_db)["totals"], totals()["fee"]
        assert totals(event_id=ev.id)["resaleFee"] == 0
        lst = resale.create_listing(api_db, seller, codes, 150000, True)
        resale.buy(api_db, buyer, lst.id, None, None, "qr", BUYER)
        api_db.commit()
        now = manage.overview(api_db)["totals"]
        assert now["resaleFee"] - home["resaleFee"] == 15000 and now["fee"] == home["fee"]
        assert totals(event_id=ev.id)["resaleFee"] == 15000 and totals()["fee"] == fee
        assert totals(filter_organizer=ev.organizer_id)["resaleFee"] == 15000
        assert totals(event_id=ev.id, back=1)["resaleFee"] == 0  # ngoài khoảng ngày
        assert "resaleFee" not in totals(ev.organizer_id)  # BTC không thấy khoản của sàn
        org_events.cancel_event(api_db, ev.organizer_id, ev.id, "Địa điểm bị thu hồi giấy phép")
        api_db.commit()
        api_db.expire_all()
        assert manage.overview(api_db)["totals"]["resaleFee"] == home["resaleFee"]
        assert totals(event_id=ev.id)["resaleFee"] == 0
    finally:
        drop_org_event(api_db, ev)
