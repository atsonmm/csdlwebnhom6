"""Trung tâm thông báo: lưu đúng người kể cả khi chưa cấu hình email, đánh dấu đã đọc, không báo trùng, tự dọn"""
from datetime import timedelta

from sqlalchemy import delete, select, update

from app.models.notifications import Notification
from app.models.users import User
from app.services import hold_sweeper, notify, saved
from tests.booking_helpers import insert_order, login, make_customer
from tests.resale_helpers import buy
from tests.test_api_hold import clean  # noqa: F401  (fixture tự chạy dọn dữ liệu)
from tests.test_api_resale_buy import buy_listing, list_as
from tests.test_api_saved import coming, factory, now, open_sale, put  # noqa: F401
from tests.test_notify import org_event  # noqa: F401

URL = "/api/notifications"


def inbox(c) -> dict:
    r = c.get(URL)
    assert r.status_code == 200, r.text
    return r.json()


def titles(c) -> list[str]:
    return [n["title"] for n in inbox(c)["items"]]


def test_login_required(c):
    assert c.get(URL).status_code == 401 and c.post(URL + "/read", json={"upTo": 1}).status_code == 401


def test_resale_tells_buyer_and_seller_without_smtp(c, logged_customer, api_db):
    seller = make_customer(api_db, "ban-bao@x.vn")
    _o, codes = buy(api_db, seller, n=2)
    lst = list_as(c, "ban-bao@x.vn", codes, 100000)
    login(c, "khach@x.vn")
    oid = buy_listing(c, lst["id"]).json()["order"]["id"]
    got = inbox(c)
    assert got["unread"] == 1 and got["items"][0]["title"] == "Đặt vé thành công" and got["items"][0]["link"] == f"/ve-cua-toi/{oid}"
    nid = got["items"][0]["id"]

    login(c, "ban-bao@x.vn")
    assert titles(c) == ["Đã bán lại 2 vé"] and inbox(c)["items"][0]["link"] == "/ban-lai-ve"
    assert c.post(URL + "/read", json={"id": nid}).json() == {"unread": 1}  # thông báo của người khác: không đụng được
    assert c.post(URL + "/read", json={}).status_code == 400
    assert c.post(URL + "/read", json={"id": 2**40}).status_code in (400, 422)

    login(c, "khach@x.vn")
    assert inbox(c)["items"][0]["read"] is False
    assert c.post(URL + "/read", json={"id": nid}).json() == {"unread": 0}
    assert inbox(c)["items"][0]["read"] is True


def test_read_all_keeps_what_arrived_later(c, logged_customer, api_db):
    uid = api_db.scalar(select(User.id).where(User.email == "khach@x.vn"))
    rows = [Notification(user_id=uid, title=f"Tin {i}", body="x", link="/") for i in range(25)]
    api_db.add_all(rows)
    api_db.commit()
    seen = inbox(c)
    assert len(seen["items"]) == 20 and seen["unread"] == 25 and seen["items"][0]["title"] == "Tin 24"
    api_db.add(Notification(user_id=uid, title="Mới tới", body="x", link="/"))
    api_db.commit()
    assert c.post(URL + "/read", json={"upTo": seen["items"][0]["id"]}).json() == {"unread": 1}


def test_cancelled_event_tells_buyers_and_organizer(c, logged_admin, api_db, org_event):  # noqa: F811
    ev = org_event("bao-huy")
    buyer = make_customer(api_db, "mua-huy@x.vn")
    order = insert_order(api_db, buyer, ev.slug, ev._test_show_id, [("ve-1", 1)])
    r = c.post(f"/api/admin/events/{ev.id}/cancel", json={"reason": "Sai quy định"})
    assert r.status_code == 200, r.text
    row = api_db.scalar(select(Notification).where(Notification.user_id == ev.organizer_id).order_by(Notification.id.desc()))
    mine, = api_db.scalars(select(Notification).where(Notification.user_id == buyer.id))
    assert mine.title == "Sự kiện đã huỷ" and "Sai quy định" in mine.body and mine.link == f"/ve-cua-toi/{order.id}"
    assert row.title == "Sự kiện bị gỡ khỏi sàn" and "Sai quy định" in row.body


def test_sale_reminder_is_saved_once_even_without_mail(c, logged_customer, coming, api_db, factory):  # noqa: F811
    put(c, f"/api/saved/reminders/{coming.slug}")
    saved.send_due(factory)
    assert titles(c) == []  # chưa tới giờ
    open_sale(api_db, coming)
    for _ in range(3):
        assert saved.send_due(factory) == 0
    assert titles(c) == ["Sự kiện đã mở bán"] and inbox(c)["items"][0]["link"] == f"/su-kien/{coming.slug}"

    # dời ngày mở bán rồi đặt nhắc lại: báo thêm một lần
    from app.models.catalog import Event
    api_db.execute(update(Event).where(Event.id == coming.id).values(sale_start=now() + timedelta(hours=1)))
    api_db.commit()
    put(c, f"/api/saved/reminders/{coming.slug}")
    open_sale(api_db, coming)
    saved.send_due(factory)
    saved.send_due(factory)
    assert len(titles(c)) == 2


def test_old_notifications_are_removed(c, logged_customer, api_db, factory):  # noqa: F811
    uid = api_db.scalar(select(User.id).where(User.email == "khach@x.vn"))
    api_db.execute(delete(Notification).where(Notification.user_id == uid))
    api_db.add_all([Notification(user_id=uid, title="Cũ", body="x", link="/", created_at=now() - timedelta(days=91)),
                    Notification(user_id=uid, title="Còn", body="x", link="/", created_at=now() - timedelta(days=89))])
    api_db.commit()
    hold_sweeper.sweep_once(factory)
    assert titles(c) == ["Còn"]


def test_a_failing_notification_never_breaks_the_order(c, logged_customer, api_db, monkeypatch):
    def broken(*_a):
        raise RuntimeError("hỏng")
    monkeypatch.setattr(notify.inbox, "add", broken)
    seller = make_customer(api_db, "ban-hong@x.vn")
    _o, codes = buy(api_db, seller, n=1)
    lst = list_as(c, "ban-hong@x.vn", codes, 100000)
    login(c, "khach@x.vn")
    assert buy_listing(c, lst["id"]).status_code == 200
