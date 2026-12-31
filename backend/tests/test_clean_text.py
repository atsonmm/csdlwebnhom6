"""Lọc chữ người dùng nhập + quy tắc tên người"""
import unicodedata

import pytest

from app.utils.textnorm import clean_text, has_words, one_line
from app.utils.validators import as_str, is_phone, person_name, raw_str


@pytest.mark.parametrize("raw, want", [
    ("Đêm nhạc Trịnh", "Đêm nhạc Trịnh"), ("a\tb\r\nc\rd", "a\tb\nc\nd"), ("\u200bAn\ufeff\u00ad", "An"), ("\u202egnp.exe", "gnp.exe"),
    ("\x07\x1b[31mđỏ", "[31mđỏ"), ("\u3164\u2800", ""), ("a\ud800b", "ab"), ("👨\u200d👩\u200d👧 ❤️", "👨\u200d👩\u200d👧 ❤️"),
    ("n\u200dg", "ng"), ("日本語 Ελλάδα", "日本語 Ελλάδα")])
def test_clean_text(raw, want):
    assert clean_text(raw) == want and clean_text(want) == want


def test_vietnamese_typed_on_mac_becomes_normal():
    text = "Nguyễn Thị Ước Đặng Tuệ Ẩn"
    assert clean_text(unicodedata.normalize("NFD", text)) == text


def test_stacked_marks_are_cut():
    assert len(clean_text("Z" + "\u0301" * 200 + "a" + "\u0336" * 50)) <= 6


def test_passwords_are_never_changed():
    assert raw_str("ma\u200bt khẩu") == "ma\u200bt khẩu" and as_str("ma\u200bt") == "mat"


@pytest.mark.parametrize("ok", ["An", "Nguyễn Văn An", "  Lê   Thị  B ", "O'Brien", "Jean-Luc", "TS. Trần Đức", "山田 太郎", "Đỗ Ý"])
def test_real_names(ok):
    assert person_name(ok) == one_line(ok)


@pytest.mark.parametrize("bad", ["", " ", "A", "12345", "An 123", "!!!", "😀😀", "An 😀", "<b>An</b>", "http://x.vn", "a@x.vn", "\u200b\u200b", "- -", "x" * 81, None, 5, ["An"]])
def test_junk_names(bad):
    assert person_name(bad) is None


def test_has_words_and_phone_digits():
    assert has_words("Vé 1") and has_words("1989") and not has_words("!!! ???") and not has_words("😀😀😀")
    assert not has_words("W" * 41) and has_words("https://x.vn/" + "a" * 60, longest=None)
    assert is_phone("0912345678") and not is_phone("09１２３４５６７８") and not is_phone("09٣٣٣٣٣٣٣٣")


@pytest.mark.parametrize("title", ["!!!!!!", "😀😀😀😀", "W" * 120, "\u200b\u200b\u200b\u200b"])
def test_event_title_must_be_readable(auth_db, title):
    from fastapi import HTTPException

    from app.schemas.manage import OrgEventIn
    from app.services.manage import validate_event_form

    with pytest.raises(HTTPException) as e:
        validate_event_form(auth_db, OrgEventIn(title=title, category="nhac-song", city="Hà Nội", venue="Nhà hát Lớn", date="2099-01-01", startTime="19:00",
                                                endTime="21:00", description="Một đêm nhạc thật dài và hay."))
    assert e.value.status_code == 400 and "Tên sự kiện" in e.value.detail
