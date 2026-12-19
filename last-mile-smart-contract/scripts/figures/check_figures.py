"""No-overlap and legibility check for docs/figures/*.pdf.

For each figure PDF (exported from the SVG by cairosvg, at print size):
  (a) no two word boxes intersect,
  (b) no word box is crossed by a stroked line / curve / rectangle edge
      (curves are flattened from their Bezier control points),
  (c) every word lies inside the page,
  (d) every glyph is at least 8 pt at the printed size (16 cm wide).
Word boxes are shrunk slightly before testing (0.4 pt horizontally, 18 % of the
line height vertically) so that a stroke passing through the empty
ascender/descender band, or touching a box corner, is not reported; any stroke
through the glyph body is.

Usage: python check_figures.py [fig1_fsm fig2_architecture ...]
Writes docs/figures/no-overlap-report.txt and exits 1 if any check fails.
"""
from __future__ import annotations

import sys
from itertools import combinations

import pdfplumber

import figlib as F

FIGS = ["fig1_fsm", "fig2_architecture", "fig3_sequence", "fig4_gas"]
MAX_WIDTH_CM = {"fig1_fsm": 22.0}  # 11 pt native-size landscape export
SHRINK_X, SHRINK_Y_FRAC = 0.4, 0.18
MAX_HEIGHT_CM = {"fig3_sequence": 25.7}   # Figure 3: one full A4 text block (2 cm top/bottom margins)
DEFAULT_MAX_HEIGHT_CM = 23.0             # others: leave room for the caption on the page


def _is_white(c) -> bool:
    if c is None:
        return True
    if isinstance(c, (int, float)):
        return c >= 0.99
    vals = [v for v in c if isinstance(v, (int, float))]
    return bool(vals) and all(v >= 0.99 for v in vals[:3])


def _bezier(p0, p1, p2, p3, n=16):
    pts = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def segments(page):
    segs = []
    for obj in page.objects.get("rect", []):
        if not obj.get("stroke"):
            continue
        x0, x1, t, b = obj["x0"], obj["x1"], obj["top"], obj["bottom"]
        segs += [((x0, t), (x1, t)), ((x1, t), (x1, b)), ((x1, b), (x0, b)), ((x0, b), (x0, t))]
    for kind in ("line", "curve"):
        for obj in page.objects.get(kind, []):
            stroked = obj.get("stroke")
            filled_dark = obj.get("fill") and not _is_white(obj.get("non_stroking_color"))
            if not stroked and not filled_dark:
                continue
            path = obj.get("path")
            if not path:
                pts = obj.get("pts") or []
                segs += list(zip(pts, pts[1:]))
                continue
            cur = start = None
            for cmd in path:
                op = cmd[0]
                if op == "m":
                    cur = start = cmd[1]
                elif op == "l":
                    segs.append((cur, cmd[1])); cur = cmd[1]
                elif op == "c":
                    pts = _bezier(cur, cmd[1], cmd[2], cmd[3])
                    prev = cur
                    for p in pts:
                        segs.append((prev, p)); prev = p
                    cur = cmd[3]
                elif op == "h" and cur is not None and start is not None:
                    segs.append((cur, start)); cur = start
    return segs


def _seg_hits_box(p, q, box) -> bool:
    """Liang-Barsky clip of segment pq against box (x0, top, x1, bottom)."""
    x0, t0, x1, b0 = box
    (px, py), (qx, qy) = p, q
    dx, dy = qx - px, qy - py
    u0, u1 = 0.0, 1.0
    for pk, qk in ((-dx, px - x0), (dx, x1 - px), (-dy, py - t0), (dy, b0 - py)):
        if pk == 0:
            if qk < 0:
                return False
        else:
            r = qk / pk
            if pk < 0:
                u0 = max(u0, r)
            else:
                u1 = min(u1, r)
            if u0 > u1:
                return False
    return True


def check(fig: str) -> dict:
    pdf = F.OUT_DIR / f"{fig}.pdf"
    with pdfplumber.open(pdf) as doc:
        page = doc.pages[0]
        W, H = page.width, page.height
        words = page.extract_words(x_tolerance=1.0, y_tolerance=1.0, use_text_flow=True)
        sizes = [c["size"] for c in page.chars]
        segs = segments(page)

        def shrunk(w):
            h = w["bottom"] - w["top"]
            return (w["x0"] + SHRINK_X, w["top"] + SHRINK_Y_FRAC * h, w["x1"] - SHRINK_X, w["bottom"] - SHRINK_Y_FRAC * h)

        boxes = [(w["text"], shrunk(w)) for w in words]
        overl = [(a[0], b[0]) for a, b in combinations(boxes, 2)
                 if a[1][0] < b[1][2] and b[1][0] < a[1][2] and a[1][1] < b[1][3] and b[1][1] < a[1][3]]
        crossed = sorted({t for t, bx in boxes for p, q in segs if _seg_hits_box(p, q, bx)})
        outside = [w["text"] for w in words if w["x0"] < 0 or w["top"] < 0 or w["x1"] > W or w["bottom"] > H]
    width_cm, height_cm = W / F.PT_PER_CM, H / F.PT_PER_CM
    min_size = min(sizes) if sizes else None
    res = {
        "figure": fig, "page_cm": (round(width_cm, 2), round(height_cm, 2)), "words": len(words),
        "stroke_segments": len(segs), "min_font_pt": round(min_size, 2) if min_size else None,
        "a_text_overlaps": overl, "b_text_crossed_by_line": crossed, "c_text_outside_page": outside,
        "d_font_below_8pt": bool(min_size is not None and min_size < F.MIN_FONT_PT - 0.05),
        "max_width_cm": MAX_WIDTH_CM.get(fig, F.PRINT_WIDTH_CM),
        "width_ok": width_cm <= MAX_WIDTH_CM.get(fig, F.PRINT_WIDTH_CM) + 0.01,
        "height_ok": height_cm <= MAX_HEIGHT_CM.get(fig, DEFAULT_MAX_HEIGHT_CM),
    }
    res["pass"] = (not overl and not crossed and not outside and not res["d_font_below_8pt"]
                   and res["width_ok"] and res["height_ok"])
    return res


def main(argv):
    figs = argv or [f for f in FIGS if (F.OUT_DIR / f"{f}.pdf").exists()]
    lines, ok = [], True
    for fig in figs:
        r = check(fig)
        ok &= r["pass"]
        lines += [
            f"{fig}: {'PASS' if r['pass'] else 'FAIL'}",
            f"  page {r['page_cm'][0]} x {r['page_cm'][1]} cm; {r['words']} words; "
            f"{r['stroke_segments']} stroke segments; min glyph size {r['min_font_pt']} pt",
            f"  (a) overlapping text boxes: {len(r['a_text_overlaps'])} {r['a_text_overlaps'][:10]}",
            f"  (b) text crossed by a line/arrow: {len(r['b_text_crossed_by_line'])} {r['b_text_crossed_by_line'][:15]}",
            f"  (c) text outside page: {len(r['c_text_outside_page'])} {r['c_text_outside_page'][:10]}",
            f"  (d) glyphs below 8 pt: {'yes' if r['d_font_below_8pt'] else 'no'}; "
            f"width <= {r['max_width_cm']:g} cm: {r['width_ok']}; height limit ok: {r['height_ok']}",
        ]
    report = "\n".join(lines)
    print(report)
    if not argv:
        (F.OUT_DIR / "no-overlap-report.txt").write_text(report + "\n", encoding="utf-8")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
