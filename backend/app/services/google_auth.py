"""Kiểm tra ID token do nút "Đăng nhập bằng Google" trả về (https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

Token được Google ký bằng RS256; máy chủ tự kiểm tra chữ ký bằng khoá công khai của Google, không cần client secret."""
import logging

import jwt
from fastapi import HTTPException

from app.config.settings import settings

log = logging.getLogger("ticketnhip.auth")
ISSUERS = ("https://accounts.google.com", "accounts.google.com")
BAD_TOKEN = "Không xác minh được tài khoản Google. Vui lòng thử lại."
GOOGLE_DOWN = "Chưa kết nối được tới Google. Vui lòng thử lại sau."
DISABLED = "Đăng nhập bằng Google chưa được bật"

_keys = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", lifespan=3600, timeout=5)


def verify(credential: str) -> dict:
    """Token hợp lệ → {sub, email, name}; sai chữ ký / sai ứng dụng / hết hạn / email chưa xác minh → 401"""
    if not settings.google_client_id:
        raise HTTPException(404, DISABLED)
    try:
        key = _keys.get_signing_key_from_jwt(credential).key
        claims = jwt.decode(credential, key, algorithms=["RS256"], audience=settings.google_client_id, leeway=10,
                            options={"require": ["exp", "iat", "aud", "iss", "sub"]})
    except jwt.PyJWKClientConnectionError:
        log.error("Không tải được khoá công khai của Google")
        raise HTTPException(503, GOOGLE_DOWN) from None
    except jwt.PyJWTError:
        raise HTTPException(401, BAD_TOKEN) from None
    if claims["iss"] not in ISSUERS or claims.get("email_verified") is not True or not claims.get("email"):
        raise HTTPException(401, BAD_TOKEN)
    return {"sub": claims["sub"], "email": claims["email"], "name": claims.get("name") or ""}
