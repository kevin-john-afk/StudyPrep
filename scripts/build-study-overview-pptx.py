from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "StudyPrep_Project_Overview.pptx"
ICON = ROOT / "assets" / "icon.png"
TECH_LOGOS = ROOT / "docs" / "assets" / "tech-logos"
ILLUSTRATIONS = ROOT / "docs" / "assets" / "illustrations"

# StudyPrep palette: deep navy, violet, warm white, and mint.
NAVY = "15233D"
NAVY_2 = "203452"
PURPLE = "5B37C8"
PURPLE_2 = "7654D6"
LAVENDER = "F1ECFB"
LAVENDER_2 = "E6DDFC"
MINT = "E7F4EF"
GREEN = "278568"
GOLD = "F7EBCB"
AMBER = "8B6416"
WHITE = "FFFFFF"
PAPER = "FAF9FC"
INK = "25243A"
MUTED = "6E6B7E"
BORDER = "E5E0ED"
PALE_BLUE = "EAF1F8"

SW, SH = 13.333, 7.5
FONT = "Aptos"
FONT_HEAD = "Aptos Display"


def rgb(value):
    return RGBColor.from_string(value)


def set_background(slide, color):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = rgb(color)


def add_box(slide, x, y, w, h, fill, radius=True, line=None, width=1):
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(
        kind, Inches(x), Inches(y), Inches(w), Inches(h)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(fill)
    if line:
        shape.line.color.rgb = rgb(line)
        shape.line.width = Pt(width)
    else:
        shape.line.fill.background()
    return shape


def add_circle(slide, x, y, d, fill, line=None):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(fill)
    if line:
        shape.line.color.rgb = rgb(line)
    else:
        shape.line.fill.background()
    return shape


def add_icon(slide, name, x, y, size, theme="purple"):
    path = ILLUSTRATIONS / f"{name}-{theme}.png"
    slide.shapes.add_picture(str(path), Inches(x), Inches(y),
                             width=Inches(size), height=Inches(size))


def add_icon_badge(slide, name, x, y, d, fill, theme="purple"):
    add_circle(slide, x, y, d, fill)
    icon_size = d * 0.56
    add_icon(slide, name, x + (d - icon_size) / 2,
             y + (d - icon_size) / 2, icon_size, theme)


def add_brand_tile(slide, x, y, w, label, logo, theme_fill=WHITE):
    add_box(slide, x, y, w, 1.18, theme_fill, radius=True, line=BORDER, width=0.7)
    mark = 0.50
    slide.shapes.add_picture(
        str(TECH_LOGOS / f"{logo}.png"),
        Inches(x + (w - mark) / 2), Inches(y + 0.15),
        width=Inches(mark), height=Inches(mark),
    )
    add_text(slide, x + 0.05, y + 0.73, w - 0.10, 0.25, label,
             size=8.4, color=INK, bold=True, align=PP_ALIGN.CENTER,
             valign=MSO_ANCHOR.MIDDLE)


def add_text(
    slide,
    x,
    y,
    w,
    h,
    text,
    size=16,
    color=INK,
    bold=False,
    font=FONT,
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    margin=0,
    italic=False,
):
    shape = slide.shapes.add_textbox(
        Inches(x), Inches(y), Inches(w), Inches(h)
    )
    tf = shape.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = Inches(margin)
    tf.margin_right = Inches(margin)
    tf.margin_top = Inches(margin)
    tf.margin_bottom = Inches(margin)
    tf.vertical_anchor = valign
    for i, line in enumerate(str(text).split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line
        p.alignment = align
        p.space_before = Pt(0)
        p.space_after = Pt(0)
        p.font.name = font
        p.font.size = Pt(size)
        p.font.bold = bold
        p.font.italic = italic
        p.font.color.rgb = rgb(color)
    return shape


def add_pill(slide, x, y, w, h, text, fill, color=PURPLE, size=10, line=None):
    add_box(slide, x, y, w, h, fill, radius=True, line=line)
    add_text(
        slide, x + 0.04, y + 0.01, w - 0.08, h - 0.02, text,
        size=size, color=color, bold=True, align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )


def add_logo_chip(slide, x, y, w, label, logo, size=7.6):
    """Small brand-mark chip for the main technologies on the stack slide."""
    add_box(slide, x, y, w, 0.52, WHITE, radius=True, line=BORDER, width=0.7)
    slide.shapes.add_picture(
        str(TECH_LOGOS / f"{logo}.png"),
        Inches(x + 0.08), Inches(y + 0.12),
        width=Inches(0.28), height=Inches(0.28),
    )
    add_text(
        slide, x + 0.43, y + 0.06, w - 0.49, 0.40, label,
        size=size, color=INK, bold=True, valign=MSO_ANCHOR.MIDDLE,
    )


def add_bullet(slide, x, y, w, text, color=INK, dot=PURPLE, size=15, h=0.42):
    add_circle(slide, x, y + 0.11, 0.10, dot)
    add_text(slide, x + 0.23, y, w - 0.23, h, text, size=size, color=color)


def add_section_heading(slide, section, title, subtitle=None):
    add_pill(slide, 0.68, 0.43, min(2.65, 0.40 + len(section) * 0.075), 0.32,
             section.upper(), LAVENDER, PURPLE, 9)
    add_text(slide, 0.68, 0.91, 12.0, 0.64, title, size=28, color=INK,
             bold=True, font=FONT_HEAD)
    if subtitle:
        add_text(slide, 0.70, 1.58, 11.9, 0.40, subtitle, size=14,
                 color=MUTED)


def add_footer(slide, number, dark=False):
    c = "D2D7E2" if dark else "8A8797"
    line = "30415E" if dark else BORDER
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Inches(0.68), Inches(7.06), Inches(11.98), Inches(0.012)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(line)
    shape.line.fill.background()
    add_text(slide, 0.70, 7.13, 5.5, 0.20,
             "STUDYPREP  ·  PROJECT OVERVIEW", size=8, color=c, bold=True)
    add_text(slide, 12.05, 7.11, 0.55, 0.22, f"{number:02d}",
             size=9, color=c, bold=True, align=PP_ALIGN.RIGHT)


def add_card_title(slide, x, y, w, title, accent=PURPLE, size=17):
    add_text(slide, x, y, w, 0.34, title, size=size, color=accent,
             bold=True, font=FONT_HEAD)


def slide_cover(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, NAVY)
    add_box(slide, 0, 0, 0.14, SH, PURPLE, radius=False)
    add_circle(slide, 10.75, -0.40, 2.55, NAVY_2)
    add_circle(slide, 11.30, 5.60, 1.70, PURPLE)

    add_box(slide, 0.72, 0.65, 1.20, 1.20, WHITE, radius=True)
    slide.shapes.add_picture(str(ICON), Inches(0.80), Inches(0.73),
                             width=Inches(1.04), height=Inches(1.04))
    add_text(slide, 2.15, 0.80, 4.9, 0.25, "PROJECT OVERVIEW  ·  NOVEMBER 2026",
             size=9, color="C6B8F4", bold=True)
    add_text(slide, 0.78, 2.28, 6.3, 0.74, "StudyPrep", size=42,
             color=WHITE, bold=True, font=FONT_HEAD)
    add_text(slide, 0.80, 3.15, 6.20, 0.68,
             "From material to practice.", size=29, color=WHITE,
             bold=True, font=FONT_HEAD)
    add_text(slide, 0.82, 4.02, 5.95, 0.60,
             "Turn your own notes and files into study aids.",
             size=16, color="D4D8E2")
    add_pill(slide, 0.82, 5.20, 1.24, 0.38, "IMPORT", "2B3A59", "E8E0FF", 9)
    add_pill(slide, 2.18, 5.20, 1.15, 0.38, "CHECK", "2B3A59", "E8E0FF", 9)
    add_pill(slide, 3.45, 5.20, 1.35, 0.38, "PRACTICE", "2B3A59", "E8E0FF", 9)
    add_text(slide, 0.82, 6.30, 5.9, 0.30,
             "For adult students, professionals, and independent learners.",
             size=11, color="AEB8C9")

    # Visual path: source → study aids → practice.
    add_box(slide, 7.62, 0.92, 4.95, 5.95, "F8F7FC", radius=True)
    add_text(slide, 8.02, 1.25, 4.2, 0.35, "FROM SOURCE TO PRACTICE",
             size=10, color=PURPLE, bold=True)
    steps = [
        ("file-stack", "Your material", "Notes  ·  files  ·  pictures", PALE_BLUE, NAVY_2),
        ("layers-2", "Study aids", "Summary  ·  cards  ·  quizzes", LAVENDER, PURPLE),
        ("book-open-check", "Practice", "Read  ·  recall  ·  review", MINT, GREEN),
    ]
    ys = [1.90, 3.34, 4.78]
    for (icon, title, subtitle, fill, accent), y in zip(steps, ys):
        add_box(slide, 8.00, y, 4.18, 1.06, fill, radius=True)
        add_icon_badge(slide, icon, 8.20, y + 0.22, 0.60, accent, theme="white")
        add_text(slide, 8.98, y + 0.18, 2.96, 0.33, title,
                 size=16, color=INK, bold=True, font=FONT_HEAD)
        add_text(slide, 8.98, y + 0.58, 2.98, 0.24, subtitle,
                 size=10, color=MUTED)
    add_text(slide, 0.82, 6.80, 5.8, 0.22,
             "StudyPrep  ·  A cross-platform study companion", size=9, color="AEB8C9")
    return slide


def slide_what_is(prs, n):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, PAPER)
    add_section_heading(slide, "01 · what is the app?",
                        "Turn your own material into practice.")

    # Source material card.
    add_box(slide, 0.68, 2.05, 2.78, 3.55, WHITE, line=BORDER)
    add_icon_badge(slide, "file-stack", 1.56, 2.40, 1.02, PALE_BLUE)
    add_text(slide, 0.91, 3.63, 2.32, 0.28, "YOUR MATERIAL",
             size=10, color=PURPLE, bold=True, align=PP_ALIGN.CENTER)
    add_text(slide, 0.91, 4.05, 2.32, 0.60,
             "PDF · Word · slides\nnotes · pictures",
             size=12, color=INK, bold=True, align=PP_ALIGN.CENTER)
    add_pill(slide, 1.02, 4.95, 2.10, 0.35, "BRING YOUR OWN", LAVENDER, PURPLE, 8)

    # The app transforms content into study aids.
    add_icon(slide, "arrow-right", 3.58, 3.48, 0.42, "purple")
    add_circle(slide, 4.24, 2.84, 1.62, LAVENDER)
    slide.shapes.add_picture(str(ICON), Inches(4.47), Inches(3.07),
                             width=Inches(1.16), height=Inches(1.16))
    add_text(slide, 3.86, 4.67, 2.38, 0.30, "STUDYPREP",
             size=12, color=PURPLE, bold=True, align=PP_ALIGN.CENTER)
    add_icon(slide, "arrow-right", 5.98, 3.48, 0.42, "purple")

    outputs = [
        (6.68, "book-open", "Summary", "Key ideas", LAVENDER, PURPLE),
        (8.70, "layers", "Flashcards", "Recall", MINT, GREEN),
        (10.72, "clipboard-check", "Quiz", "Check learning", PALE_BLUE, NAVY_2),
    ]
    for x, icon, title, note, fill, accent in outputs:
        add_box(slide, x, 2.43, 1.86, 2.94, WHITE, line=BORDER)
        add_icon_badge(slide, icon, x + 0.49, 2.77, 0.88, fill, theme="purple")
        add_text(slide, x + 0.08, 3.94, 1.70, 0.36, title,
                 size=13, color=INK, bold=True, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        add_text(slide, x + 0.08, 4.42, 1.70, 0.28, note,
                 size=9.5, color=MUTED, align=PP_ALIGN.CENTER)

    add_box(slide, 0.68, 5.93, 11.94, 0.66, NAVY, radius=True)
    add_icon_badge(slide, "check", 0.90, 6.07, 0.38, PURPLE, theme="white")
    add_text(slide, 1.50, 6.08, 10.7, 0.30,
             "Local study aids work without Gemini; check and edit before use.",
             size=12, color=WHITE, bold=True, valign=MSO_ANCHOR.MIDDLE)
    add_footer(slide, n)
    return slide


def slide_why(prs, n):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, WHITE)
    add_section_heading(slide, "02 · why it's needed",
                        "The gap: turning information into practice.")

    pairs = [
        (0.68, "files", "file-stack", "FILES\nEVERYWHERE", "ONE STUDY\nSPACE", PALE_BLUE),
        (4.72, "clock-3", "layers", "MANUAL\nPREP", "EDITABLE\nSTUDY AIDS", LAVENDER),
        (8.76, "search-check", "pencil-line", "TEXT NEEDS\nCHECKING", "REVIEW\n& FIX", MINT),
    ]
    for x, problem, response, problem_label, response_label, tint in pairs:
        add_box(slide, x, 2.12, 3.86, 3.44, PAPER, line=BORDER)
        add_icon_badge(slide, problem, x + 0.46, 2.65, 0.90, tint, theme="navy")
        add_icon(slide, "arrow-right", x + 1.75, 2.92, 0.38, "purple")
        add_icon_badge(slide, response, x + 2.52, 2.65, 0.90, tint, theme="purple")
        add_text(slide, x + 0.17, 3.79, 1.47, 0.62, problem_label,
                 size=10, color=MUTED, bold=True, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        add_text(slide, x + 2.24, 3.79, 1.47, 0.62, response_label,
                 size=10, color=PURPLE, bold=True, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        add_box(slide, x + 0.48, 4.76, 2.90, 0.05, tint, radius=False)

    add_text(slide, 0.75, 6.03, 11.8, 0.37,
             "Designed to reduce prep friction—not a measured learning-outcome claim.",
             size=10, color=MUTED, italic=True, align=PP_ALIGN.CENTER)
    add_footer(slide, n)
    return slide


def slide_how(prs, n):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, PAPER)
    add_section_heading(slide, "03 · how it works",
                        "Bring it. Check it. Practice it.")

    steps = [
        ("file-stack", "IMPORT", "PDF · Word · slides · photo", PALE_BLUE, NAVY_2),
        ("pencil-line", "CHECK TEXT", "Fix reading mistakes", LAVENDER, PURPLE),
        ("layers", "MAKE STUDY AIDS", "Summary · cards · quiz", MINT, GREEN),
        ("book-open-check", "PRACTICE", "Built-in: read summary, then mark done.", "F9F1DA", AMBER),
    ]
    xs = [0.68, 3.72, 6.76, 9.80]
    for idx, (icon, title, note, tint, accent) in enumerate(steps):
        x = xs[idx]
        add_box(slide, x, 2.05, 2.82, 3.43, WHITE, line=BORDER)
        add_text(slide, x + 0.22, 2.26, 0.52, 0.24, f"0{idx + 1}",
                 size=9, color=accent, bold=True)
        add_icon_badge(slide, icon, x + 0.88, 2.57, 1.06, tint, theme="purple")
        add_text(slide, x + 0.18, 3.93, 2.46, 0.36, title,
                 size=14, color=INK, bold=True, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        add_text(slide, x + 0.23, 4.46, 2.36, 0.58, note,
                 size=10, color=MUTED, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        if idx < 3:
            add_text(slide, x + 2.82, 3.38, 0.22, 0.42, "→",
                     size=17, color=PURPLE, bold=True, align=PP_ALIGN.CENTER)

    add_box(slide, 0.68, 5.84, 5.86, 0.70, LAVENDER, radius=True)
    add_icon(slide, "smartphone", 0.94, 6.03, 0.32, "purple")
    add_text(slide, 1.42, 6.02, 4.86, 0.32,
             "ORIGINAL FILES STAY ON DEVICE", size=10, color=PURPLE,
             bold=True, valign=MSO_ANCHOR.MIDDLE)
    add_box(slide, 6.78, 5.84, 5.84, 0.70, MINT, radius=True)
    add_icon(slide, "sparkles", 7.04, 6.03, 0.32, "green")
    add_text(slide, 7.52, 6.02, 4.82, 0.32,
             "GEMINI IS OPTIONAL · CONSENT FIRST", size=10, color=GREEN,
             bold=True, valign=MSO_ANCHOR.MIDDLE)
    add_footer(slide, n)
    return slide


def slide_stack(prs, n):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, WHITE)
    add_section_heading(slide, "04 · tech stack",
                        "The tools behind the app.")

    cards = [
        (0.68, "CLIENT", PURPLE, LAVENDER,
         [("Expo", "expo"), ("React Native", "react")],
         "Cross-platform app",
         [[("React Native Web", 1.38), ("AsyncStorage", 1.08)],
          [("PDF.js", 0.70), ("fflate", 0.70), ("Text reading", 0.94)]]),
        (3.72, "API", NAVY_2, PALE_BLUE,
         [("Node.js", "nodedotjs"), ("Express 5", "express")],
         "Server + sign-in",
         [[("JWT", 0.56), ("bcrypt", 0.72), ("Zod", 0.58)],
          [("Helmet", 0.78), ("CORS", 0.62), ("Rate limits", 1.00)]]),
        (6.76, "DATA", GREEN, MINT,
         [("MongoDB", "mongodb"), ("Mongoose", "mongoose")],
         "Accounts + progress",
         [[("Profiles", 0.73), ("Materials", 0.80), ("Progress", 0.75)],
          [("Friends", 0.82)]]),
        (9.80, "OPTIONAL AI", AMBER, "F9F1DA",
         [("Google", "google"), ("Gemini", "googlegemini")],
         "Quiz suggestions",
         [[("Selected text", 1.10), ("Consent first", 1.10)],
          [("Server-side key", 1.46)]]),
    ]
    card_w = 2.82
    for x, tag, accent, tint, brands, role, rows in cards:
        y = 2.08
        add_box(slide, x, y, card_w, 3.82, PAPER, line=BORDER)
        add_box(slide, x, y, card_w, 0.12, accent, radius=False)
        tag_w = min(1.36, 0.43 + len(tag) * 0.082)
        add_pill(slide, x + 0.20, y + 0.28, tag_w, 0.29,
                 tag, tint, accent, 8)

        add_brand_tile(slide, x + 0.27, y + 0.79, 1.08,
                       brands[0][0], brands[0][1])
        add_brand_tile(slide, x + 1.47, y + 0.79, 1.08,
                       brands[1][0], brands[1][1])
        add_text(slide, x + 0.17, y + 2.09, card_w - 0.34, 0.34,
                 role, size=12.2, color=INK, bold=True,
                 align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

        for row_index, row in enumerate(rows):
            gap = 0.06
            total_w = sum(width for _, width in row) + gap * (len(row) - 1)
            tag_x = x + (card_w - total_w) / 2
            tag_y = y + 2.61 + row_index * 0.42
            for label, width in row:
                add_pill(slide, tag_x, tag_y, width, 0.29, label,
                         tint, accent, 7.0)
                tag_x += width + gap

    add_text(slide, 0.72, 6.15, 11.8, 0.43,
             "Picture reading: ML Kit / Apple Vision (mobile) · Tesseract.js (web).  Brand icons: Simple Icons.",
             size=9.2, color=MUTED, align=PP_ALIGN.CENTER)
    add_footer(slide, n)
    return slide


def slide_users(prs, n):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, PAPER)
    add_section_heading(slide, "05 · users & beneficiaries",
                        "Adult learners first. Supporters alongside.")

    add_pill(slide, 0.72, 1.88, 1.74, 0.32, "PRIMARY USERS", LAVENDER, PURPLE, 9)
    add_pill(slide, 8.00, 1.88, 2.90, 0.32, "POTENTIAL BENEFICIARIES", MINT, GREEN, 8.5)

    primary = [
        (0.72, "graduation-cap", "Adult students", "Higher & continuing education", PURPLE, LAVENDER),
        (3.14, "briefcase-business", "Working professionals", "Skills · certification · work", NAVY_2, PALE_BLUE),
        (5.56, "book-open", "Independent learners", "Self-paced adult study", GREEN, MINT),
    ]
    for x, icon, title, note, accent, tint in primary:
        add_box(slide, x, 2.43, 2.20, 3.08, WHITE, line=BORDER)
        add_icon_badge(slide, icon, x + 0.61, 2.83, 0.98, tint, theme="purple")
        add_text(slide, x + 0.13, 4.01, 1.94, 0.55, title,
                 size=12.5, color=INK, bold=True, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        add_text(slide, x + 0.16, 4.68, 1.88, 0.47, note,
                 size=9.2, color=MUTED, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)

    add_icon(slide, "arrow-right", 7.77, 3.62, 0.20, "purple")
    beneficiaries = [
        (8.00, "notebook-tabs", "Instructors & trainers", "Practice from their own content", GREEN, MINT),
        (10.43, "users-round", "Accepted friends", "Limited progress sharing", PURPLE, LAVENDER),
    ]
    for x, icon, title, note, accent, tint in beneficiaries:
        add_box(slide, x, 2.43, 2.20, 3.08, WHITE, line=BORDER)
        add_icon_badge(slide, icon, x + 0.61, 2.83, 0.98, tint, theme="green")
        add_text(slide, x + 0.13, 4.01, 1.94, 0.55, title,
                 size=12.5, color=INK, bold=True, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)
        add_text(slide, x + 0.16, 4.68, 1.88, 0.47, note,
                 size=9.2, color=MUTED, align=PP_ALIGN.CENTER,
                 valign=MSO_ANCHOR.MIDDLE)

    add_box(slide, 0.72, 5.84, 11.90, 0.68, GOLD, radius=True)
    add_icon(slide, "sparkles", 1.02, 6.03, 0.30, "amber")
    add_text(slide, 1.53, 6.02, 10.74, 0.32,
             "Gemini quiz feature: 18+ · professional or business learning only.",
             size=10.5, color=AMBER, bold=True, valign=MSO_ANCHOR.MIDDLE)
    add_footer(slide, n)
    return slide


def slide_privacy(prs, n):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, NAVY)
    add_pill(slide, 0.70, 0.43, 1.54, 0.32,
             "06 · PRIVACY", "2D3B59", "DDD5FA", 8)
    add_text(slide, 0.70, 0.94, 11.9, 0.62,
             "Private by default. Shared by choice.", size=29, color=WHITE,
             bold=True, font=FONT_HEAD)

    items = [
        (0.72, 2.06, "smartphone", "ON-DEVICE IMPORT",
         "Original files stay on-device; they aren't uploaded.", "C9B9F5", PURPLE),
        (6.86, 2.06, "lock-keyhole", "OPTIONAL ACCOUNT",
         "Account storage is optional for saved materials.", "A8D9C8", GREEN),
        (0.72, 3.60, "sparkles", "OPTIONAL GEMINI",
         "Selected text only, after consent.", "F0D597", AMBER),
        (6.86, 3.60, "users-round", "FRIENDS SEE LESS",
         "Accepted friends see display name, profile picture, and finished built-in lessons—not email, notes, or quiz answers.", "A9CDE8", NAVY_2),
    ]
    for x, y, icon, title, body, accent, icon_fill in items:
        add_box(slide, x, y, 5.76, 1.30, "273553", line="3A4A67")
        add_icon_badge(slide, icon, x + 0.24, y + 0.28, 0.74,
                       icon_fill, theme="white")
        add_text(slide, x + 1.18, y + 0.20, 4.32, 0.25,
                 title, size=9, color=accent, bold=True)
        add_text(slide, x + 1.18, y + 0.53, 4.30, 0.58,
                 body, size=11, color=WHITE)

    add_box(slide, 0.72, 5.42, 11.90, 0.92, PURPLE, radius=True)
    add_icon(slide, "shield-check", 1.00, 5.67, 0.42, "white")
    add_text(slide, 1.66, 5.58, 10.40, 0.34,
             "You review suggestions. You decide what to save.",
             size=17, color=WHITE, bold=True, font=FONT_HEAD,
             valign=MSO_ANCHOR.MIDDLE)
    add_text(slide, 1.66, 5.97, 10.40, 0.21,
             "Built-in lessons are finished only when you mark them.",
             size=9.5, color="E7E1FB")
    add_footer(slide, n, dark=True)
    return slide


def build():
    prs = Presentation()
    prs.slide_width = Inches(SW)
    prs.slide_height = Inches(SH)
    prs.core_properties.title = "StudyPrep Project Overview"
    prs.core_properties.subject = "What StudyPrep is, the need it addresses, technology stack, and potential users"
    prs.core_properties.author = "StudyPrep project team"
    prs.core_properties.keywords = "StudyPrep, adult learning, React Native, study materials"

    slide_cover(prs)
    slide_what_is(prs, 2)
    slide_why(prs, 3)
    slide_how(prs, 4)
    slide_stack(prs, 5)
    slide_users(prs, 6)
    slide_privacy(prs, 7)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    build()
