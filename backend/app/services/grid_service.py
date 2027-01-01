import io
from pathlib import Path
from typing import Iterable
from PIL import Image, ImageDraw, ImageFont

ISO_PAPER_MM = {
    "A0": (841, 1189),
    "A1": (594, 841),
    "A2": (420, 594),
    "A3": (297, 420),
    "A4": (210, 297),
}


def _hex_to_rgba(hex_color: str, opacity: float) -> tuple[int, int, int, int]:
    clean = (hex_color or "#a83c32").lstrip("#")
    if len(clean) == 3:
        clean = "".join(c * 2 for c in clean)
    try:
        r = int(clean[0:2], 16)
        g = int(clean[2:4], 16)
        b = int(clean[4:6], 16)
    except ValueError:
        r, g, b = 168, 60, 50
    a = max(10, min(255, int(opacity * 255)))
    return (r, g, b, a)


def _cell_code(row_idx: int, col_idx: int) -> str:
    row_letter = chr(65 + (row_idx % 26))
    return f"{row_letter}{col_idx + 1}"


def generate_printable_grid_png(
    image_path: Path,
    rows: int = 8,
    cols: int = 8,
    line_thickness: float = 1.5,
    opacity: float = 0.75,
    grid_color: str = "#a83c32",
    show_grid: bool = True,
    show_labels: bool = True,
    paper_size: str = "A4",
    highlighted_cells: Iterable[str] = (),
    artwork_title: str = "Dhiru Art Reference",
) -> bytes:
    """
    Renders a proportional printable grid reference sheet on ISO paper (A0-A4)
    with print margins, coordinates (A1, B2...), and zero image distortion.
    """
    rows = max(1, min(26, rows))
    cols = max(1, min(30, cols))
    paper_key = (paper_size or "A4").upper()
    mm_w, mm_h = ISO_PAPER_MM.get(paper_key, ISO_PAPER_MM["A4"])

    src = Image.open(image_path).convert("RGBA")
    # Match sheet orientation to image aspect ratio while keeping exact ISO ratio
    if src.width > src.height:
        mm_w, mm_h = mm_h, mm_w

    # High-resolution printable sheet (capped comfortably for fast download)
    target_long = 2800
    if mm_h >= mm_w:
        sheet_h = target_long
        sheet_w = round(sheet_h * (mm_w / mm_h))
    else:
        sheet_w = target_long
        sheet_h = round(sheet_w * (mm_h / mm_w))

    sheet = Image.new("RGBA", (sheet_w, sheet_h), (255, 255, 255, 255))
    margin = round(min(sheet_w, sheet_h) * 0.055)
    header_h = round(sheet_h * 0.065)
    footer_h = round(sheet_h * 0.03)

    avail_w = sheet_w - 2 * margin
    avail_h = sheet_h - 2 * margin - header_h - footer_h

    # Proportional scaling without stretching or cropping
    scale = min(avail_w / src.width, avail_h / src.height)
    draw_w = max(1, round(src.width * scale))
    draw_h = max(1, round(src.height * scale))
    resized = src.resize((draw_w, draw_h), Image.Resampling.LANCZOS)

    img_x = (sheet_w - draw_w) // 2
    img_y = margin + header_h + (avail_h - draw_h) // 2
    sheet.paste(resized, (img_x, img_y))

    overlay = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    try:
        title_font = ImageFont.truetype("arial.ttf", max(20, round(sheet_w * 0.018)))
        meta_font = ImageFont.truetype("arial.ttf", max(14, round(sheet_w * 0.011)))
        cell_font = ImageFont.truetype("arial.ttf", max(12, round(min(draw_w / cols, draw_h / rows) * 0.22)))
    except Exception:
        title_font = ImageFont.load_default()
        meta_font = ImageFont.load_default()
        cell_font = ImageFont.load_default()

    # Header & Print Border
    draw.text((margin, margin), f"DHIRU ART – {artwork_title}", fill=(30, 28, 26, 255), font=title_font)
    orig_mm = ISO_PAPER_MM.get(paper_key, ISO_PAPER_MM["A4"])
    draw.text(
        (margin, margin + round(sheet_w * 0.025)),
        f"ISO {paper_key} ({orig_mm[0]} x {orig_mm[1]} mm)  |  Grid {rows}x{cols}  |  @dhiru_art_03",
        fill=(95, 88, 80, 255),
        font=meta_font,
    )
    draw.rectangle(
        [round(margin * 0.65), round(margin * 0.65), sheet_w - round(margin * 0.65), sheet_h - round(margin * 0.65)],
        outline=(30, 28, 26, 65),
        width=2,
    )

    cell_w = draw_w / cols
    cell_h = draw_h / rows
    hl_set = set(highlighted_cells or [])

    for r in range(rows):
        for c in range(cols):
            code = _cell_code(r, c)
            x0 = img_x + c * cell_w
            y0 = img_y + r * cell_h
            x1 = x0 + cell_w
            y1 = y0 + cell_h
            if code in hl_set:
                draw.rectangle([x0, y0, x1, y1], fill=(198, 164, 119, 80), outline=(217, 155, 38, 230), width=4)

    if show_grid:
        rgba = _hex_to_rgba(grid_color, opacity)
        px_width = max(1, round(line_thickness * (draw_w / 700)))
        draw.rectangle([img_x, img_y, img_x + draw_w, img_y + draw_h], outline=rgba, width=px_width)
        for c in range(1, cols):
            x = round(img_x + c * cell_w)
            draw.line([(x, img_y), (x, img_y + draw_h)], fill=rgba, width=px_width)
        for r in range(1, rows):
            y = round(img_y + r * cell_h)
            draw.line([(img_x, y), (img_x + draw_w, y)], fill=rgba, width=px_width)

    if show_labels:
        for r in range(rows):
            for c in range(cols):
                code = _cell_code(r, c)
                lx = round(img_x + c * cell_w + 5)
                ly = round(img_y + r * cell_h + 4)
                bbox = draw.textbbox((lx, ly), code, font=cell_font)
                draw.rectangle([bbox[0] - 3, bbox[1] - 2, bbox[2] + 3, bbox[3] + 2], fill=(255, 255, 255, 190))
                text_color = (140, 35, 28, 255) if code in hl_set else (30, 28, 26, 255)
                draw.text((lx, ly), code, fill=text_color, font=cell_font)

    combined = Image.alpha_composite(sheet, overlay).convert("RGB")
    buf = io.BytesIO()
    combined.save(buf, format="PNG", optimize=True)
    return buf.getvalue()
