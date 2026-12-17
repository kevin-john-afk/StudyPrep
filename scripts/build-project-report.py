#!/usr/bin/env python3
"""Build the printable seven-page DOCX from docs/PROJECT_REPORT.md."""
from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "PROJECT_REPORT.md"
OUTPUT = ROOT / "docs" / "PROJECT_REPORT.docx"
PURPLE = "5B37C8"
DARK = "281940"
MUTED = "756981"
PALE = "F3EDFD"
GOLD = "FFF6E9"


def shade(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_text(cell, text: str, *, bold=False, color=DARK, size=8.5) -> None:
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_after = Pt(2)
    paragraph.paragraph_format.space_before = Pt(2)
    run = paragraph.add_run(text.strip())
    run.bold = bold
    run.font.name = "Aptos"
    run.font.size = Pt(size)
    run.font.color.rgb = RGBColor.from_string(color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    tc_pr = cell._tc.get_or_add_tcPr()
    margins = tc_pr.find(qn("w:tcMar"))
    if margins is None:
        margins = OxmlElement("w:tcMar")
        tc_pr.append(margins)
    for edge in ("top", "start", "bottom", "end"):
        node = OxmlElement(f"w:{edge}")
        node.set(qn("w:w"), "75")
        node.set(qn("w:type"), "dxa")
        margins.append(node)


def add_page_field(paragraph) -> None:
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = " PAGE "
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = "1"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend([begin, instruction, separate, text, end])
    run.font.name = "Aptos"
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string(MUTED)


def set_repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def add_inline(paragraph, text: str) -> None:
    token_re = re.compile(r"(\*\*.+?\*\*|`.+?`|\*[^*]+?\*|\[[^\]]+\]\([^)]+\))")
    cursor = 0
    for match in token_re.finditer(text):
        if match.start() > cursor:
            paragraph.add_run(text[cursor:match.start()])
        token = match.group(0)
        if token.startswith("**"):
            run = paragraph.add_run(token[2:-2])
            run.bold = True
        elif token.startswith("`"):
            run = paragraph.add_run(token[1:-1])
            run.font.name = "Aptos Mono"
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor.from_string(PURPLE)
        elif token.startswith("*"):
            run = paragraph.add_run(token[1:-1])
            run.italic = True
        else:
            label, url = re.match(r"\[([^\]]+)\]\(([^)]+)\)", token).groups()
            relationship_id = paragraph.part.relate_to(
                url, RT.HYPERLINK, is_external=True
            )
            hyperlink = OxmlElement("w:hyperlink")
            hyperlink.set(qn("r:id"), relationship_id)
            hyperlink_run = OxmlElement("w:r")
            properties = OxmlElement("w:rPr")
            font = OxmlElement("w:rFonts")
            font.set(qn("w:ascii"), "Aptos")
            font.set(qn("w:hAnsi"), "Aptos")
            properties.append(font)
            color = OxmlElement("w:color")
            color.set(qn("w:val"), PURPLE)
            properties.append(color)
            underline = OxmlElement("w:u")
            underline.set(qn("w:val"), "single")
            properties.append(underline)
            hyperlink_run.append(properties)
            label_node = OxmlElement("w:t")
            label_node.text = label
            hyperlink_run.append(label_node)
            hyperlink.append(hyperlink_run)
            paragraph._p.append(hyperlink)
        cursor = match.end()
    if cursor < len(text):
        paragraph.add_run(text[cursor:])
    for run in paragraph.runs:
        run.font.name = run.font.name or "Aptos"
        if run.font.size is None:
            run.font.size = Pt(9.5)
        if run.font.color.rgb is None:
            run.font.color.rgb = RGBColor.from_string(DARK)


def make_table(document: Document, lines: list[str]) -> None:
    rows = []
    for line in lines:
        cells = [part.strip() for part in line.strip().strip("|").split("|")]
        if cells and all(re.fullmatch(r":?-{3,}:?", cell.replace(" ", "")) for cell in cells):
            continue
        rows.append(cells)
    if not rows:
        return
    columns = max(len(row) for row in rows)
    table = document.add_table(rows=0, cols=columns)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    table.autofit = True
    for row_index, values in enumerate(rows):
        row = table.add_row()
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        for column in range(columns):
            value = values[column] if column < len(values) else ""
            cell = row.cells[column]
            if row_index == 0:
                shade(cell, PURPLE)
                set_cell_text(cell, value, bold=True, color="FFFFFF", size=8)
            else:
                if row_index % 2 == 0:
                    shade(cell, "FAF8FD")
                set_cell_text(cell, value, size=8)
        if row_index == 0:
            set_repeat_table_header(row)
    document.add_paragraph().paragraph_format.space_after = Pt(1)


def main() -> None:
    markdown = SOURCE.read_text(encoding="utf-8")
    document = Document()
    section = document.sections[0]
    section.top_margin = Inches(0.62)
    section.bottom_margin = Inches(0.62)
    section.left_margin = Inches(0.68)
    section.right_margin = Inches(0.68)
    section.header_distance = Inches(0.3)
    section.footer_distance = Inches(0.32)

    styles = document.styles
    normal = styles["Normal"]
    normal.font.name = "Aptos"
    normal.font.size = Pt(9.5)
    normal.font.color.rgb = RGBColor.from_string(DARK)
    normal.paragraph_format.space_after = Pt(4)
    normal.paragraph_format.line_spacing = 1.04
    for name, size in [("Heading 1", 21), ("Heading 2", 13), ("Heading 3", 10.5)]:
        style = styles[name]
        style.font.name = "Aptos Display"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(PURPLE if name != "Heading 1" else DARK)
        style.paragraph_format.space_before = Pt(7)
        style.paragraph_format.space_after = Pt(4)
        style.paragraph_format.keep_with_next = True

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = header.add_run("STUDYPREP  ·  TRACK B  ·  PROJECT REPORT")
    run.font.name = "Aptos"
    run.font.size = Pt(8)
    run.font.bold = True
    run.font.color.rgb = RGBColor.from_string(MUTED)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("26 November 2026  ·  Assessment prototype  ·  Page ")
    add_page_field(footer)

    document.core_properties.title = "StudyPrep — Track B Project Report"
    document.core_properties.subject = "Expo React Native local-first study application"
    document.core_properties.author = "StudyPrep project team — complete roster in team evidence workbook"
    document.core_properties.keywords = "StudyPrep, Expo, React Native, MongoDB, Gemini, project report"

    lines = markdown.splitlines()
    index = 0
    in_code = False
    code_lines: list[str] = []
    page_break_before = (
        "3. Product design and workflows",
        "4. Architecture and implementation",
        "5. AI design, privacy, and validation",
        "6. Testing and evidence",
        "7. Risks, fixes, and limitations",
        "8. Setup and demonstration",
    )
    while index < len(lines):
        line = lines[index]
        if line.strip().startswith("```"):
            if in_code:
                p = document.add_paragraph()
                p.paragraph_format.left_indent = Inches(0.16)
                p.paragraph_format.space_before = Pt(2)
                p.paragraph_format.space_after = Pt(5)
                ppr = p._p.get_or_add_pPr()
                shd = OxmlElement("w:shd")
                shd.set(qn("w:fill"), "F5F2F8")
                ppr.append(shd)
                run = p.add_run("\n".join(code_lines))
                run.font.name = "Aptos Mono"
                run.font.size = Pt(8)
                run.font.color.rgb = RGBColor.from_string(DARK)
                code_lines.clear()
                in_code = False
            else:
                in_code = True
                code_lines.clear()
            index += 1
            continue
        if in_code:
            code_lines.append(line)
            index += 1
            continue
        if line.startswith("# "):
            title = document.add_paragraph(style="Title")
            title.paragraph_format.space_before = Pt(20)
            title.paragraph_format.space_after = Pt(10)
            title.paragraph_format.keep_with_next = True
            title_run = title.add_run(line[2:].strip())
            title_run.font.name = "Aptos Display"
            title_run.font.size = Pt(25)
            title_run.font.bold = True
            title_run.font.color.rgb = RGBColor.from_string(DARK)
            index += 1
            continue
        if line.startswith("## "):
            heading_text = line[3:].strip()
            if heading_text in page_break_before:
                document.add_page_break()
            paragraph = document.add_paragraph(style="Heading 2")
            add_inline(paragraph, heading_text)
            index += 1
            continue
        if line.startswith("### "):
            paragraph = document.add_paragraph(style="Heading 3")
            add_inline(paragraph, line[4:].strip())
            index += 1
            continue
        if line.strip() == "---":
            paragraph = document.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(2)
            ppr = paragraph._p.get_or_add_pPr()
            p_bdr = OxmlElement("w:pBdr")
            bottom = OxmlElement("w:bottom")
            bottom.set(qn("w:val"), "single")
            bottom.set(qn("w:sz"), "8")
            bottom.set(qn("w:space"), "2")
            bottom.set(qn("w:color"), PURPLE)
            p_bdr.append(bottom)
            ppr.append(p_bdr)
            index += 1
            continue
        if line.lstrip().startswith("|"):
            table_lines = []
            while index < len(lines) and lines[index].lstrip().startswith("|"):
                table_lines.append(lines[index])
                index += 1
            make_table(document, table_lines)
            continue
        if line.startswith("- "):
            paragraph = document.add_paragraph(style="List Bullet")
            paragraph.paragraph_format.space_after = Pt(1)
            add_inline(paragraph, line[2:].strip())
            index += 1
            continue
        if re.match(r"^\d+\.\s", line):
            paragraph = document.add_paragraph(style="List Number")
            paragraph.paragraph_format.space_after = Pt(2)
            add_inline(paragraph, re.sub(r"^\d+\.\s", "", line))
            index += 1
            continue
        if not line.strip():
            index += 1
            continue
        paragraph = document.add_paragraph()
        add_inline(paragraph, line.strip())
        index += 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    document.save(OUTPUT)
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
