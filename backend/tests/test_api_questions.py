"""Bảng câu hỏi khi đặt vé: BTC dựng (GET/PUT /api/organizer/events/{id}/questions), khách đọc (GET /api/events/{slug}/questions)"""
import re
from datetime import datetime, timedelta, timezone

import pytest

from app.models.questions import OrderAnswer
from app.services import questions as svc
from tests.api_helpers import drop_event, drop_org_event, make_org_event
from tests.booking_helpers import insert_order, make_customer

REVIEWED = datetime.now(timezone.utc) - timedelta(days=3)
TERMS = {"id": "terms", "kind": "consent", "label": svc.DEFAULT_QUESTION["label"], "help": None, "required": True,
         "options": None}


@pytest.fixture
def mine(c, logged_organizer, api_db, auth_db):
    ev = make_org_event(api_db, slug="cau-hoi-cua-toi", organizer_id=logged_organizer.id, reviewed_at=REVIEWED)
    yield ev
    api_db.rollback()
    drop_event(api_db, ev)


def url(ev) -> str:
    return f"/api/organizer/events/{ev.id}/questions"


def put(c, ev, questions):
    return c.put(url(ev), json={"questions": questions})


def custom(**over) -> dict:
    return {"kind": "text", "label": "Bạn biết sự kiện qua đâu?", "help": "Không bắt buộc trả lời dài", "required": False} | over


def test_default_terms_question_created_on_first_read(c, mine):
    r = c.get(url(mine))
    assert r.status_code == 200 and r.json() == {"questions": [TERMS]}
    assert c.get(url(mine)).json() == {"questions": [TERMS]}  # đọc lần hai không nhân đôi


def test_put_adds_edits_and_reorders(c, mine):
    r = put(c, mine, [custom(), TERMS, custom(kind="choice", label="Bạn đi cùng ai?", options=["Một mình", "Bạn bè"])])
    assert r.status_code == 200, r.text
    got = r.json()["questions"]
    assert [q["label"] for q in got] == ["Bạn biết sự kiện qua đâu?", TERMS["label"], "Bạn đi cùng ai?"]  # đúng thứ tự gửi
    assert all(re.fullmatch(r"[a-z0-9-]{1,30}", q["id"]) for q in got) and got[1]["id"] == "terms"
    assert got[0] | {"id": None} == {"id": None, "kind": "text", "label": "Bạn biết sự kiện qua đâu?",
                                     "help": "Không bắt buộc trả lời dài", "required": False, "options": None}
    assert got[2]["options"] == ["Một mình", "Bạn bè"]
    edited = [got[0] | {"label": "Nguồn biết tin?"}, got[1], got[2]]  # giữ id → sửa tại chỗ, không tạo câu mới
    assert [q["id"] for q in put(c, mine, edited).json()["questions"]] == [q["id"] for q in got]
    assert c.get(url(mine)).json()["questions"][0]["label"] == "Nguồn biết tin?"


def test_terms_question_cannot_be_deleted(c, mine):
    r = put(c, mine, [custom()])
    assert r.status_code == 400 and r.json() == {"error": "Không thể xoá câu hỏi Điều khoản và điều kiện"}


@pytest.mark.parametrize("bad, message", [
    (custom(kind="essay"), "Loại câu hỏi không hợp lệ"),
    (custom(label="  "), "Vui lòng nhập nội dung câu hỏi"),
    (custom(label="x" * 201), "Nội dung câu hỏi tối đa 200 ký tự"),
    (custom(kind="choice", options=["Chỉ một"]), "Câu hỏi chọn cần 2–8 lựa chọn khác nhau"),
    (custom(kind="choice", options=["A", "A"]), "Câu hỏi chọn cần 2–8 lựa chọn khác nhau"),
    (custom(kind="choice", options=[str(i) for i in range(9)]), "Câu hỏi chọn cần 2–8 lựa chọn khác nhau"),
    (custom(required="yes"), "Trường bắt buộc phải là đúng / sai"),
])
def test_put_validation_400(c, mine, bad, message):
    r = put(c, mine, [TERMS, bad])
    assert r.status_code == 400 and r.json() == {"error": message}


def test_put_too_many_questions_400(c, mine):
    r = put(c, mine, [TERMS] + [custom(label=f"Câu {i}") for i in range(12)])
    assert r.status_code == 400 and r.json() == {"error": "Tối đa 12 câu hỏi"}


def _answered(api_db, ev, question_id: str):
    buyer = make_customer(api_db, "tra-loi@x.vn")
    order = insert_order(api_db, buyer, ev.slug, ev._test_show_id, [("ve-1", 1)])
    api_db.add(OrderAnswer(order_id=order.id, event_id=ev.id, question_id=question_id, value="Facebook",
                           label_snapshot="Bạn biết sự kiện qua đâu?"))
    api_db.commit()


def test_removing_answered_question_409(c, mine, api_db):
    qid = put(c, mine, [TERMS, custom()]).json()["questions"][1]["id"]
    _answered(api_db, mine, qid)
    r = put(c, mine, [TERMS])
    assert r.status_code == 409 and r.json() == {"error": "Câu hỏi này đã có người trả lời, không xoá được"}
    assert len(c.get(url(mine)).json()["questions"]) == 2  # không xoá gì


def test_changing_kind_of_answered_question_409(c, mine, api_db):
    qs = put(c, mine, [TERMS, custom()]).json()["questions"]
    _answered(api_db, mine, qs[1]["id"])
    r = put(c, mine, [qs[0], qs[1] | {"kind": "choice", "options": ["A", "B"]}])
    assert r.status_code == 409 and r.json() == {"error": "Không đổi loại câu hỏi đã có người trả lời"}
    assert put(c, mine, [qs[0], qs[1] | {"label": "Nhãn mới"}]).status_code == 200  # sửa nhãn thì được


def test_other_organizers_event_404(c, logged_organizer, api_db):
    other = make_org_event(api_db, slug="cau-hoi-btc-khac", reviewed_at=REVIEWED)
    try:
        assert c.get(url(other)).status_code == 404
        assert put(c, other, [TERMS]).status_code == 404
    finally:
        drop_org_event(api_db, other)


def test_organizer_endpoints_need_organizer_role(c, mine, api_db):
    from tests.booking_helpers import login

    make_customer(api_db, "khach-cau-hoi@x.vn")
    login(c, "khach-cau-hoi@x.vn")
    assert c.get(url(mine)).status_code == 403


def test_public_questions_only_for_approved_events(c, mine, api_db, logged_organizer):
    pending = make_org_event(api_db, slug="cau-hoi-cho-duyet", status="pending", organizer_id=logged_organizer.id)
    try:
        put(c, mine, [TERMS, custom(label="Công khai?")])
        ok = c.get(f"/api/events/{mine.slug}/questions")
        assert ok.status_code == 200 and [q["label"] for q in ok.json()["questions"]] == [TERMS["label"], "Công khai?"]
        assert c.get(f"/api/events/{pending.slug}/questions").status_code == 404
        assert c.get("/api/events/khong-co-su-kien-nay/questions").status_code == 404
    finally:
        drop_event(api_db, pending)
