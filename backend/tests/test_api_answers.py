"""Bảng câu hỏi khi đặt vé: lưu câu trả lời vào đơn đang giữ (POST /api/orders/{id}/answers) và kiểm tra khi xác nhận"""
import pytest
from sqlalchemy import select, text

from app.models.questions import EventQuestion, OrderAnswer
from app.models.sales import Order
from tests.booking_helpers import event_id, make_customer
from tests.resale_helpers import BUYER, LIST_EVENT, future_show
from tests.test_api_hold import clean  # noqa: F401  (clean: fixture tự chạy dọn dữ liệu)
from tests.test_api_hold_http import delete, post_hold

TERMS = "terms"
WHO = "di-cung-ai"
NOTE = "ghi-chu"
INFO = {"name": "Người Nhận", "email": "nhan@x.vn", "phone": "0912345678"}


@pytest.fixture
def form(api_db):
    """Sự kiện LIST_EVENT có 3 câu: Điều khoản (bắt buộc), "Đi cùng ai?" (chọn, bắt buộc), Ghi chú (chữ, tuỳ chọn)"""
    eid = event_id(api_db, LIST_EVENT)
    api_db.add_all([
        EventQuestion(event_id=eid, id=TERMS, kind="consent", label="Đồng ý điều khoản?", required=True, sort_order=0),
        EventQuestion(event_id=eid, id=WHO, kind="choice", label="Bạn đi cùng ai?", required=True, sort_order=1,
                      options=["Một mình", "Bạn bè"]),
        EventQuestion(event_id=eid, id=NOTE, kind="text", label="Ghi chú cho ban tổ chức", required=False, sort_order=2),
    ])
    api_db.commit()
    yield eid
    api_db.rollback()
    api_db.execute(text("DELETE FROM order_answers WHERE event_id = :e"), {"e": eid})
    api_db.execute(text("DELETE FROM event_questions WHERE event_id = :e"), {"e": eid})
    api_db.commit()


def answers_url(hold) -> str:
    return f"/api/orders/{hold['id']}/answers"


def save(c, hold, answers, buyer=INFO):
    return c.post(answers_url(hold), json={"buyer": buyer, "answers": answers})


FULL = {TERMS: "true", WHO: "Bạn bè", NOTE: "Cho em chỗ gần cửa"}


def test_save_then_get_hold_returns_answers_and_buyer(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    r = save(c, hold, FULL)
    assert r.status_code == 200, r.text
    assert r.json()["hold"]["answers"] == FULL and r.json()["hold"]["buyer"] == INFO
    again = c.get(f"/api/orders/{hold['id']}/hold").json()["hold"]
    assert again["answers"] == FULL and again["buyer"] == INFO  # tải lại trang vẫn còn


def test_saving_again_replaces_answers(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    save(c, hold, FULL)
    r = save(c, hold, {TERMS: "true", WHO: "Một mình"})  # bỏ ghi chú
    assert r.json()["hold"]["answers"] == {TERMS: "true", WHO: "Một mình"}


@pytest.mark.parametrize("answers, status, message", [
    ({"khong-co": "x"}, 400, "Câu hỏi không tồn tại"),
    ({TERMS: "false", WHO: "Bạn bè"}, 400, "Câu hỏi đồng ý chỉ nhận giá trị true"),
    ({TERMS: "true", WHO: "Cả nhà"}, 400, "Lựa chọn không hợp lệ"),
    ({TERMS: "true", WHO: "Bạn bè", NOTE: "x" * 501}, 400, "Câu trả lời tối đa 500 ký tự"),
])
def test_save_validation(c, logged_customer, api_db, form, answers, status, message):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    r = save(c, hold, answers)
    assert r.status_code == status and r.json() == {"error": message}


def test_save_rejects_bad_buyer_400(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    r = save(c, hold, FULL, buyer=INFO | {"phone": "123"})
    assert r.status_code == 400 and r.json() == {"error": "Số điện thoại không hợp lệ"}


def test_confirm_missing_required_answer_400_and_stays_pending(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    save(c, hold, {TERMS: "true"})  # thiếu câu "Đi cùng ai?" (bắt buộc)
    r = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr"})
    assert r.status_code == 400 and r.json() == {"error": "Vui lòng trả lời: Bạn đi cùng ai?"}
    api_db.expire_all()
    assert api_db.get(Order, hold["id"]).status == "pending"


def test_confirm_uses_saved_buyer_and_keeps_label_snapshot(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    save(c, hold, FULL)
    r = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "wallet"})  # không gửi lại buyer
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    assert order["status"] == "paid" and order["buyer"] == INFO and order["method"] == "wallet"
    api_db.execute(text("UPDATE event_questions SET label = 'Nhãn đã sửa' WHERE event_id = :e AND id = :q"),
                   {"e": form, "q": WHO})
    api_db.commit()
    snap = {a.question_id: a.label_snapshot for a in api_db.scalars(select(OrderAnswer).where(OrderAnswer.order_id == hold["id"]))}
    assert snap[WHO] == "Bạn đi cùng ai?" and set(snap) == {TERMS, WHO, NOTE}


def test_answers_on_released_hold_409(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    delete(c, f"/api/orders/{hold['id']}/hold")
    r = save(c, hold, FULL)
    assert r.status_code == 409 and "hết hạn" in r.json()["error"]


def test_answers_of_other_user_404(c, logged_customer, api_db, form):
    from app.schemas.booking import OrderIn
    from app.services import booking

    other = make_customer(api_db, "chu-tra-loi@hold.test")
    held = booking.hold_order(api_db, other, OrderIn(slug=LIST_EVENT, showId=future_show(api_db, LIST_EVENT),
                                                    items=[{"tierId": "thuong", "qty": 1}]))
    api_db.commit()
    r = save(c, {"id": held.id}, FULL)
    assert r.status_code == 404 and r.json() == {"error": "Không tìm thấy đơn giữ chỗ"}


def test_one_step_order_needs_no_answers(c, logged_customer, api_db, form):
    """POST /api/orders (một bước) không thu câu trả lời — giữ nguyên hành vi cũ cho client / test cũ"""
    r = c.post("/api/orders", json={"slug": LIST_EVENT, "showId": future_show(api_db, LIST_EVENT),
                                    "items": [{"tierId": "thuong", "qty": 1}], "buyer": BUYER, "method": "qr"})
    assert r.status_code == 201, r.text
