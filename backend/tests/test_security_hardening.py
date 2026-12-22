"""Giới hạn số lần gọi API + header bảo mật (checklist pentest mục 2, 9, 13, 14, 18)"""
from datetime import timedelta

import pytest
from fastapi import HTTPException

from app.middlewares.ratelimit import RequestQuota, chatbot_quota, forgot_quota
from app.middlewares.security_headers import HEADERS


def test_quota_blocks_then_reopens_after_window():
    now = [0.0]
    q = RequestQuota(2, timedelta(seconds=60), clock=lambda: now[0])
    q.hit("a"), q.hit("a")
    with pytest.raises(HTTPException) as e:
        q.hit("a")
    assert e.value.status_code == 429 and e.value.headers["Retry-After"] == "60"
    q.hit("b")  # IP khác không bị ảnh hưởng
    now[0] = 60.0
    q.hit("a")


def test_forgot_password_is_limited(c):
    body = {"identifier": "khong-co@x.vn"}
    for _ in range(forgot_quota.max_calls):
        assert c.post("/api/auth/forgot", json=body).status_code == 200
    r = c.post("/api/auth/forgot", json=body)
    assert r.status_code == 429 and "thử lại" in r.json()["error"] and int(r.headers["Retry-After"]) > 0


def test_chatbot_is_limited(c):
    for _ in range(chatbot_quota.max_calls):
        chatbot_quota.hit("testclient")
    assert c.post("/api/chatbot", json={"message": "xin chào"}).status_code == 429


@pytest.mark.parametrize("method,path,status", [("GET", "/api/auth/me", 200), ("GET", "/api/khong-co", 404), ("POST", "/api/auth/login", 415)])
def test_security_headers_on_every_response(c, method, path, status):
    r = c.request(method, path)
    assert r.status_code == status
    assert {k: r.headers.get(k) for k in HEADERS} == HEADERS
