"""Ảnh thật cho test (máy chủ giải mã cả ảnh nên vài byte đầu đúng là chưa đủ)"""
import io

from PIL import Image


def make(fmt: str, size: tuple[int, int] = (64, 64)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, "#1f4d3a").save(out, fmt)
    return out.getvalue()


PNG, JPG, WEBP = make("PNG"), make("JPEG"), make("WEBP")
