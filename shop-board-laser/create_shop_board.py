#!/usr/bin/env python3
"""
Dollar Elite shop board — CorelDRAW / laser-cut ready vector export.

Outputs (folder: shop-board-laser/):
  Dollar_Elite_Shop_Board.svg  ← import into CorelDRAW (primary)
  Dollar_Elite_Shop_Board.pdf  ← proof / alternate import
  Dollar_Elite_Shop_Board.dxf  ← laser / CNC cut contours
  preview.png                  ← visual check
  README_LASER.txt

Board: 1800 × 390 mm (photo aspect ≈ 4.6:1). Scale uniformly if needed.
All text → closed outline paths (no live fonts on the cutter).
"""

from __future__ import annotations

import math
import re
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform

OUT_DIR = Path(__file__).resolve().parent
BOARD_W = 1800.0
BOARD_H = 390.0

GOLD = "#F5C518"
SILVER = "#F0F0F0"
WHITE = "#FFFFFF"
BLACK = "#141414"
BADGE_INK = "#111111"

FONT_SERIF = r"C:\Windows\Fonts\georgiab.ttf"
FONT_SANS = r"C:\Windows\Fonts\arialbd.ttf"
FONT_SANS_I = r"C:\Windows\Fonts\arialbi.ttf"


# ---------------------------------------------------------------------------
# Font → path
# ---------------------------------------------------------------------------

def glyph_path_d(font: TTFont, char: str, size_mm: float, x: float, y: float) -> tuple[str, float]:
    cmap = font.getBestCmap()
    glyph_set = font.getGlyphSet()
    units = font["head"].unitsPerEm
    scale = size_mm / units
    name = cmap.get(ord(char))
    if name is None:
        return "", 0.0
    glyph = glyph_set[name]
    pen = SVGPathPen(glyph_set)
    t = Transform(scale, 0, 0, -scale, x, y)
    glyph.draw(TransformPen(pen, t))
    return pen.getCommands(), glyph.width * scale


def text_paths(font_path: str, text: str, size_mm: float, x: float, y: float,
               letter_spacing: float = 0.0) -> list[dict]:
    font = TTFont(font_path)
    units = font["head"].unitsPerEm
    scale = size_mm / units
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    cx = x
    out = []
    for ch in text:
        if ch == " ":
            space = gs[cmap.get(ord(" "), ".notdef")].width * scale
            cx += space + letter_spacing
            continue
        d, adv = glyph_path_d(font, ch, size_mm, cx, y)
        if d:
            out.append({"char": ch, "d": d})
        cx += adv + letter_spacing
    font.close()
    return out


def text_width(font_path: str, text: str, size_mm: float, letter_spacing: float = 0.0) -> float:
    font = TTFont(font_path)
    units = font["head"].unitsPerEm
    scale = size_mm / units
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    w = 0.0
    for i, ch in enumerate(text):
        w += gs[cmap.get(ord(ch), ".notdef")].width * scale
        if i < len(text) - 1:
            w += letter_spacing
    font.close()
    return w


# ---------------------------------------------------------------------------
# Path utilities
# ---------------------------------------------------------------------------

def poly(pts: list[tuple[float, float]]) -> str:
    d = [f"M {pts[0][0]:.4f} {pts[0][1]:.4f}"]
    for x, y in pts[1:]:
        d.append(f"L {x:.4f} {y:.4f}")
    d.append("Z")
    return " ".join(d)


def circle_pts(cx: float, cy: float, r: float, n: int = 64) -> list[tuple[float, float]]:
    return [
        (cx + r * math.cos(2 * math.pi * k / n - math.pi / 2),
         cy + r * math.sin(2 * math.pi * k / n - math.pi / 2))
        for k in range(n)
    ]


def stroke_polyline(pts: list[tuple[float, float]], width: float, cap: str = "butt") -> str:
    """Convert open polyline to a closed outline of given stroke width."""
    if len(pts) < 2:
        return ""
    left, right = [], []
    hw = width / 2.0
    for i, (x, y) in enumerate(pts):
        if i == 0:
            dx, dy = pts[1][0] - x, pts[1][1] - y
        elif i == len(pts) - 1:
            dx, dy = x - pts[i - 1][0], y - pts[i - 1][1]
        else:
            dx = pts[i + 1][0] - pts[i - 1][0]
            dy = pts[i + 1][1] - pts[i - 1][1]
        L = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / L * hw, dx / L * hw
        left.append((x + nx, y + ny))
        right.append((x - nx, y - ny))

    # End caps
    if cap == "round" and len(pts) >= 2:
        # semicircle approx at ends
        def round_cap(p0, p1, outward_from_start: bool):
            dx, dy = p1[0] - p0[0], p1[1] - p0[1]
            L = math.hypot(dx, dy) or 1.0
            tx, ty = dx / L, dy / L
            base = p0 if outward_from_start else p1
            # direction of cap: opposite travel at start, along travel at end
            if outward_from_start:
                tx, ty = -tx, -ty
            arc = []
            for k in range(1, 9):
                a = math.pi * k / 8
                # rotate normal
                # start from right normal toward left normal through outward
                # simpler: half-circle centered at endpoint
                pass
            return arc
        # Keep butt caps for laser cleanliness — expand endpoints slightly
        pass

    return poly(left + list(reversed(right)))


def stroke_polygon_ring(pts: list[tuple[float, float]], width: float) -> str:
    """Outline a closed polygon as a ring (centerline ± width/2) — for cart frame."""
    # For laser line-art icons we build outer and inner separately with evenodd.
    # Here: offset approx using normals (simple, good enough for icon scale).
    n = len(pts)
    hw = width / 2.0
    outer, inner = [], []
    for i in range(n):
        x0, y0 = pts[(i - 1) % n]
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        d1x, d1y = x1 - x0, y1 - y0
        d2x, d2y = x2 - x1, y2 - y1
        L1 = math.hypot(d1x, d1y) or 1
        L2 = math.hypot(d2x, d2y) or 1
        n1x, n1y = -d1y / L1, d1x / L1
        n2x, n2y = -d2y / L2, d2x / L2
        nx, ny = n1x + n2x, n1y + n2y
        Ln = math.hypot(nx, ny) or 1
        nx, ny = nx / Ln, ny / Ln
        # miter scale
        dot = max(-1, min(1, n1x * nx + n1y * ny))
        miter = min(3.0, 1.0 / max(0.2, dot))
        outer.append((x1 + nx * hw * miter, y1 + ny * hw * miter))
        inner.append((x1 - nx * hw * miter, y1 - ny * hw * miter))
    return poly(outer) + " " + poly(list(reversed(inner)))


# ---------------------------------------------------------------------------
# Badge — rounded scalloped seal (bottle-cap / wax seal), not sharp star
# ---------------------------------------------------------------------------

def scalloped_seal(cx: float, cy: float, r: float, lobes: int = 22) -> str:
    """Scalloped seal like the photo — pointed tips with soft valleys."""
    pts = []
    steps_per = 12
    for i in range(lobes):
        a0 = -math.pi / 2 + 2 * math.pi * i / lobes
        a1 = -math.pi / 2 + 2 * math.pi * (i + 1) / lobes
        for s in range(steps_per):
            t = s / steps_per
            ang = a0 + (a1 - a0) * t
            # sharper tips: power curve on sin bump
            bump = math.sin(t * math.pi) ** 0.65
            rr = r * (0.78 + 0.22 * bump)
            pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    return poly(pts)


# ---------------------------------------------------------------------------
# Swoosh — elegant tapered gold arc under title
# ---------------------------------------------------------------------------

def swoosh_path(x0: float, y0: float, x1: float, y1: float, thick: float = 9.0) -> str:
    """Tapered gold arc — starts near cart wheels, arches under the title."""
    n = 72
    top, bot = [], []
    for i in range(n + 1):
        t = i / n
        x = x0 + (x1 - x0) * t
        # strong upward arch under "Dollar", eases under "Elite"
        peak = 0.28
        arch = math.exp(-((t - peak) ** 2) / (2 * 0.055))
        # also lift overall middle of the span
        lift = math.sin(t * math.pi) * 10.0
        y = y0 + (y1 - y0) * t - arch * 36.0 - lift
        end_fade = math.sin(max(0.0, min(1.0, (t - 0.02) / 0.96)) * math.pi)
        th = thick * (0.15 + 0.85 * end_fade * (0.45 + 0.55 * arch))
        # tip points: collapse to a point at ends
        if i == 0 or i == n:
            th = thick * 0.08
        top.append((x, y - th * 0.6))
        bot.append((x, y + th * 0.4))
    return poly(top + list(reversed(bot)))


# ---------------------------------------------------------------------------
# Shopping cart — line-art logo (strokes → closed outlines)
# ---------------------------------------------------------------------------

def build_cart_path(ox: float, oy: float, s: float) -> str:
    """Gold cart icon with speed lines, grid basket, handle, wheels."""

    def P(x, y):
        return (ox + x * s, oy + y * s)

    parts: list[str] = []
    sw = 5.2  # stroke width in local units (before scale → multiply by s for mm)

    def SW(w=sw):
        return w * s

    # --- Speed lines ---
    for yy, x2 in ((18, 34), (38, 40), (58, 32)):
        parts.append(stroke_polyline([P(0, yy), P(x2, yy)], SW(5.0)))

    # --- Basket outer frame (trapezoid) as ring ---
    basket = [P(42, 16), P(112, 16), P(122, 78), P(36, 78)]
    parts.append(stroke_polygon_ring(basket, SW(5.4)))

    # --- Handle (U shape) ---
    handle = [P(112, 16), P(120, 4), P(146, 4), P(146, 22)]
    parts.append(stroke_polyline(handle, SW(5.4)))
    # small connector from handle down into basket lip
    parts.append(stroke_polyline([P(112, 16), P(118, 28)], SW(5.0)))

    # --- Vertical grid ---
    for gx in (58, 76, 94):
        parts.append(stroke_polyline([P(gx, 24), P(gx, 70)], SW(4.2)))

    # --- Horizontal grid ---
    for gy in (40, 56):
        parts.append(stroke_polyline([P(48, gy), P(112, gy)], SW(4.0)))

    # --- Wheels as rings ---
    for wx in (56, 108):
        wy = 94
        ro, ri = 13.0 * s, 7.0 * s
        cx, cy = P(wx, wy) if False else (ox + wx * s, oy + wy * s)
        parts.append(poly(circle_pts(cx, cy, 13.0 * s, 56)))
        parts.append(poly(circle_pts(cx, cy, 7.0 * s, 48)))  # hole via evenodd

    # --- Axle / under-basket bar ---
    parts.append(stroke_polyline([P(48, 78), P(114, 78)], SW(4.5)))

    return " ".join(parts)


# ---------------------------------------------------------------------------
# Layout
# ---------------------------------------------------------------------------

def layout():
    cart_x, cart_y, cart_s = 48, 78, 1.72

    dollar_size = 120
    elite_size = 120
    title_y = 168
    dollar_x = 300
    dollar_w = text_width(FONT_SERIF, "Dollar", dollar_size, 1.5)
    elite_x = dollar_x + dollar_w + 16
    elite_w = text_width(FONT_SERIF, "Elite", elite_size, 1.5)

    swoosh = (cart_x + 40, 228, elite_x + elite_w - 5, 218)

    tag_size = 40
    tag_y = 278
    everything = "Everything in "
    ew = text_width(FONT_SANS_I, everything, tag_size)
    nw = text_width(FONT_SANS_I, "280", tag_size)
    logo_mid = (cart_x + elite_x + elite_w) / 2
    tag_x = logo_mid - (ew + nw) / 2

    badge = (BOARD_W - 200, BOARD_H / 2 + 2, 148)

    return {
        "cart": (cart_x, cart_y, cart_s),
        "dollar": (dollar_x, title_y, dollar_size),
        "elite": (elite_x, title_y, elite_size),
        "swoosh": swoosh,
        "tag": (tag_x, tag_y, tag_size, ew),
        "badge": badge,
    }


# ---------------------------------------------------------------------------
# SVG
# ---------------------------------------------------------------------------

def path_el(d: str, fill: str, name: str) -> str:
    return (
        f'    <path id="{name}" d="{d}" fill="{fill}" fill-rule="evenodd" '
        f'stroke="none"/>\n'
    )


def group_glyphs(glyphs: list[dict], fill: str, prefix: str) -> str:
    xml = f'  <g id="{prefix}" fill="{fill}" stroke="none">\n'
    for i, g in enumerate(glyphs):
        safe = "".join(c if c.isalnum() else "_" for c in g["char"])
        xml += f'    <path id="{prefix}_{safe}_{i}" d="{g["d"]}"/>\n'
    xml += "  </g>\n"
    return xml


def write_svg(path: Path, L: dict):
    cart_d = build_cart_path(*L["cart"])
    swoosh_d = swoosh_path(*L["swoosh"], thick=12.0)
    badge_d = scalloped_seal(*L["badge"], lobes=22)

    dollar = text_paths(FONT_SERIF, "Dollar", L["dollar"][2], L["dollar"][0], L["dollar"][1], 1.5)
    elite = text_paths(FONT_SERIF, "Elite", L["elite"][2], L["elite"][0], L["elite"][1], 1.5)

    tag_size = L["tag"][2]
    everything = text_paths(FONT_SANS_I, "Everything in ", tag_size, L["tag"][0], L["tag"][1])
    num = text_paths(FONT_SANS_I, "280", tag_size, L["tag"][0] + L["tag"][3], L["tag"][1])

    bcx, bcy, br = L["badge"]
    s1_w = text_width(FONT_SERIF, "$1", 76)
    only_w = text_width(FONT_SANS, "Only", 26)
    n280_w = text_width(FONT_SANS, "280", 56)
    s1 = text_paths(FONT_SERIF, "$1", 76, bcx - s1_w / 2, bcy - 26)
    only = text_paths(FONT_SANS, "Only", 26, bcx - only_w / 2, bcy + 14)
    b280 = text_paths(FONT_SANS, "280", 56, bcx - n280_w / 2, bcy + 66)

    parts = [
        '<?xml version="1.0" encoding="UTF-8"?>\n',
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{BOARD_W}mm" height="{BOARD_H}mm" '
        f'viewBox="0 0 {BOARD_W} {BOARD_H}">\n',
        "  <!-- Dollar Elite — laser/CorelDRAW ready. Units mm. Text outlined. -->\n",
        '  <g id="LAYER_01_Black_Backing">\n',
        f'    <rect id="backing_board" x="0" y="0" width="{BOARD_W}" height="{BOARD_H}" '
        f'fill="{BLACK}" stroke="#FF0000" stroke-width="0.1"/>\n',
        "  </g>\n",
        '  <g id="LAYER_02_Gold_Cart">\n',
        path_el(cart_d, GOLD, "shopping_cart"),
        "  </g>\n",
        group_glyphs(dollar, GOLD, "LAYER_03_Gold_Dollar"),
        group_glyphs(elite, SILVER, "LAYER_04_Silver_Elite"),
        '  <g id="LAYER_05_Gold_Swoosh">\n',
        path_el(swoosh_d, GOLD, "swoosh"),
        "  </g>\n",
        group_glyphs(everything, WHITE, "LAYER_06_White_EverythingIn"),
        group_glyphs(num, GOLD, "LAYER_07_Gold_280_Tagline"),
        '  <g id="LAYER_08_Gold_Badge">\n',
        path_el(badge_d, GOLD, "badge_seal"),
        "  </g>\n",
        '  <g id="LAYER_09_Badge_Text_Black">\n',
    ]
    for g in s1 + only + b280:
        parts.append(f'    <path d="{g["d"]}" fill="{BADGE_INK}" stroke="none"/>\n')
    parts.append("  </g>\n")

    # Cut contours (red hairline) — use this layer for laser job if needed
    parts.append('  <g id="LAYER_10_Cut_Contours_Hairline" fill="none" stroke="#FF0000" stroke-width="0.1">\n')
    parts.append(f'    <rect x="0" y="0" width="{BOARD_W}" height="{BOARD_H}"/>\n')
    parts.append(f'    <path d="{cart_d}" fill-rule="evenodd"/>\n')
    for g in dollar + elite + everything + num + s1 + only + b280:
        parts.append(f'    <path d="{g["d"]}"/>\n')
    parts.append(f'    <path d="{swoosh_d}"/>\n')
    parts.append(f'    <path d="{badge_d}"/>\n')
    parts.append("  </g>\n</svg>\n")

    path.write_text("".join(parts), encoding="utf-8")
    print(f"Wrote {path}")
    return {
        "cart_d": cart_d,
        "swoosh_d": swoosh_d,
        "badge_d": badge_d,
        "dollar": dollar,
        "elite": elite,
        "everything": everything,
        "num": num,
        "s1": s1,
        "only": only,
        "b280": b280,
    }


# ---------------------------------------------------------------------------
# Parse SVG path → list of subpaths (for PDF/DXF)
# ---------------------------------------------------------------------------

def parse_subpaths(d: str, flat: int = 12) -> list[list[tuple[float, float]]]:
    """Flatten SVG path (M/L/Q/C/Z + repeats) into polyline subpaths."""
    tokens = re.findall(r"[MmLlHhVvCcQqTtSsAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?", d)
    i = 0
    pts: list[tuple[float, float]] = []
    subs: list[list[tuple[float, float]]] = []
    cmd = "L"
    cx = cy = 0.0
    start = (0.0, 0.0)

    def num():
        nonlocal i
        v = float(tokens[i])
        i += 1
        return v

    def add(x, y):
        nonlocal cx, cy
        cx, cy = x, y
        pts.append((x, y))

    def sample_quad(x0, y0, x1, y1, x2, y2):
        for s in range(1, flat + 1):
            t = s / flat
            u = 1 - t
            add(u * u * x0 + 2 * u * t * x1 + t * t * x2,
                u * u * y0 + 2 * u * t * y1 + t * t * y2)

    def sample_cubic(x0, y0, x1, y1, x2, y2, x3, y3):
        for s in range(1, flat + 1):
            t = s / flat
            u = 1 - t
            add(u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
                u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3)

    while i < len(tokens):
        t = tokens[i]
        if re.match(r"^[MmLlHhVvCcQqTtSsAaZz]$", t):
            cmd = t
            i += 1
            if cmd in "Zz":
                if pts:
                    pts.append(pts[0])
                    subs.append(pts)
                    pts = []
                cx, cy = start
            continue

        abs_cmd = cmd.upper()
        relative = cmd.islower()

        if abs_cmd == "M":
            if pts:
                subs.append(pts)
                pts = []
            x, y = num(), num()
            if relative:
                x, y = cx + x, cy + y
            add(x, y)
            start = (cx, cy)
            cmd = "l" if relative else "L"
        elif abs_cmd == "L":
            x, y = num(), num()
            if relative:
                x, y = cx + x, cy + y
            add(x, y)
        elif abs_cmd == "H":
            x = num()
            if relative:
                x = cx + x
            add(x, cy)
        elif abs_cmd == "V":
            y = num()
            if relative:
                y = cy + y
            add(cx, y)
        elif abs_cmd == "Q":
            x1, y1, x, y = num(), num(), num(), num()
            if relative:
                x1, y1, x, y = cx + x1, cy + y1, cx + x, cy + y
            sample_quad(cx, cy, x1, y1, x, y)
        elif abs_cmd == "C":
            x1, y1, x2, y2, x, y = num(), num(), num(), num(), num(), num()
            if relative:
                x1, y1 = cx + x1, cy + y1
                x2, y2 = cx + x2, cy + y2
                x, y = cx + x, cy + y
            sample_cubic(cx, cy, x1, y1, x2, y2, x, y)
        elif abs_cmd == "T":
            x, y = num(), num()
            if relative:
                x, y = cx + x, cy + y
            add(x, y)  # simplified
        elif abs_cmd == "S":
            x2, y2, x, y = num(), num(), num(), num()
            if relative:
                x2, y2, x, y = cx + x2, cy + y2, cx + x, cy + y
            add(x, y)  # simplified
        elif abs_cmd == "A":
            # rx ry xrot large sweep x y — approximate as line to endpoint
            for _ in range(5):
                num()
            x, y = num(), num()
            if relative:
                x, y = cx + x, cy + y
            add(x, y)
        else:
            i += 1

    if pts:
        subs.append(pts)
    return subs


# ---------------------------------------------------------------------------
# PDF proof
# ---------------------------------------------------------------------------

def write_pdf(path: Path, L: dict, geom: dict):
    from reportlab.pdfgen import canvas
    from reportlab.lib.units import mm

    def mm_pt(v):
        return v * mm

    def yflip(y):
        return BOARD_H * mm - y * mm

    c = canvas.Canvas(str(path), pagesize=(BOARD_W * mm, BOARD_H * mm))
    c.setFillColorRGB(0.08, 0.08, 0.08)
    c.rect(0, 0, BOARD_W * mm, BOARD_H * mm, fill=1, stroke=0)

    def draw_d(d: str, rgb, evenodd=True):
        p = c.beginPath()
        for sp in parse_subpaths(d):
            if not sp:
                continue
            p.moveTo(mm_pt(sp[0][0]), yflip(sp[0][1]))
            for x, y in sp[1:]:
                p.lineTo(mm_pt(x), yflip(y))
        c.setFillColorRGB(*rgb)
        c.drawPath(p, fill=1, stroke=0, fillMode=1 if evenodd else 0)

    gold = (0.96, 0.77, 0.09)
    silver = (0.94, 0.94, 0.94)
    white = (1, 1, 1)
    ink = (0.07, 0.07, 0.07)

    draw_d(geom["cart_d"], gold)
    for g in geom["dollar"]:
        draw_d(g["d"], gold, False)
    for g in geom["elite"]:
        draw_d(g["d"], silver, False)
    draw_d(geom["swoosh_d"], gold, False)
    for g in geom["everything"]:
        draw_d(g["d"], white, False)
    for g in geom["num"]:
        draw_d(g["d"], gold, False)
    draw_d(geom["badge_d"], gold, False)
    for g in geom["s1"] + geom["only"] + geom["b280"]:
        draw_d(g["d"], ink, False)

    c.save()
    print(f"Wrote {path}")


# ---------------------------------------------------------------------------
# DXF
# ---------------------------------------------------------------------------

def write_dxf(path: Path, L: dict, geom: dict):
    import ezdxf
    from ezdxf import units

    doc = ezdxf.new("R2010")
    doc.units = units.MM
    msp = doc.modelspace()
    for name, color in [
        ("BACKING", 7), ("GOLD", 2), ("SILVER", 7),
        ("WHITE", 7), ("BADGE_TEXT", 5),
    ]:
        doc.layers.add(name, color=color)

    def add_d(d: str, layer: str):
        for sp in parse_subpaths(d):
            if len(sp) < 2:
                continue
            # DXF Y up — flip
            pts = [(x, -y) for x, y in sp]
            msp.add_lwpolyline(pts, dxfattribs={"layer": layer, "closed": True})

    msp.add_lwpolyline(
        [(0, 0), (BOARD_W, 0), (BOARD_W, -BOARD_H), (0, -BOARD_H)],
        dxfattribs={"layer": "BACKING", "closed": True},
    )
    add_d(geom["cart_d"], "GOLD")
    for g in geom["dollar"]:
        add_d(g["d"], "GOLD")
    for g in geom["elite"]:
        add_d(g["d"], "SILVER")
    add_d(geom["swoosh_d"], "GOLD")
    for g in geom["everything"]:
        add_d(g["d"], "WHITE")
    for g in geom["num"]:
        add_d(g["d"], "GOLD")
    add_d(geom["badge_d"], "GOLD")
    for g in geom["s1"] + geom["only"] + geom["b280"]:
        add_d(g["d"], "BADGE_TEXT")

    doc.saveas(path)
    print(f"Wrote {path}")


def write_preview(pdf_path: Path, png_path: Path):
    import pymupdf
    doc = pymupdf.open(pdf_path)
    page = doc[0]
    pix = page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False)
    pix.save(str(png_path))
    print(f"Wrote {png_path} ({pix.width}x{pix.height})")


def main():
    L = layout()
    svg_path = OUT_DIR / "Dollar_Elite_Shop_Board.svg"
    pdf_path = OUT_DIR / "Dollar_Elite_Shop_Board.pdf"
    dxf_path = OUT_DIR / "Dollar_Elite_Shop_Board.dxf"
    png_path = OUT_DIR / "preview.png"

    geom = write_svg(svg_path, L)
    write_pdf(pdf_path, L, geom)
    write_dxf(dxf_path, L, geom)
    write_preview(pdf_path, png_path)

    (OUT_DIR / "README_LASER.txt").write_text(
        f"""DOLLAR ELITE — SHOP BOARD (CORELDRAW / LASER)
=============================================

SIZE: {BOARD_W:.0f} mm × {BOARD_H:.0f} mm  (scale uniformly if your board differs)

PRIMARY FILE FOR CORELDRAW
--------------------------
Dollar_Elite_Shop_Board.svg
  CorelDRAW: File → Import → choose the SVG
  Or drag-and-drop into CorelDRAW.

ALSO INCLUDED
-------------
Dollar_Elite_Shop_Board.pdf  — colour proof / import backup
Dollar_Elite_Shop_Board.dxf  — cut contours for many laser machines
preview.png                  — quick visual check

HOW TO USE ON LASER
-------------------
1. Open SVG in CorelDRAW.
2. Ungroup / Object Manager → each LAYER_* is a material group:
   LAYER_01_Black_Backing      black board
   LAYER_02_Gold_Cart          gold acrylic cart
   LAYER_03_Gold_Dollar        gold letters (each letter separate path)
   LAYER_04_Silver_Elite       silver/white letters
   LAYER_05_Gold_Swoosh        gold swoosh
   LAYER_06_White_EverythingIn white vinyl/acrylic
   LAYER_07_Gold_280_Tagline   gold \"280\"
   LAYER_08_Gold_Badge         gold scalloped seal
   LAYER_09_Badge_Text_Black   engrave or black vinyl on badge
   LAYER_10_Cut_Contours_*     red hairline cut paths (optional job layer)

3. For raised 3D look (like the photo): cut gold/silver pieces from thicker
   acrylic and mount on the black backing.

4. All text is already outlined — no fonts needed on the cutter PC.

COLOURS
-------
Gold  {GOLD}
Silver/white title  {SILVER}
Tagline white  {WHITE}
Backing  {BLACK}
""",
        encoding="utf-8",
    )
    print("Done.")


if __name__ == "__main__":
    main()
