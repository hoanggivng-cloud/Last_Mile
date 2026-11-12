"""Ve bieu do: gas tieu thu moi ham - baseline (chua toi uu) vs optimized.
So lieu doc tu gas-data.json (do that bang scripts/measure-gas.js).
    python plot_gas.py
Output: docs/figures/gas-per-function.png. Official paper figures (Figures 1-4) are produced by
scripts/figures/build_all.py; this script is a legacy plot.
"""
import json, os
import numpy as np
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "gas-data.json"), encoding="utf-8") as f:
    rows = json.load(f)["rows"]

funcs     = [r["function"]  for r in rows]
baseline  = [r["baseline"]  for r in rows]
optimized = [r["optimized"] for r in rows]
saved_pct = [r["savedPct"]  for r in rows]

x, w = np.arange(len(funcs)), 0.4
fig, ax = plt.subplots(figsize=(13, 7))
b1 = ax.bar(x - w/2, baseline,  w, label="Unoptimized baseline", color="#d65f5f", edgecolor="black", lw=0.4)
b2 = ax.bar(x + w/2, optimized, w, label="Optimized contract",   color="#4c78a8", edgecolor="black", lw=0.4)

for bars in (b1, b2):
    for r in bars:
        ax.annotate(f"{r.get_height()/1000:.0f}k", (r.get_x()+r.get_width()/2, r.get_height()),
                    xytext=(0, 3), textcoords="offset points", ha="center", va="bottom", fontsize=7)

for i, pct in enumerate(saved_pct):
    if pct > 0:
        ax.annotate(f"-{pct:.0f}%", (x[i], max(baseline[i], optimized[i])), xytext=(0, 16),
                    textcoords="offset points", ha="center", fontsize=8, color="#2a7d2a", fontweight="bold")

ax.set_ylabel("Gas consumed (per call)")
ax.set_title("Per-function gas consumption: unoptimized baseline vs optimized contract\n"
             "DeliveryContract - solc 0.8.28, optimizer runs=200, viaIR")
ax.set_xticks(x); ax.set_xticklabels(funcs, rotation=35, ha="right", fontsize=9)
ax.legend(loc="upper right"); ax.grid(axis="y", linestyle="--", alpha=0.4)
ax.set_ylim(0, max(baseline) * 1.18)
ax.yaxis.set_major_formatter(lambda v, _: f"{v/1000:.0f}k")
fig.tight_layout()

out = os.path.join(HERE, "docs", "figures", "gas-per-function.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
fig.savefig(out, dpi=160)
print("Saved ->", out)
