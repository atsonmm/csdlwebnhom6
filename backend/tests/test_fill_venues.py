"""Điền địa điểm cho sự kiện mẫu đang có trong CSDL: python -m app.fill_venues"""
import json

from app.fill_venues import BLANK, OLD_NAME, fill, rename
from app.models.catalog import Event
from app.seed import CATALOG_FILE
from app.seed_ha_an_huy import DEMO
from tests.conftest import event_kwargs

SAMPLE = {"slug": "mau", "venue": "Nhà hát Mới", "address": "Phường Cửa Nam, Hà Nội", "hostName": "Đoàn Mới",
          "searchText": "mau ha noi nha hat moi nhac song", "description": ["Giữ câu này.", "Diễn tại Nhà hát Mới."]}


def test_sample_catalog_has_no_blanks_left():
    assert not BLANK.search(CATALOG_FILE.read_text(encoding="utf-8"))


def test_fills_only_blanks_of_sample_events(db, make_category):
    blank = {"venue": "Nhà hát [ĐỊA ĐIỂM]", "address": "[ĐỊA CHỈ], Hà Nội", "host_name": "[BAN TỔ CHỨC]",
             "description": ["Câu đã sửa tay.", "Diễn tại Nhà hát [ĐỊA ĐIỂM]."]}
    ev = Event(**event_kwargs(make_category.id, slug="mau", **{**blank, "address": "Số 5, Hà Nội"}))
    other = Event(**event_kwargs(make_category.id, slug="khong-phai-mau", **blank))
    ev.street = "[ĐỊA CHỈ], Hà Nội"
    db.add_all([ev, other])
    db.flush()
    catalog = json.loads(json.dumps({"events": [SAMPLE]}))

    assert fill(db, catalog, dry_run=True) == ["mau"] and ev.venue == blank["venue"]
    assert fill(db, catalog) == ["mau"]
    assert (ev.venue, ev.host_name, ev.search_text) == ("Nhà hát Mới", "Đoàn Mới", SAMPLE["searchText"])
    assert ev.address == "Số 5, Hà Nội" and ev.street == SAMPLE["address"]  # ô đã có nội dung thật thì giữ
    assert ev.description == ["Câu đã sửa tay.", "Diễn tại Nhà hát Mới."]
    assert other.venue == blank["venue"]
    assert fill(db, catalog) == []


def test_fills_the_description_when_it_starts_with_the_simulated_event_line(db, make_category):
    ev = Event(**event_kwargs(make_category.id, slug="mau", description=[DEMO, "Câu đã sửa tay.", "Diễn tại Nhà hát [ĐỊA ĐIỂM]."]))
    db.add(ev)
    db.flush()
    assert fill(db, {"events": [SAMPLE]}) == ["mau"]
    assert ev.description == [DEMO, "Câu đã sửa tay.", "Diễn tại Nhà hát Mới."]


def test_renames_the_old_platform_name_in_sample_events_only(db, make_category):
    text = {"host_bio": f"Đối tác của {OLD_NAME}.", "description": [f"Bán qua {OLD_NAME}.", "Giữ câu này."], "notes": ["Giữ."]}
    ev = Event(**event_kwargs(make_category.id, slug="mau", **text))
    other = Event(**event_kwargs(make_category.id, slug="khong-phai-mau", **text))
    db.add_all([ev, other])
    db.flush()
    assert rename(db, {"events": [SAMPLE]}, dry_run=True) == ["mau"] and OLD_NAME in ev.host_bio
    assert rename(db, {"events": [SAMPLE]}) == ["mau"]
    assert (ev.host_bio, ev.description, ev.notes) == ("Đối tác của TicketNow.", ["Bán qua TicketNow.", "Giữ câu này."], ["Giữ."])
    assert OLD_NAME in other.host_bio
    assert rename(db, {"events": [SAMPLE]}) == []
