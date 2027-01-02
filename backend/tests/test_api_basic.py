from sqlalchemy import update

from app.models.sales import Coupon


def test_categories_in_display_order(api):
    r = api.get("/api/categories")
    assert r.status_code == 200
    cats = r.json()["categories"]
    assert [c["id"] for c in cats][:2] == ["nhac-song", "san-khau"]
    assert cats[0] == {"id": "nhac-song", "label": "Nhạc sống", "dot": "bg-tomato"}


def test_coupon_lookup_is_case_insensitive(api):
    r = api.get("/api/coupons/ticketnow88")
    assert r.status_code == 200
    assert r.json() == {"code": "TICKETNOW88", "amount": 50000, "minOrder": 500000, "used": False}


def test_coupon_list_shows_only_active_codes(api, api_db):
    api_db.add_all([Coupon(code="LISTNHO", amount=10000, min_order=0), Coupon(code="LISTTAT", amount=90000, min_order=0, active=False)])
    api_db.commit()
    try:
        assert api.get("/api/coupons").json() == {"coupons": [
            {"code": "LISTNHO", "amount": 10000, "minOrder": 0, "used": False}, {"code": "TICKETNOW88", "amount": 50000, "minOrder": 500000, "used": False}]}
    finally:
        api_db.query(Coupon).filter(Coupon.code.in_(("LISTNHO", "LISTTAT"))).delete()
        api_db.commit()


def test_unknown_or_inactive_coupon_404(api, api_db):
    assert api.get("/api/coupons/KHONGCO").json() == {"error": "Mã giảm giá không hợp lệ"}
    try:
        api_db.execute(update(Coupon).values(active=False))
        api_db.commit()
        assert api.get("/api/coupons/TICKETNOW88").status_code == 404
    finally:
        api_db.execute(update(Coupon).values(active=True))
        api_db.commit()
