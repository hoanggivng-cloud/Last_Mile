"""Figure 4 - per-function gas, baseline vs optimized (matplotlib).

Data: results/gas-v1.1/gas-final.json (11 functions) + cancelOrder-gas.txt
(cancelOrder called in CREATED). Lifecycle order. Baseline = white, black
outline, hatched; optimized = solid black. Percentage change above each pair.
"""
from __future__ import annotations

import matplotlib

matplotlib.use("svg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402

import figlib as F  # noqa: E402

FIG = "fig4_gas"


def pct_label(p: float) -> str:
    if abs(p) < 0.005:
        return "0%"
    return f"{'+' if p > 0 else '−'}{abs(p):.2f}%"


def main():
    F.OUT_DIR.mkdir(parents=True, exist_ok=True)
    g = F.gas()
    rows = g["rows"]
    names = F.LIFECYCLE
    base = [rows[n]["baseline"] for n in names]
    opt = [rows[n]["optimized"] for n in names]
    pct = [rows[n]["pct"] for n in names]
    # cross-check the stored percentage against the raw numbers
    for n, b, o, p in zip(names, base, opt, pct):
        assert abs((o - b) / b * 100 - p) < 0.01, (n, b, o, p)

    plt.rcParams.update({
        "font.family": "serif", "font.serif": F.FONT_FALLBACK, "font.size": 8.5,
        "svg.fonttype": "none", "axes.linewidth": 0.8, "hatch.linewidth": 0.6,
        "xtick.major.width": 0.8, "ytick.major.width": 0.8,
    })
    # Horizontal grouped bars: function names stay horizontal (no rotated labels), lifecycle
    # order reads top to bottom.
    w_in = F.PRINT_WIDTH_CM / 2.54
    fig, ax = plt.subplots(figsize=(w_in, 9.0 / 2.54))
    n = len(names)
    y = [n - 1 - i for i in range(n)]
    bh = 0.38
    ax.barh([v + bh / 2 for v in y], base, bh, color="white", edgecolor="black", linewidth=0.8,
            hatch="////", label="Baseline")
    ax.barh([v - bh / 2 for v in y], opt, bh, color="black", edgecolor="black", linewidth=0.8,
            label="Optimized")
    top = max(base + opt)
    for v, b, o, p in zip(y, base, opt, pct):
        ax.text(max(b, o) + top * 0.015, v, pct_label(p), ha="left", va="center", fontsize=8)
    labels = [f"{nm} (CREATED)" if nm == "cancelOrder" else nm for nm in names]
    ax.set_yticks(y)
    ax.set_yticklabels(labels)
    ax.set_ylim(-0.6, n - 0.4)
    ax.set_xlim(0, top * 1.17)
    ax.set_xlabel("Gas used")
    ax.xaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{int(v):,}"))
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(loc="lower right", frameon=True, edgecolor="black", fancybox=False, framealpha=1)
    fig.tight_layout(pad=0.3)
    svg = F.OUT_DIR / f"{FIG}.svg"
    fig.savefig(svg)
    plt.close(fig)
    size = F.normalize_svg_size(svg)
    F.export(svg)
    F.write_provenance(FIG, [
        {"label": f"{n}: baseline {b:,}, optimized {o:,}, {pct_label(p)}",
         "source": g["_src"][1] if n == "cancelOrder" else g["_src"][0],
         "field": "CREATED row" if n == "cancelOrder" else "rows[].baselineGas / optimizedGas / changePct"}
        for n, b, o, p in zip(names, base, opt, pct)
    ])
    print(FIG, {k: round(v, 2) for k, v in size.items()})


if __name__ == "__main__":
    main()
