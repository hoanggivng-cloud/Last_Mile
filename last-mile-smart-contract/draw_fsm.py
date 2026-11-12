"""Ve so do FSM (may trang thai) cua DeliveryContract.sol.
Cac trang thai va transition lay dung theo code contract.
    python draw_fsm.py
"""
import os
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Circle, Arc

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "docs", "figures", "fsm-delivery-contract.png")

# ---- style ----------------------------------------------------------------
INK        = "#1f2430"   # text
MUTED      = "#5b6472"   # secondary text (edge labels)
EDGE       = "#7a8494"   # arrow color
NEUTRAL_BG, NEUTRAL_BD = "#e9eef6", "#4c78a8"   # active states
GOOD_BG,    GOOD_BD    = "#e2f0dc", "#3d7a3d"   # COMPLETED (terminal)
BAD_BG,     BAD_BD     = "#f9e2e0", "#b0483f"   # CANCELLED (terminal)
WARN_BG,    WARN_BD    = "#fdf1d6", "#a8781f"   # DISPUTED

BW, BH = 2.7, 1.05        # box size

STATES = {
    "CREATED":    (2.0,  3.6, NEUTRAL_BG, NEUTRAL_BD, False),
    "ASSIGNED":   (5.5,  3.6, NEUTRAL_BG, NEUTRAL_BD, False),
    "IN_TRANSIT": (9.0,  3.6, NEUTRAL_BG, NEUTRAL_BD, False),
    "DELIVERED":  (12.5, 3.6, NEUTRAL_BG, NEUTRAL_BD, False),
    "COMPLETED":  (17.2, 3.6, GOOD_BG,    GOOD_BD,    True),
    "DISPUTED":   (12.5, 0.7, WARN_BG,    WARN_BD,    False),
    "CANCELLED":  (17.2, 0.7, BAD_BG,     BAD_BD,     True),
}

fig, ax = plt.subplots(figsize=(15.5, 7))
ax.set_xlim(-0.3, 19.3); ax.set_ylim(-1.8, 6.4)
ax.axis("off")

def box(name):
    cx, cy, bg, bd, terminal = STATES[name]
    ax.add_patch(FancyBboxPatch((cx - BW/2, cy - BH/2), BW, BH,
                 boxstyle="round,pad=0.06", fc=bg, ec=bd, lw=1.6, zorder=3))
    if terminal:  # vien doi cho trang thai ket thuc
        ax.add_patch(FancyBboxPatch((cx - BW/2 + 0.09, cy - BH/2 + 0.09),
                     BW - 0.18, BH - 0.18,
                     boxstyle="round,pad=0.02", fc="none", ec=bd, lw=1.0, zorder=3))
    ax.text(cx, cy, name, ha="center", va="center",
            fontsize=11, fontweight="bold", color=INK, zorder=4)

def arrow(p1, p2, label, lxy, rad=0.0, ha="center"):
    ax.add_patch(FancyArrowPatch(p1, p2, connectionstyle=f"arc3,rad={rad}",
                 arrowstyle="-|>", mutation_scale=14, lw=1.4,
                 color=EDGE, zorder=2, shrinkA=2, shrinkB=2))
    ax.text(*lxy, label, ha=ha, va="center", fontsize=8.2, color=MUTED, zorder=5,
            bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.2))

def R(n): cx, cy, *_ = STATES[n]; return (cx + BW/2, cy)   # canh phai
def L(n): cx, cy, *_ = STATES[n]; return (cx - BW/2, cy)   # canh trai
def B(n): cx, cy, *_ = STATES[n]; return (cx, cy - BH/2)   # canh duoi
def T(n): cx, cy, *_ = STATES[n]; return (cx, cy + BH/2)   # canh tren

for s in STATES: box(s)

# --- start -> CREATED
ax.add_patch(Circle((0.35, 3.6), 0.12, fc=INK, ec=INK, zorder=3))
arrow((0.47, 3.6), L("CREATED"), "createOrder()\nBuyer · khoa ETH vao escrow", (0.62, 4.62), ha="left")

# --- happy path
arrow(R("CREATED"),    L("ASSIGNED"),   "assignShipper()\nSeller",                        (3.75, 4.52))
arrow(R("ASSIGNED"),   L("IN_TRANSIT"), "acceptAssignment()\nShipper",                    (7.25, 4.52))
arrow(R("IN_TRANSIT"), L("DELIVERED"),  "markDelivered(proof)\nShipper · mo cua so 48h",  (10.75, 4.52))

# --- DELIVERED -> COMPLETED (2 duong)
arrow(R("DELIVERED"), L("COMPLETED"),
      "confirmDelivery()\nBuyer · <=48h · tra tien shipper", (14.85, 4.55))
arrow(T("DELIVERED"), T("COMPLETED"),
      "claimTimeout() · bat ky ai · >48h · tra tien shipper", (14.85, 5.85), rad=-0.5)

# --- DELIVERED -> DISPUTED
arrow(B("DELIVERED"), T("DISPUTED"),
      "raiseDispute(reason)\nBuyer · <=48h · mo cua so 72h", (12.65, 2.15), ha="left")

# --- DISPUTED self-loop: submitEvidence (vong cung ben trai hop)
lx = STATES["DISPUTED"][0] - BW/2
ax.add_patch(Arc((lx - 0.05, 0.7), 1.1, 1.0, theta1=90, theta2=270,
             color=EDGE, lw=1.4, zorder=2))
ax.annotate("", xy=(lx - 0.02, 0.2), xytext=(lx - 0.30, 0.26),
            arrowprops=dict(arrowstyle="-|>", color=EDGE, mutation_scale=14))
ax.text(9.55, 0.7, "submitEvidence()\nBuyer / Shipper", ha="center", va="center",
        fontsize=8.2, color=MUTED, bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.2))

# --- DISPUTED -> COMPLETED / CANCELLED
arrow((STATES["DISPUTED"][0]+BW/2, 1.0), (STATES["COMPLETED"][0]-0.6, 3.6-BH/2),
      "resolveDispute(false)\nAdmin · tra tien shipper", (14.35, 2.62), ha="left")
arrow(R("DISPUTED"), L("CANCELLED"),
      "resolveDispute(true)\nAdmin · hoan tien buyer", (14.85, 0.26))
arrow(B("DISPUTED"), B("CANCELLED"),
      "claimDisputeTimeout() · bat ky ai · >72h · hoan tien buyer", (14.85, -1.05), rad=0.45)

# --- chu thich
ax.text(0.1, -1.55,
        "Trang thai vien doi = trang thai ket thuc (terminal).  "
        "COMPLETED: shipper nhan tien qua withdraw().  CANCELLED: buyer nhan hoan tien qua withdraw().",
        fontsize=8.5, color=MUTED)

ax.set_title("So do FSM vong doi don hang - DeliveryContract.sol (enum OrderStatus, 7 trang thai)",
             fontsize=12.5, color=INK, pad=14)

fig.tight_layout()
os.makedirs(os.path.dirname(OUT), exist_ok=True)
fig.savefig(OUT, dpi=160, facecolor="white")
print("Saved ->", OUT)
