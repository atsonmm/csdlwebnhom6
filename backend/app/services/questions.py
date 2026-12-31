"""Bảng câu hỏi khi đặt vé (spec 2026-11-11-checkout-hold-questions, mục 7).
BTC dựng câu hỏi cho từng sự kiện; sự kiện nào cũng luôn có câu "Điều khoản và điều kiện" (id 'terms', không xoá được).
Câu hỏi đã có câu trả lời: không xoá, không đổi loại (sửa nhãn thì được — order_answers chụp lại nhãn lúc trả lời)."""
import secrets
from typing import Any

from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.catalog import Event
from app.models.questions import EventQuestion, OrderAnswer
from app.services.org_orders import own_event
from app.utils.textnorm import has_words
from app.utils.validators import as_str

KINDS = ("consent", "text", "choice", "multi")
MAX_QUESTIONS, MAX_LABEL, MAX_HELP = 12, 200, 300
MIN_OPTIONS, MAX_OPTIONS, MAX_OPTION_LEN = 2, 8, 80
TERMS_ID = "terms"
DEFAULT_QUESTION = {"id": TERMS_ID, "kind": "consent", "required": True,
                    "label": "Bạn đã đọc và đồng ý Điều khoản và điều kiện của chương trình?"}
OPTIONS_MSG = f"Câu hỏi chọn cần {MIN_OPTIONS}–{MAX_OPTIONS} lựa chọn khác nhau"


def question_json(q: EventQuestion) -> dict:
    return {"id": q.id, "kind": q.kind, "label": q.label, "help": q.help, "required": q.required, "options": q.options}


def list_for_event(db: Session, event_id: int) -> list[EventQuestion]:
    """Câu hỏi của sự kiện theo thứ tự; chưa có câu nào thì tạo câu Điều khoản mặc định (ON CONFLICT: hai lần đọc
    đồng thời không nhân đôi). Người gọi commit."""
    stmt = select(EventQuestion).where(EventQuestion.event_id == event_id).order_by(EventQuestion.sort_order, EventQuestion.id)
    rows = list(db.scalars(stmt))
    if not rows:
        db.execute(insert(EventQuestion).values(event_id=event_id, sort_order=0, **DEFAULT_QUESTION).on_conflict_do_nothing())
        rows = list(db.scalars(stmt.execution_options(populate_existing=True)))
    return rows


def _clean(raw: Any, existing: dict[str, EventQuestion]) -> dict:
    if not isinstance(raw, dict):
        raise HTTPException(400, "Câu hỏi không hợp lệ")
    kind = as_str(raw.get("kind"))
    if kind not in KINDS:
        raise HTTPException(400, "Loại câu hỏi không hợp lệ")
    label = as_str(raw.get("label")).strip()
    if not has_words(label, longest=None):
        raise HTTPException(400, "Vui lòng nhập nội dung câu hỏi")
    if len(label) > MAX_LABEL:
        raise HTTPException(400, f"Nội dung câu hỏi tối đa {MAX_LABEL} ký tự")
    help_text = as_str(raw.get("help")).strip() or None
    if help_text and len(help_text) > MAX_HELP:
        raise HTTPException(400, f"Mô tả tối đa {MAX_HELP} ký tự")
    required = raw.get("required", True)
    if not isinstance(required, bool):
        raise HTTPException(400, "Trường bắt buộc phải là đúng / sai")
    options = None
    if kind in ("choice", "multi"):
        given = raw.get("options")
        options = [as_str(o).strip() for o in given] if isinstance(given, list) else []
        if (not MIN_OPTIONS <= len(options) <= MAX_OPTIONS or len(set(options)) != len(options)
                or any(not o or len(o) > MAX_OPTION_LEN for o in options)):
            raise HTTPException(400, OPTIONS_MSG)
    qid = as_str(raw.get("id"))
    return {"id": qid if qid in existing else None, "kind": kind, "label": label, "help": help_text,
            "required": required, "options": options}


def replace_for_event(db: Session, organizer_id: int, event_id: int, items: Any) -> list[EventQuestion]:
    """Thay toàn bộ danh sách câu hỏi theo thứ tự gửi lên (giữ id cũ = sửa tại chỗ; không có id / id lạ = câu mới)"""
    ev = own_event(db, organizer_id, event_id)
    if not isinstance(items, list):
        raise HTTPException(400, "Danh sách câu hỏi không hợp lệ")
    if len(items) > MAX_QUESTIONS:
        raise HTTPException(400, f"Tối đa {MAX_QUESTIONS} câu hỏi")
    db.execute(select(Event.id).where(Event.id == ev.id).with_for_update())  # hai lần lưu của cùng sự kiện xếp hàng
    existing = {q.id: q for q in list_for_event(db, ev.id)}
    cleaned = [_clean(raw, existing) for raw in items]
    kept = [c["id"] for c in cleaned if c["id"]]
    if len(set(kept)) != len(kept):
        raise HTTPException(400, "Câu hỏi bị trùng")
    if TERMS_ID not in kept:
        raise HTTPException(400, "Không thể xoá câu hỏi Điều khoản và điều kiện")
    answered = set(db.scalars(select(OrderAnswer.question_id).where(OrderAnswer.event_id == ev.id).distinct()))
    if (set(existing) - set(kept)) & answered:
        raise HTTPException(409, "Câu hỏi này đã có người trả lời, không xoá được")
    if any(c["id"] in answered and existing[c["id"]].kind != c["kind"] for c in cleaned if c["id"]):
        raise HTTPException(409, "Không đổi loại câu hỏi đã có người trả lời")

    db.execute(delete(EventQuestion).where(EventQuestion.event_id == ev.id, EventQuestion.id.not_in(kept)))
    used = set(kept)
    for pos, c in enumerate(cleaned):
        if c["id"] is None:
            c["id"] = next(i for i in (f"q-{secrets.token_hex(4)}" for _ in iter(int, 1)) if i not in used)
            used.add(c["id"])
        values = {"kind": c["kind"], "label": c["label"], "help": c["help"], "required": c["required"],
                  "options": c["options"], "sort_order": pos}
        db.execute(insert(EventQuestion).values(event_id=ev.id, id=c["id"], **values)
                   .on_conflict_do_update(index_elements=["event_id", "id"], set_=values))
    db.expire_all()
    return list_for_event(db, ev.id)
