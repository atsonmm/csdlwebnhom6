"""Body request (Pydantic) của API bảng câu hỏi — nhận mọi kiểu rồi tự kiểm tra để câu báo lỗi là tiếng Việt"""
from typing import Any

from pydantic import BaseModel


class QuestionsIn(BaseModel):
    questions: Any = None  # [{id?, kind, label, help, required, options}]
