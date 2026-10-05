"""Generate Figure 2 (System Architecture) as SVG, matching the deployed prototype."""
from PIL import ImageFont
from xml.sax.saxutils import escape
import sys

W, H = 1520, 1050
FONT = "Arial, Helvetica, sans-serif"
F_REG = "C:/Windows/Fonts/arial.ttf"
F_BOLD = "C:/Windows/Fonts/arialbd.ttf"
_fonts = {}
problems = []


def tw(text, size, bold=False):
    key = (size, bold)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(F_BOLD if bold else F_REG, size)
    return _fonts[key].getlength(text)


out = []
layers_out = []
lines_out = []
text_boxes = []  # (x0, y0, x1, y1, text) for overlap checks


def add_text(x, y, s, size=12, bold=False, anchor="start", italic=False, fill="#000"):
    w = tw(s, size, bold)
    x0 = {"start": x, "middle": x - w / 2, "end": x - w}[anchor]
    text_boxes.append((x0, y - size * 0.8, x0 + w, y + size * 0.25, s))
    out.append(
        f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}"'
        f'{" font-weight=\"bold\"" if bold else ""}{" font-style=\"italic\"" if italic else ""}'
        f' fill="{fill}">{escape(s)}</text>'
    )
    return x0, x0 + w


def rect(x, y, w, h, fill="#fff", stroke="#000", sw=1.5, dash=None, rx=0):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def box(x, y, w, h, title, lines=(), dash=None, fill="#fff", pad=12):
    rect(x, y, w, h, fill=fill, dash=dash, stroke="#000")
    n = 1 + len(lines)
    block = 17 + 16 * (n - 1)
    ty = y + (h - block) / 2 + 13
    cx = x + w / 2
    for s, size, bold in [(title, 14, True)] + [(l, 12, False) for l in lines]:
        x0, x1 = add_text(cx, ty, s, size, bold, "middle")
        if x0 < x + pad or x1 > x + w - pad:
            problems.append(f"overflow: '{s}' in box at ({x},{y}) width {w}")
        ty += 17 if s == title else 16
    if ty - 16 + 4 > y + h:
        problems.append(f"vertical overflow in box '{title}'")


def layer(x, y, w, h, title, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    layers_out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="0" fill="#fff" stroke="#000" stroke-width="1.2"{d}/>')
    add_text(x + 16, y + 21, title, 13, True)


def line(pts, arrow=True, dash=None, marker="arr"):
    d = " ".join(f"{'M' if i == 0 else 'L'}{x},{y}" for i, (x, y) in enumerate(pts))
    ds = f' stroke-dasharray="{dash}"' if dash else ""
    m = f' marker-end="url(#{marker})"' if arrow else ""
    lines_out.append(f'<path d="{d}" fill="none" stroke="#000" stroke-width="1.5"{ds}{m}/>')


# ---------------------------------------------------------------- title
out.append(f'<rect x="10" y="10" width="{W-20}" height="{H-20}" fill="none" stroke="#000" stroke-width="1.5"/>')
add_text(W / 2, 44, "LAST-MILE DELIVERY ESCROW — SYSTEM ARCHITECTURE (DEPLOYED PROTOTYPE)", 20, True, "middle")

# ---------------------------------------------------------------- actors
actors = [
    ("Buyer", "locks fee · confirms · disputes"),
    ("Seller", "assigns shipper (no payout)"),
    ("Shipper", "delivers · receives payout"),
    ("Platform Admin", "owner() — single EOA"),
]
centers = []
for i, (t, s) in enumerate(actors):
    x = 60 + i * 255
    box(x, 68, 220, 58, t, [s])
    centers.append(x + 110)
    line([(x + 110, 126), (x + 110, 146)], arrow=False)
line([(centers[0], 146), (centers[-1], 146)], arrow=False)
line([(850, 146), (850, 200)])

# ---------------------------------------------------------------- client layer
layer(30, 162, 1050, 168, "CLIENT LAYER — frontend/ (React 19 + Vite + TypeScript SPA)")
box(50, 200, 570, 112, "viem client layer", [
    "hooks: useDeliveryContract · useRole",
    "publicClient (reads) + walletClient (writes)",
    "target: chainId 31337, contract 0x5FbD…0aa3 (hard-coded)",
])
box(680, 200, 380, 112, "Role-based UI screens", [
    "Connect · Buyer · Seller · Shipper · Admin",
    "role derived on-chain: owner(),",
    "order.buyer / order.seller / order.shipper",
])
line([(680, 256), (620, 256)])
add_text(650, 249, "calls", 11, anchor="middle")

# ---------------------------------------------------------------- wallet layer
layer(30, 350, 1050, 130, "WALLET LAYER")
box(580, 380, 330, 60, "Browser wallet — MetaMask", ["EIP-1193 injected provider (window.ethereum)"])
line([(600, 312), (600, 380)])
add_text(610, 372, "eth_requestAccounts · sign tx", 11)
line([(600, 440), (600, 535)])
add_text(610, 466, "signed tx (eth_sendTransaction)", 11)
# direct read path
line([(330, 312), (330, 535)])
add_text(342, 398, "publicClient reads:", 11, bold=True)
add_text(342, 413, "readContract,", 11)
add_text(342, 428, "waitForTransactionReceipt", 11)
add_text(342, 443, "(HTTP JSON-RPC 127.0.0.1:8545)", 11)

# ---------------------------------------------------------------- networks
layer(30, 500, 1050, 150, "BLOCKCHAIN NETWORKS (JSON-RPC)")
box(50, 535, 570, 95, "Hardhat Network — chainId 31337 (local)", [
    "npx hardhat node @ 127.0.0.1:8545 / in-process network",
    "frontend demo · tests · coverage · gas benchmark · RQ3",
])
box(660, 535, 400, 95, "Ethereum Sepolia — chainId 11155111", [
    "final deployment 0x81578Eb0…A638",
    "owner() = single EOA (no Timelock / Multisig)",
    "latency experiment: 30 × createOrder()",
    "source not verified on Etherscan",
])
# same bytecode on both networks
line([(335, 630), (335, 718)])
line([(860, 630), (860, 718)])
add_text(597, 670, "same frozen bytecode executes on-chain", 11, anchor="middle", italic=True)

# ---------------------------------------------------------------- contracts
layer(30, 680, 1050, 225, "ON-CHAIN SMART CONTRACT")
box(200, 718, 760, 82, "DeliveryContract.sol  (Solidity 0.8.28, frozen protocol v1)", [
    "order FSM · delivery-fee escrow · platform fee · dispute bond · 48 h / 72 h timeouts",
    "pull-payment withdraw() · evidence references stored as strings (URI / hash)",
])
box(50, 830, 400, 60, "OpenZeppelin Contracts v5", ["Ownable · Pausable · ReentrancyGuard"])
box(490, 830, 570, 60, "Admin access: owner() = single EOA (no Timelock / Multisig)", [
    "onlyOwner: setPlatformFeeRate · resolveDispute · pause · unpause",
])
line([(250, 830), (250, 800)], marker="inh")
add_text(262, 820, "inherits", 11)
line([(780, 830), (780, 800)])
add_text(792, 820, "onlyOwner", 11)

# ---------------------------------------------------------------- off-chain
line([(470, 800), (470, 960)], dash="6 4")
add_text(482, 922, "reference strings only (metadataURI, proofHash, evidenceHash)", 11)
layer(30, 930, 1050, 100, "OFF-CHAIN EVIDENCE — OUTSIDE PROTOTYPE SCOPE", dash="6 4")
box(200, 960, 760, 58, "Off-chain evidence files (no storage / encryption implemented)", [
    "demo uses placeholder ipfs:// URIs; RQ3 checks keccak256(local evidence JSON) vs on-chain evidenceHash",
], dash="6 4", fill="#fff")

# ---------------------------------------------------------------- tooling
layer(1150, 68, 340, 962, "DEV & EVALUATION TOOLING")
tb = 1170
box(tb, 105, 300, 72, "Hardhat 2.28 + ethers v6", ["compile · 60 tests (50 functional + 10 equivalence)", "Ignition deployment scripts"])
box(tb, 192, 300, 60, "solidity-coverage", ["100% stmts · 100% funcs · 100% lines", "95.71% branches"])
box(tb, 263, 300, 56, "Slither 0.11.6", ["0 High / Critical findings"])
box(tb, 334, 300, 96, "Gas benchmark", [
    "hardhat-gas-reporter + measure-gas.js",
    "vs DeliveryContractBaseline.sol",
    "(unoptimized; local Hardhat only)",
])
box(tb, 447, 300, 72, "RQ3 reconstruction", ["rq3-reconstruct.js on local Hardhat", "(evm_increaseTime for 48 h / 72 h)"])
box(tb, 535, 300, 95, "Sepolia deployment & latency", [
    "Ignition DeliveryContractModule",
    "measure-sepolia-latency.js (n = 30, final contract)",
    "mean 13.696 s · median 12.139 s",
    "random 1–10 min between transactions",
])
line([(1170, 582), (1060, 582)])
add_text(1115, 568, "--network", 11, anchor="middle")
add_text(1115, 602, "sepolia", 11, anchor="middle")
line([(1320, 630), (1320, 675)])
add_text(1330, 657, "CSV / JSON raw data", 11)
box(tb, 675, 300, 72, "Jupyter notebook", ["Last_Mile_Project_Report.ipynb", "gas · latency · RQ3 · coverage"])

# legend
layers_out.append(f'<rect x="{tb}" y="900" width="300" height="110" rx="0" fill="#fff" stroke="#000" stroke-width="1"/>')
add_text(tb + 14, 922, "Legend", 12, True)
line([(tb + 14, 944), (tb + 64, 944)])
add_text(tb + 76, 948, "call / data flow", 11)
line([(tb + 14, 968), (tb + 64, 968)], marker="inh")
add_text(tb + 76, 972, "inheritance", 11)
rect(tb + 14, 984, 50, 16, fill="#fff", stroke="#000", sw=1.2, dash="6 4", rx=0)
add_text(tb + 76, 996, "outside prototype scope", 11)

# ---------------------------------------------------------------- overlap check
for i in range(len(text_boxes)):
    for j in range(i + 1, len(text_boxes)):
        a, b = text_boxes[i], text_boxes[j]
        if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
            problems.append(f"text overlap: '{a[4]}' <> '{b[4]}'")

defs = """<defs>
<marker id="arr" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#000"/></marker>
<marker id="inh" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0,0 L12,6 L0,12 z" fill="#fff" stroke="#000" stroke-width="1.2"/></marker>
</defs>"""
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{FONT}">'
       f'<rect width="{W}" height="{H}" fill="#fff"/>{defs}' + "\n".join(layers_out + lines_out + out) + "</svg>")
open(sys.argv[1], "w", encoding="utf-8").write(svg)
print("\n".join(problems) or "OK: no overflow / overlap")
