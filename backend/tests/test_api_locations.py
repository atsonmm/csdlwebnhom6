"""GET /api/locations/provinces và /api/locations/provinces/{code}/wards (công khai, dữ liệu migration 0010)"""
import pytest


def test_provinces_sorted_with_short_name(client, schema):
    r = client.get("/api/locations/provinces")
    assert r.status_code == 200
    provinces = r.json()["provinces"]
    assert len(provinces) == 34
    assert set(provinces[0]) == {"code", "name", "shortName"}
    by_code = {p["code"]: p for p in provinces}
    assert by_code[1] == {"code": 1, "name": "Thành phố Hà Nội", "shortName": "Hà Nội"}
    assert by_code[79]["shortName"] == "TP.HCM"


def test_wards_of_ha_noi(client, schema):
    r = client.get("/api/locations/provinces/1/wards")
    assert r.status_code == 200
    wards = r.json()["wards"]
    assert len(wards) == 126
    assert set(wards[0]) == {"code", "name"}
    assert {"code": 4, "name": "Phường Ba Đình"} in wards


@pytest.mark.parametrize("code", ["abc", "99", "0", "-1", "100000000000"])
def test_unknown_province_404(client, schema, code):
    r = client.get(f"/api/locations/provinces/{code}/wards")
    assert r.status_code == 404 and r.json() == {"error": "Không tìm thấy tỉnh / thành phố"}
