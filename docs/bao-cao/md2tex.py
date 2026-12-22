"""Chuyển các tài liệu Markdown của dự án (database/docs/*.md) sang LaTeX cho báo cáo cuối kỳ.

    python md2tex.py <file.md> <chuong.tex> "<Tên chương>"

Hỗ trợ đúng những gì tài liệu dùng: tiêu đề, đoạn văn, danh sách lồng nhau, bảng, khối mã, trích dẫn, **đậm**, *nghiêng*,
`mã nội dòng`, liên kết. Số liệu được giữ nguyên từ tài liệu gốc — không gõ lại bằng tay.
"""
import re
import sys
from pathlib import Path

SPECIAL = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#", "_": r"\_", "{": r"\{", "}": r"\}",
           "~": r"\textasciitilde{}", "^": r"\textasciicircum{}",
           '"': r"\textquotedbl{}"}  # babel tiếng Việt coi " là ký tự đặc biệt
MATH = {"⇔": r"$\Leftrightarrow$", "≥": r"$\geq$", "≤": r"$\leq$", "→": r"$\rightarrow$", "←": r"$\leftarrow$", "≈": r"$\approx$",
        "≠": r"$\neq$", "↔": r"$\leftrightarrow$", "⇒": r"$\Rightarrow$", "∈": r"$\in$", "−": "-", "…": r"\ldots{}", "✅": "", "☑": "",
        "☐": ""}
CODE_ASCII = {"⇔": "<=>", "≥": ">=", "≤": "<=", "→": "->", "←": "<-", "≈": "~=", "≠": "!=", "↔": "<->", "⇒": "=>", "─": "-",
              "━": "=", "▶": ">", "◀": "<", "▲": "^", "▼": "v", "│": "|", "┌": "+", "┐": "+", "└": "+", "┘": "+", "├": "+",
              "┤": "+", "∈": "in", "−": "-", "…": "...", "·": "-", "→": "->"}
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF\ufe0f\u200d]")


def esc(s: str) -> str:
    return "".join(SPECIAL.get(c, c) for c in s)


def inline(s: str) -> str:
    s = EMOJI.sub("", s)
    holders: list[str] = []

    def hold(tex: str) -> str:
        holders.append(tex)
        return f"\x00{len(holders) - 1}\x00"

    def code(m):
        t = m.group(1)
        for k, v in CODE_ASCII.items():
            t = t.replace(k, v)
        return hold(r"\texttt{" + esc(t).replace(r"\_", r"\_\allowbreak{}").replace("/", r"/\allowbreak{}") + "}")

    s = re.sub(r"`([^`]+)`", code, s)
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", s)
    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", lambda m: hold(esc(m.group(1))) if m.group(2).startswith(("http", "#")) is False and "/" not in m.group(2) else hold(esc(m.group(1))), s)
    s = esc(s)
    for k, v in MATH.items():
        s = s.replace(k, v)
    s = re.sub(r"\*\*(.+?)\*\*", r"\\textbf{\1}", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)([^*]+?)(?<!\s)\*(?![\w*])", r"\\emph{\1}", s)
    return re.sub("\x00(\\d+)\x00", lambda m: holders[int(m.group(1))], s)


def table(rows: list[str]) -> str:
    cells = [[c.strip() for c in re.split(r"(?<!\\)\|", r.strip().strip("|"))] for r in rows if not re.match(r"^\s*\|?\s*:?-{2,}", r)]
    n = max(len(r) for r in cells)
    cells = [r + [""] * (n - len(r)) for r in cells]
    lens = [max(6, min(60, sum(len(r[i]) for r in cells) / len(cells))) for i in range(n)]
    tot = sum(lens)
    spec = "".join(f"p{{{0.97 * l / tot:.3f}\\linewidth}}" for l in lens)
    out = [r"{\footnotesize\setlength{\tabcolsep}{3pt}\renewcommand{\arraystretch}{1.15}", rf"\begin{{longtable}}{{@{{}}{spec}@{{}}}}", r"\toprule"]
    out.append(" & ".join(r"\textbf{" + inline(c) + "}" if c else "" for c in cells[0]) + r" \\ \midrule \endhead")
    for r in cells[1:]:
        out.append(" & ".join(inline(c) for c in r) + r" \\")
    out += [r"\bottomrule", r"\end{longtable}}"]
    return "\n".join(out)


def convert(md: str, title: str, top: str = "chapter") -> str:
    """top = "chapter" (mặc định) hoặc "section": khi là "section" mọi tiêu đề bên trong hạ một cấp (dùng cho Phụ lục B)."""
    lines = md.splitlines()
    out: list[str] = [rf"\{top}{{{inline(title)}}}"]
    shift = 1 if top == "section" else 0
    levels = ["chapter", "section", "subsection", "subsubsection", "paragraph", "paragraph"]
    i, n, first_h1 = 0, len(lines), True
    stack: list[tuple[int, str]] = []  # (indent, "itemize" | "enumerate")
    para: list[str] = []

    def flush_para():
        if para:
            out.append(inline(" ".join(para)) + "\n")
            para.clear()

    def close_lists(to: int = -1):
        while stack and stack[-1][0] > to:
            out.append(rf"\end{{{stack.pop()[1]}}}")

    def is_item(l):
        return re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", l)

    while i < n:
        line = lines[i]
        if line.strip().startswith("```"):
            flush_para()
            close_lists()
            i += 1
            buf = []
            while i < n and not lines[i].strip().startswith("```"):
                t = lines[i]
                for k, v in CODE_ASCII.items():
                    t = t.replace(k, v)
                buf.append(EMOJI.sub("", t))
                i += 1
            i += 1
            out += [r"\begin{Verbatim}[breaklines=true,breakanywhere=true,fontsize=\scriptsize,frame=single,framesep=2mm]", *buf, r"\end{Verbatim}"]
            continue
        h = re.match(r"^(#{1,6})\s+(.*)$", line)
        if h:
            flush_para()
            close_lists()
            lvl, txt = len(h.group(1)), h.group(2).strip()
            if lvl == 1 and first_h1:
                first_h1 = False
            else:
                cmd = levels[min(5, max(1, lvl - 1 if lvl > 1 else 1) + shift)]
                out.append(rf"\{cmd}{{{inline(txt)}}}")
            i += 1
            continue
        if re.match(r"^\s*\|", line):
            flush_para()
            rows = []
            while i < n and re.match(r"^\s*\|", lines[i]):
                rows.append(lines[i])
                i += 1
            out.append(table(rows))
            continue
        if re.match(r"^\s*(-{3,}|\*{3,})\s*$", line):
            flush_para()
            i += 1
            continue
        if line.startswith(">"):
            flush_para()
            q = []
            while i < n and lines[i].startswith(">"):
                q.append(lines[i].lstrip(">").strip())
                i += 1
            out.append(r"\begin{quote}" + inline(" ".join(x for x in q if x)) + r"\end{quote}")
            continue
        m = is_item(line)
        if m:
            flush_para()
            indent, kind = len(m.group(1)), ("enumerate" if m.group(2)[0].isdigit() else "itemize")
            while stack and stack[-1][0] > indent:
                out.append(rf"\end{{{stack.pop()[1]}}}")
            if not stack or stack[-1][0] < indent:
                stack.append((indent, kind))
                out.append(rf"\begin{{{kind}}}[nosep]")
            out.append(r"\item " + inline(m.group(3)))
            i += 1
            continue
        if not line.strip():
            flush_para()
            j = i + 1
            while j < n and not lines[j].strip():
                j += 1
            if stack and not (j < n and (is_item(lines[j]) or re.match(r"^\s{2,}\S", lines[j]))):
                close_lists()
            i += 1
            continue
        if stack and re.match(r"^\s{2,}\S", line):  # dòng nối tiếp của mục danh sách
            out.append(inline(line.strip()))
            i += 1
            continue
        close_lists()
        para.append(line.strip())
        i += 1
    flush_para()
    close_lists()
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    src, dst, title = sys.argv[1:4]
    Path(dst).write_text(convert(Path(src).read_text(encoding="utf-8"), title), encoding="utf-8", newline="\n")
    print("ok", dst)
