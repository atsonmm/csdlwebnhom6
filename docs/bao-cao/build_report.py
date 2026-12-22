"""Dựng báo cáo LaTeX: chuyển các tài liệu Markdown của dự án thành các chương auto-*.tex rồi biên dịch bằng XeLaTeX.

    cd docs/bao-cao
    python build_report.py            # sinh chương + biên dịch main.pdf (2 lượt)
    python build_report.py --no-pdf   # chỉ sinh chương

Số liệu trong các chương auto-* lấy NGUYÊN VĂN từ database/docs/*.md (đã kiểm chứng bằng lệnh thật), nên khi số liệu đổi chỉ cần sửa
tài liệu gốc rồi chạy lại. Phần viết tay: chuong/00-*.tex, mo-dau, c1..c5, ket-luan, tai-lieu.
Các biên bản thành Phụ lục: AI_USAGE.md là Phụ lục A; các tài liệu còn lại là các mục của Phụ lục B (cấp "section").
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

from md2tex import convert

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent  # thư mục ticketnhip/
DOCS = ROOT / "database" / "docs"

# (file, tiêu đề, nhãn, nguồn, cấp): "chapter" = Phụ lục riêng (A), "section" = một mục của Phụ lục B "Minh chứng chi tiết".
CHAPTERS = [
    ("auto-du-lieu-lon", "Dữ liệu lớn và quy mô", "pl:dulieu", [DOCS / "du-lieu-lon.md"], "section"),
    ("auto-truy-van", "Truy vấn SQL và view", "pl:truyvan", [DOCS / "truy-van.md"], "section"),
    ("auto-giao-dich", "Transaction và xử lý đồng thời", "pl:giaodich", [DOCS / "giao-dich-dong-thoi.md"], "section"),
    ("auto-hieu-nang", "Chỉ mục và hiệu năng", "pl:hieunang", [DOCS / "hieu-nang.md"], "section"),
    ("auto-migration-sao-luu", "Migration, sao lưu và khôi phục", "pl:migration",
     [DOCS / "migration-0006.md", DOCS / "migration-0006-proof.md", DOCS / "sao-luu-khoi-phuc.md"], "section"),
    ("auto-chatbot", "Chatbot AI tích hợp", "pl:chatbot", [DOCS / "chatbot.md"], "section"),
    ("auto-trien-khai", "Triển khai Docker và kiến trúc ba máy ảo", "pl:trienkhai", [ROOT / "docs" / "TRIEN_KHAI_DOCKER.md"],
     "section"),
    ("auto-ai-usage", "Sử dụng AI trong dự án", "pl:ai", [ROOT / "AI_USAGE.md"], "chapter"),
]


def first_heading(md: str) -> str:
    return next((m.group(1) for m in re.finditer(r"^#\s+(.*)$", md, re.M)), "")


def main() -> None:
    (HERE / "chuong").mkdir(exist_ok=True)
    for name, title, label, sources, top in CHAPTERS:
        parts = []
        for i, src in enumerate(sources):
            md = src.read_text(encoding="utf-8")
            if i > 0:  # tài liệu thứ hai trở đi thành một mục của chương
                md = re.sub(r"^#\s+", "## ", md, count=1, flags=re.M)
            parts.append(md)
        tex = convert("\n\n".join(parts), title, top)
        tex = tex.replace(f"\\{top}{{{title}}}", f"\\{top}{{{title}}}\n\\label{{{label}}}", 1)
        (HERE / "chuong" / f"{name}.tex").write_text(tex, encoding="utf-8", newline="\n")
        print("chương", name, f"({len(tex)} ký tự)")
    shutil.copyfile(DOCS / "erd.pdf", HERE / "hinh" / "erd.pdf")  # ERD vector mới nhất
    if "--no-pdf" in sys.argv:
        return
    for _ in range(3):  # 3 lượt: mục lục, danh mục hình/bảng, khung bìa (tikz overlay)
        r = subprocess.run(["xelatex", "-interaction=nonstopmode", "-halt-on-error", "main.tex"], cwd=HERE, capture_output=True,
                           text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            print(r.stdout[-3000:])
            sys.exit("xelatex lỗi — xem main.log")
    print("Đã tạo", HERE / "main.pdf")


if __name__ == "__main__":
    main()
