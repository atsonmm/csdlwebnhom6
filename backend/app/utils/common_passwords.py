"""Mật khẩu quá phổ biến: những thứ bị thử đầu tiên khi dò mật khẩu (checklist pentest: Weak Password Policy)"""
import re

# Từ gốc: bị chặn cả khi chỉ thêm số / ký hiệu ở hai đầu, vd. matkhau123, Password1!, 123abc456
WORDS = frozenset("""
a aa abc abcd abcde abcdef abcdefg abcdefgh aaa qwe qwer qwert qwerty qwertyui qwertyuiop qwertyuiopasdfghjklzxcvbnm asd asdf asdfgh asdfghjk asdfghjkl
zxc zxcv zxcvbn zxcvbnm qazwsx qazwsxedc 1q2w3e4r 1q2w3e4r5t 1qaz2wsx 1qaz2wsx3edc q1w2e3r4 q1w2e3r4t5 zaq12wsx
password passwd pass passw0rd p@ssw0rd p@ssword pa55word matkhau matkhaucuatoi mat_khau khongco khongnho khongbiet
admin administrator root user guest test demo login welcome letmein changeme default secret master superman batman dragon monkey
football baseball basketball sunshine princess iloveyou iloveu loveyou trustno1 starwars pokemon computer internet samsung iphone google facebook zalo
anhyeuem emyeuanh yeuem yeuanh anhnhoem emnhoanh toiyeuban vietnam vietnamvodich hanoi saigon sinhvien hocsinh giadinh conyeu meyeucon
ticketnow ticketnhip
""".split())


def is_common(pw: str) -> bool:
    low = pw.lower()
    if low.isdigit() or len(set(low)) <= 2:  # 12345678, 01012005, aaaaaaaa, abababab
        return True
    return low in WORDS or re.sub(r"^[\W\d_]+|[\W\d_]+$", "", low) in WORDS
