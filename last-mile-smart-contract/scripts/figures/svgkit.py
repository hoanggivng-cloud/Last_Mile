"""Minimal SVG canvas for hand-placed, orthogonal figures (Figures 1 and 2).

Units are PostScript points at print size, so an 8 pt label prints at 8 pt and
the SVG needs no rescaling. Text widths are measured with the same Times New
Roman TrueType files that cairosvg uses for the PDF, so boxes fit their text.
"""
from __future__ import annotations

import html
from pathlib import Path

from PIL import ImageFont

_FONT_FILES = {
    (False, False): ["C:/Windows/Fonts/times.ttf", "/usr/share/fonts/truetype/msttcorefonts/Times_New_Roman.ttf",
                     "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"],
    (True, False): ["C:/Windows/Fonts/timesbd.ttf", "/usr/share/fonts/truetype/msttcorefonts/Times_New_Roman_Bold.ttf",
                    "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"],
    (False, True): ["C:/Windows/Fonts/timesi.ttf", "/usr/share/fonts/truetype/msttcorefonts/Times_New_Roman_Italic.ttf",
                    "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf"],
}
_cache: dict = {}

FS = 8.0          # body font size (pt)
LH = 9.4          # line height for FS
STROKE = 0.6


def _font(bold: bool, italic: bool):
    key = (bold, italic and not bold)
    if key not in _cache:
        for f in _FONT_FILES[key]:
            if Path(f).exists():
                _cache[key] = ImageFont.truetype(f, 100)
                break
        else:
            raise SystemExit(f"Times New Roman / Liberation Serif font file not found for {key}")
    return _cache[key]


def width(s: str, size: float = FS, bold: bool = False, italic: bool = False) -> float:
    return _font(bold, italic).getlength(s) * size / 100.0


class Canvas:
    def __init__(self, w: float, h: float, font: str = "Times New Roman"):
        self.w, self.h, self.font = w, h, font
        self.items: list[str] = []

    # ------------------------------------------------------------- text ----
    def text(self, x, y, s, size=FS, bold=False, italic=False, anchor="start"):
        """y is the baseline."""
        attrs = f'x="{x:.2f}" y="{y:.2f}" font-size="{size}"'
        if bold:
            attrs += ' font-weight="bold"'
        if italic:
            attrs += ' font-style="italic"'
        if anchor != "start":
            attrs += f' text-anchor="{anchor}"'
        self.items.append(f"<text {attrs}>{html.escape(s, quote=False)}</text>")

    def lines(self, x, top, rows, size=FS, lh=LH, anchor="start"):
        """rows: list of str or (str, bold). top = top of the first line box."""
        asc = size * 0.80
        for i, r in enumerate(rows):
            s, b = (r, False) if isinstance(r, str) else r
            self.text(x, top + asc + i * lh, s, size, b, anchor=anchor)
        return top + len(rows) * lh

    @staticmethod
    def block_size(rows, size=FS, lh=LH):
        w = max((width(r if isinstance(r, str) else r[0], size, False if isinstance(r, str) else r[1]) for r in rows),
                default=0)
        return w, len(rows) * lh

    # ----------------------------------------------------------- shapes ----
    def rect(self, x, y, w, h, dash=False, double=False, sw=STROKE, fill="none"):
        d = ' stroke-dasharray="3,2"' if dash else ""
        self.items.append(f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" fill="{fill}" '
                          f'stroke="black" stroke-width="{sw}"{d}/>')
        if double:
            g = 1.8
            self.items.append(f'<rect x="{x + g:.2f}" y="{y + g:.2f}" width="{w - 2 * g:.2f}" height="{h - 2 * g:.2f}" '
                              f'fill="none" stroke="black" stroke-width="{sw}"/>')

    def dot(self, x, y, r=2.6):
        self.items.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{r}" fill="black"/>')

    def poly(self, pts, head="filled", dash=False, sw=STROKE):
        """Orthogonal polyline; arrowhead at the last point ('filled', 'hollow' or None)."""
        pts = [tuple(p) for p in pts]
        (x1, y1), (x2, y2) = pts[-2], pts[-1]
        L = 5.0 if head == "filled" else 7.0
        hw = 2.2 if head == "filled" else 3.4
        ux, uy = (x2 - x1), (y2 - y1)
        n = (ux * ux + uy * uy) ** 0.5
        ux, uy = ux / n, uy / n
        line_pts = pts[:-1] + [(x2 - ux * L, y2 - uy * L)] if head else pts
        d = ' stroke-dasharray="3,2"' if dash else ""
        self.items.append('<polyline points="' + " ".join(f"{x:.2f},{y:.2f}" for x, y in line_pts) +
                          f'" fill="none" stroke="black" stroke-width="{sw}" stroke-linejoin="miter"{d}/>')
        if head:
            bx, by = x2 - ux * L, y2 - uy * L
            px, py = -uy * hw, ux * hw
            tri = f"{x2:.2f},{y2:.2f} {bx + px:.2f},{by + py:.2f} {bx - px:.2f},{by - py:.2f}"
            fill = "black" if head == "filled" else "white"
            self.items.append(f'<polygon points="{tri}" fill="{fill}" stroke="black" stroke-width="{sw}"/>')

    def line(self, x1, y1, x2, y2, dash=False, sw=STROKE):
        self.poly([(x1, y1), (x2, y2)], head=None, dash=dash, sw=sw)

    # ------------------------------------------------------------- save ----
    def save(self, path: Path):
        body = "\n".join(self.items)
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w:.2f}pt" height="{self.h:.2f}pt" '
               f'viewBox="0 0 {self.w:.2f} {self.h:.2f}" font-family="{self.font}">\n'
               f'<rect x="0" y="0" width="{self.w:.2f}" height="{self.h:.2f}" fill="white"/>\n{body}\n</svg>\n')
        Path(path).write_text(svg, encoding="utf-8")
