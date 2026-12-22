"""Loại câu hỏi "Chọn nhiều câu trả lời" (kind 'multi', migration 0020): CSDL, API ban tổ chức, câu trả lời của người mua, sổ đơn"""
import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.models.questions import EventQuestion, OrderAnswer
from app.models.sales import Order
from tests.booking_helpers import event_id
from tests.resale_helpers import BUYER, LIST_EVENT, future_show
from tests.test_api_answers import INFO, answers_url, save
from tests.test_api_hold import clean  # noqa: F401  (clean: fixture tự chạy dọn dữ liệu)
from tests.test_api_hold_http import post_hold
from tests.test_api_questions import TERMS as TERMS_Q, custom, mine, put, url  # noqa: F401  (mine: fixture)

TERMS = "terms"
MIX = "so-thich"


# ------------------------------------------------------------------ API ban tổ chức
def test_put_accepts_multi_and_validates_its_options_like_choice(c, mine):
    ok = put(c, mine, [TERMS_Q, custom(kind="multi", label="Bạn thích gì?", options=["Nhạc", "Kịch", "Hài"])])
    assert ok.status_code == 200, ok.text
    got = ok.json()["questions"][1]
    assert got["kind"] == "multi" and got["options"] == ["Nhạc", "Kịch", "Hài"]
    for bad in (["Chỉ một"], ["A", "A"], [str(i) for i in range(9)]):
        r = put(c, mine, [TERMS_Q, custom(kind="multi", label="Bạn thích gì?", options=bad)])
        assert r.status_code == 400 and r.json() == {"error": "Câu hỏi chọn cần 2–8 lựa chọn khác nhau"}


# ------------------------------------------------------------------ người mua trả lời
@pytest.fixture
def form(api_db):
    eid = event_id(api_db, LIST_EVENT)
    api_db.add_all([
        EventQuestion(event_id=eid, id=TERMS, kind="consent", label="Đồng ý điều khoản?", required=True, sort_order=0),
        EventQuestion(event_id=eid, id=MIX, kind="multi", label="Bạn thích thể loại nào?", required=True, sort_order=1,
                      options=["Nhạc", "Kịch", "Hài"]),
    ])
    api_db.commit()
    yield eid
    api_db.rollback()
    api_db.execute(text("DELETE FROM order_answers WHERE event_id = :e"), {"e": eid})
    api_db.execute(text("DELETE FROM event_questions WHERE event_id = :e"), {"e": eid})
    api_db.commit()


def test_multi_answer_is_saved_as_a_list_and_read_back_as_a_list(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    r = save(c, hold, {TERMS: "true", MIX: ["Hài", "Nhạc"]})  # gửi lộn xộn: lưu theo thứ tự lựa chọn của ban tổ chức
    assert r.status_code == 200, r.text
    assert r.json()["hold"]["answers"] == {TERMS: "true", MIX: ["Nhạc", "Hài"]}
    assert c.get(f"/api/orders/{hold['id']}/hold").json()["hold"]["answers"][MIX] == ["Nhạc", "Hài"]  # tải lại vẫn là danh sách


@pytest.mark.parametrize("value", [["Opera"], ["Nhạc", "Nhạc"], "Nhạc", [1]])
def test_multi_answer_validation_400(c, logged_customer, api_db, form, value):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    r = c.post(answers_url(hold), json={"buyer": INFO, "answers": {TERMS: "true", MIX: value}})
    assert r.status_code == 400 and r.json() == {"error": "Lựa chọn không hợp lệ"}


def test_required_multi_question_must_have_at_least_one_pick(c, logged_customer, api_db, form):
    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    save(c, hold, {TERMS: "true", MIX: []})  # danh sách rỗng = chưa trả lời
    r = c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr"})
    assert r.status_code == 400 and r.json() == {"error": "Vui lòng trả lời: Bạn thích thể loại nào?"}
    api_db.expire_all()
    assert api_db.get(Order, hold["id"]).status == "pending"
    save(c, hold, {TERMS: "true", MIX: ["Kịch"]})
    assert c.post(f"/api/orders/{hold['id']}/confirm", json={"method": "qr"}).status_code == 200


# ------------------------------------------------------------------ sổ đơn của ban tổ chức
def test_ledger_shows_multi_answers_as_a_comma_list(c, logged_customer, api_db, form):
    from app.services import org_orders

    hold = post_hold(c, future_show(api_db, LIST_EVENT)).json()["hold"]
    save(c, hold, {TERMS: "true", MIX: ["Nhạc", "Hài"]})
    api_db.expire_all()
    rows = org_orders._answers_of(api_db, [hold["id"]])
    assert rows[hold["id"]] == [{"label": "Đồng ý điều khoản?", "value": "true"},
                                {"label": "Bạn thích thể loại nào?", "value": "Nhạc, Hài"}]
    assert api_db.scalar(select(OrderAnswer.value).where(OrderAnswer.order_id == hold["id"], OrderAnswer.question_id == MIX)) is not None
