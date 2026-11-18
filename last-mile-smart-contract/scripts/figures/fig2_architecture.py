"""Figure 2: landscape architecture and evaluation, 17.8 cm at print size.

Evidence is pinned to deliveryescrow-paper-evaluation (c72a8ec1...). This
standalone generator writes ONLY fig2_architecture.svg/.pdf/.png; shared
provenance, reports, other figures and evaluation data are never rewritten.
Body text is 8 pt at the final two-column width. Dashed arrows denote HTTP
reads/receipt polling, solid arrows denote calls/writes, hollow heads inheritance.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from io import BytesIO

import figlib as F
import svgkit as K

FIG = "fig2_architecture"
REFERENCE_TAG = "deliveryescrow-paper-evaluation"
REFERENCE_SHA = "c72a8ec1e7bc2ab66384bc0430a6053e66e2a64e"
PRINT_WIDTH_CM = 17.8
PAD = 5.0
LH = 9.4


def _locked(root, name):
    lock = json.loads((root / "package-lock.json").read_text(encoding="utf-8"))
    return lock["packages"]["node_modules/" + name]["version"]


def verify_reference():
    """Reject drifting input data; the editable generator itself is excluded."""
    repo = F.ROOT.parent
    def git(*args):
        return subprocess.check_output(["git", "-C", str(repo), *args])
    actual = git("rev-parse", REFERENCE_TAG + "^{}").decode().strip()
    if actual != REFERENCE_SHA:
        raise SystemExit(f"{REFERENCE_TAG} points to {actual}, expected {REFERENCE_SHA}")
    inputs = [
        "contracts/DeliveryContract.sol", "package-lock.json", "frontend/package-lock.json",
        "frontend/package.json", "frontend/src/hooks/useDeliveryContract.ts",
        "frontend/src/hooks/useRole.ts", "frontend/src/App.tsx",
        "ignition/modules/DeliveryContract.js", "scripts/rq3-reconstruct.js",
        "ignition/deployments/sepolia-v1_1/deployed_addresses.json",
        "results/tests-v1.1/hardhat-tests.json", "results/tests-v1.1/forge-tests.json",
        "results/coverage-v1.1/coverage-summary.json", "results/mutants-v1.1/summary.csv",
        "results/slither-v1.1/slither-main-report.json", "notebook/slither/analysis.md",
        "results/gas-v1.1/gas-final.json", "results/gas-v1.1/cancelOrder-gas.txt",
        "results/rq3-v1.1/rq3-reconstruction.json", "results/rq3-v1.1/rq3-reconstruction.csv",
        "results/rq3-v1.1/scenario-metadata.json", "results/rq3-v1.1/rq3-evidence-integrity.json",
        "results/sepolia-v1.1/sepolia-latency-30.json",
        "results/sepolia-v1.1/sepolia-latency-30.csv",
        "results/sepolia-v1.1/sepolia-latency-audit.json",
        "results/sepolia-v1.1/sepolia-latency-stats.json",
        "results/sepolia-v1.1/etherscan-verification.json",
        "results/sepolia-v1.1/ownership-transfer.json",
    ]
    for rel in inputs:
        committed = git("show", f"{REFERENCE_SHA}:last-mile-smart-contract/{rel}")
        current = (F.ROOT / rel).read_bytes()
        if current.replace(b"\r\n", b"\n") != committed.replace(b"\r\n", b"\n"):
            raise SystemExit(f"Figure 2 input differs from cited commit: {rel}")
    return len(inputs)


def facts() -> dict:
    R = F.ROOT
    src = F.contract_source()
    hdr = F.contract_header()
    k = F.contract_constants()
    fe_dir = R / "frontend"
    fe_pkg = json.loads((fe_dir / "package.json").read_text(encoding="utf-8"))
    hook = (fe_dir / "src" / "hooks" / "useDeliveryContract.ts").read_text(encoding="utf-8")
    role = (fe_dir / "src" / "hooks" / "useRole.ts").read_text(encoding="utf-8")
    app = (fe_dir / "src" / "App.tsx").read_text(encoding="utf-8")
    screens = sorted(p.stem.replace("Screen", "") for p in (fe_dir / "src" / "screens").glob("*Screen.tsx"))

    # ---- facts drawn on the figure, each checked against its source -------------------------
    assert "createPublicClient" in hook and "createWalletClient" in hook and "custom(" in hook
    assert "eth_requestAccounts" in hook and "window.ethereum" in hook and "MetaMask" in hook
    assert "VITE_NETWORK === 'sepolia'" in hook and "id: 31337" in hook and "id: 11155111" in hook
    assert "http://127.0.0.1:8545" in hook
    assert "evidenceHash: 'ipfs://evidence-demo'" in hook and "proofHash: 'ipfs://proof-demo'" in hook
    assert "ownerAddress" in role and "sellerOrders" in role and "shipperOrders" in role
    assert "functionName: 'owner'" in hook and "functionName: 'getOrder'" in hook
    assert set(screens) == {"Connect", "Buyer", "Seller", "Shipper", "Admin"}, screens
    assert all(f"<{s}Screen" in app for s in screens)
    assert "constructor() Ownable(msg.sender)" in src            # owner = deployer EOA
    ignition = (R / "ignition" / "modules" / "DeliveryContract.js").read_text(encoding="utf-8")
    assert 'm.contract("DeliveryContract")' in ignition and "Timelock" not in ignition
    only_owner = sorted(re.findall(r"function\s+(\w+)\([^)]*\)[^{]*\bonlyOwner\b", src))
    assert only_owner == ["pause", "resolveDispute", "setPlatformFeeRate", "unpause"], only_owner
    F.require_in("createOrder", r"uint256 fee = \(msg\.value \* platformFeeRate\) / 10_000", r"platformFee: fee")
    F.require_in("withdraw", r"pendingWithdrawals\[msg\.sender\] = 0")
    assert re.search(r"string\s+proofHash;", src) and re.search(r"string\s+metadataURI;", src)
    assert re.search(r"string\s+buyerEvidenceHash;", src) and re.search(r"string\s+shipperEvidenceHash;", src)

    ver = {
        "react": _locked(fe_dir, "react").split(".")[0],
        "vite": _locked(fe_dir, "vite").split(".")[0],
        "viem": _locked(fe_dir, "viem").split(".")[0],
        "hardhat": _locked(R, "hardhat"),
        "ethers": _locked(R, "ethers"),
        "oz": _locked(R, "@openzeppelin/contracts"),
    }
    assert "typescript" in fe_pkg.get("devDependencies", {})
    slither_txt = (R / "notebook" / "slither" / "analysis.md").read_text(encoding="utf-8")
    ver["slither"] = re.search(r"slither (\d+\.\d+\.\d+)", slither_txt).group(1)
    gas = F.gas()
    gas_meta = json.loads((F.RESULTS / "gas-v1.1" / "gas-final.json").read_text(encoding="utf-8"))["meta"]
    assert gas_meta["baseline"].startswith("DeliveryContractBaseline.sol")
    rq3_js = (R / "scripts" / "rq3-reconstruct.js").read_text(encoding="utf-8")
    assert "evm_increaseTime" in rq3_js
    sep_raw = json.loads((F.RESULTS / "sepolia-v1.1" / "sepolia-latency-30.json").read_text(encoding="utf-8"))["meta"]
    assert sep_raw["confirmationsRequested"] == 1 and "createOrder()" in sep_raw["experiment"]
    return {"hdr": hdr, "k": k, "screens": screens, "ver": ver, "only_owner": only_owner,
            "t": F.hardhat_tests(), "cov": F.coverage(), "fz": F.forge_tests(), "mu": F.mutants(),
            "sl": F.slither(), "gas": gas, "rq": F.rq3(), "sp": F.sepolia(),
            "sep_delay": (sep_raw["minDelaySec"] // 60, sep_raw["maxDelaySec"] // 60)}


class Draw:
    def __init__(self, canvas):
        self.c = canvas
        self.boxes = []

    def wrap(self, text, width, bold=False):
        rows, line = [], ""
        for word in text.split():
            trial = (line + " " + word).strip()
            if K.width(trial, bold=bold) > width and line:
                rows.append(line)
                line = word
            else:
                line = trial
        if line:
            rows.append(line)
        if any(K.width(row, bold=bold) > width + .01 for row in rows):
            raise ValueError(f"Unbreakable label exceeds box: {text}")
        return [(row, bold) for row in rows]

    def rows(self, title, lines, width):
        result = self.wrap(title, width, True)
        for line in lines:
            result += self.wrap(line, width)
        return result

    def box(self, x, y, w, title, lines=(), height=None, dash=False):
        rows = self.rows(title, lines, w - 2 * PAD)
        needed = len(rows) * LH + 2 * PAD
        h = max(height or 0, needed)
        self.c.rect(x, y, w, h, dash=dash, fill="white")
        self.c.lines(x + PAD, y + PAD, rows, lh=LH)
        b = (x, y, w, h)
        self.boxes.append(b)
        return b


def build():
    f = facts()
    t, cov, fz, mu, sl, rq, sp = (f[n] for n in ("t", "cov", "fz", "mu", "sl", "rq", "sp"))
    assert (t["functional"], t["equivalence"], t["v1_reproduction"], t["total"]) == (78, 12, 6, 96)
    assert (fz["invariants"], fz["fuzz"], mu["killed"], mu["total"]) == (7, 3, 8, 8)
    assert rq["identical"] and rq["orders"] == 8 and rq["matrix_rows"] == 153
    assert (sp["n"], sp["requested"]) == (30, 30)
    functions = len(f["gas"]["rows"])
    measured_cases = functions - 1 + len(f["gas"]["cancel_states"])
    assert (functions, measured_cases) == (12, 14)
    assert (f["k"]["EVIDENCE_WINDOW"], f["k"]["DISPUTE_TIMEOUT"]) == (86400, 259200)
    assert [n for n in F.LIFECYCLE if F.is_pausable(n)] == ["createOrder", "assignShipper"]
    F.require_in("resolveDispute", r"block.timestamp >= deadline - DISPUTE_TIMEOUT \+ EVIDENCE_WINDOW",
                 r"block.timestamp <= deadline")
    ownable = (F.ROOT / "node_modules/@openzeppelin/contracts/access/Ownable.sol").read_text(encoding="utf-8")
    assert "function transferOwnership(address newOwner) public virtual onlyOwner" in ownable
    assert _locked(F.ROOT, "@openzeppelin/contracts") == "5.6.1"

    width = PRINT_WIDTH_CM * F.PT_PER_CM
    margin, gap, side_w = 5.0, 12.0, 169.0
    side_x = width - margin - side_w
    main_x, main_w = margin, side_x - gap - margin
    c = K.Canvas(width, 600, F.FONT)
    d = Draw(c)
    c.text(main_x, 11, "System architecture", bold=True, size=9)
    c.text(side_x, 11, "Development and evaluation", bold=True, size=9)

    # Roles. Owner capabilities are shown in their dedicated box below.
    role_defs = [
        ("Buyer", ["locks fee; confirms", "opens disputes; cancels"]),
        ("Seller", ["assigns Shipper", "can cancel CREATED", "no payout"]),
        ("Shipper", ["accepts assignment", "marks delivery", "can open disputes", "payout depends on", "settlement outcome"]),
    ]
    role_gap = 5.0
    role_w = (main_w - 2 * role_gap) / 3
    role_h = max(len(d.rows(title, lines, role_w - 2 * PAD)) * LH + 2 * PAD
                 for title, lines in role_defs)
    roles = [d.box(main_x + i * (role_w + role_gap), 20, role_w, title, lines, height=role_h)
             for i, (title, lines) in enumerate(role_defs)]
    bus_y = 20 + role_h + 6
    centers = [b[0] + b[2] / 2 for b in roles]
    for x in centers:
        c.line(x, 20 + role_h, x, bus_y)
    c.line(centers[0], bus_y, centers[-1], bus_y)

    ui_y = bus_y + 9
    ui = d.box(main_x, ui_y, main_w, "Frontend: role-based UI / viem hooks")
    c.poly([(main_x + main_w / 2, bus_y), (main_x + main_w / 2, ui_y)])

    # Three distinct nodes keep the wallet write path explicit.
    flow_y = ui[1] + ui[3] + 10
    public_w, wallet_w = 112.0, 72.0
    meta_w = main_w - public_w - wallet_w - 2 * 13
    public = d.box(main_x, flow_y, public_w, "publicClient",
                   ["HTTP reads + receipt polling"])
    wallet_x = main_x + public_w + 13
    wallet = d.box(wallet_x, flow_y, wallet_w, "walletClient", ["writeContract()"])
    meta_x = wallet_x + wallet_w + 13
    meta = d.box(meta_x, flow_y, meta_w, "MetaMask (EIP-1193)", ["window.ethereum"])
    for b in (public, wallet):
        x = b[0] + b[2] / 2
        c.poly([(x, ui[1] + ui[3]), (x, flow_y)])
    write_y = flow_y + 15
    c.poly([(wallet[0] + wallet[2], write_y), (meta[0], write_y)])

    network_y = max(b[1] + b[3] for b in (public, wallet, meta)) + 20
    network = d.box(main_x, network_y, main_w, "Selected network (HTTP JSON-RPC)",
        ["Hardhat Local (default): chainId 31337 \u00b7 127.0.0.1:8545",
         "Sepolia (optional): chainId 11155111 \u00b7 " + F.short_addr(sp["address"]),
         "Sepolia source verified on Etherscan (saved snapshot)"])
    read_x = public[0] + public[2] / 2
    tx_x = meta[0] + meta[2] / 2
    c.poly([(read_x, public[1] + public[3]), (read_x, network_y)], dash=True)
    c.poly([(tx_x, meta[1] + meta[3]), (tx_x, network_y)])
    c.text(read_x + 5, network_y - 9, "read / receipt", size=8)
    c.text(tx_x - 5, network_y - 9, "signed tx", size=8, anchor="end")

    contract_y = network[1] + network[3] + 12
    contract = d.box(main_x, contract_y, main_w, "DeliveryContract.sol \u00b7 Solidity " + f["hdr"]["pragma"],
        ["Delivery-fee escrow \u00b7 pull-payment withdraw() \u00b7 bond 10% of A",
         "Owner resolution allowed from 24 h after dispute opening through the 72 h deadline",
         "Pause blocks createOrder() and assignShipper() only"])
    c.poly([(main_x + main_w / 2, network[1] + network[3]),
            (main_x + main_w / 2, contract_y)])

    # Inheritance points from the derived contract toward OpenZeppelin bases.
    admin_y = contract[1] + contract[3] + 12
    oz_w = 103.0
    oz = d.box(main_x, admin_y, oz_w, "OpenZeppelin " + f["ver"]["oz"],
                ["Ownable \u00b7 Pausable", "ReentrancyGuard"])
    owner_x = main_x + oz_w + 12
    owner = d.box(owner_x, admin_y, main_w - oz_w - 12, "Owner",
        ["Single EOA in the evaluated deployment",
         "pause(), unpause(), setPlatformFeeRate(),",
         "resolveDispute(), transferOwnership()"])
    c.poly([(main_x + oz_w / 2, contract[1] + contract[3]),
            (main_x + oz_w / 2, admin_y)], head="hollow")
    owner_in = owner[0] + owner[2] / 2
    c.poly([(owner_in, admin_y), (owner_in, contract[1] + contract[3])])

    off_y = max(oz[1] + oz[3], owner[1] + owner[3]) + 8
    off = d.box(main_x, off_y, main_w, "Off-chain evidence (outside prototype scope)",
        ["Only URI/hash strings on-chain; demo uses placeholder ipfs:// references."], dash=True)

    pc = lambda name: f"{cov[name]['covered']}/{cov[name]['total']}"
    side_defs = [
        ("Hardhat", [f"{t['functional'] + t['equivalence']} functional and equivalence tests",
                     f"passed ({t['functional']} + {t['equivalence']})",
                     f"{t['v1_reproduction']} v1 defect-reproduction tests also passed", f"Full suite: {t['total']}/{t['total']} passed"]),
        ("Coverage \u00b7 DeliveryContract", [f"{pc('statements')} statements \u00b7 {pc('lines')} lines",
                     f"{pc('functions')} functions \u00b7 {pc('branches')} branches ({cov['branches']['pct']:.2f}%)"]),
        ("Foundry and mutation", [f"{fz['invariants']} invariants \u00b7 {fz['fuzz']} fuzz tests passed",
                     f"{mu['killed']}/{mu['total']} mutants killed"]),
        ("Slither \u00b7 DeliveryContract", [f"{sl['High']} High \u00b7 {sl['Medium']} Medium \u00b7 {sl['Low']} Low \u00b7 {sl['Informational']} Informational"]),
        ("Sepolia createOrder() latency", ["30/30 successful in one session",
                     "Client start to receipt (one confirmation)",
                     f"Mean {sp['mean']:.2f} s \u00b7 Median {sp['median']:.2f} s"]),
        ("Gas benchmark (local Hardhat)", [f"{functions} functions across {measured_cases} measured cases",
                     "Baseline: DeliveryContractBaseline.sol",
                     "cancelOrder(): separate script;",
                     "CREATED, ASSIGNED, IN_TRANSIT"]),
        ("RQ3 reconstruction", [f"{rq['orders']} scenarios \u00b7 {rq['matrix_rows']} fact rows",
                     "Two reconstruction passes over the same local chain data matched",
                     f"Digest: original {rq['integrity']['originalVsOnChain']}; altered {rq['integrity']['alteredVsOnChain']}"]),
    ]
    y = 20
    for title, lines in side_defs:
        b = d.box(side_x, y, side_w, title, lines)
        y += b[3] + 6
    bottom = max(off[1] + off[3], y - 6)

    # Actual line samples, not colour, distinguish each pathway at print size.
    ly = bottom + 13
    c.poly([(main_x, ly), (main_x + 20, ly)], dash=True)
    c.text(main_x + 25, ly + 2.5, "HTTP reads / receipt polling")
    x = main_x + 155
    c.poly([(x, ly), (x + 20, ly)])
    c.text(x + 25, ly + 2.5, "Calls / write transactions")
    x = main_x + 307
    c.poly([(x, ly), (x + 20, ly)], head="hollow")
    c.text(x + 25, ly + 2.5, "Inheritance (derived to base)")
    c.h = ly + 9
    if c.h >= c.w:
        raise ValueError(f"Figure must remain landscape: {c.w} x {c.h}")
    return c, f


def main():
    checked = verify_reference()
    c, f = build()
    F.OUT_DIR.mkdir(parents=True, exist_ok=True)
    svg = F.OUT_DIR / f"{FIG}.svg"
    c.save(svg)
    size = F.normalize_svg_size(svg, max_width_cm=PRINT_WIDTH_CM)
    # figlib's other figures stay at 16 cm; this figure uses a two-column 17.8 cm export.
    export(svg)
    print(FIG, {k: round(v, 2) for k, v in size.items()},
          {"reference": REFERENCE_SHA, "verified_inputs": checked,
           "min_font_pt": 8, "writes": [FIG + ext for ext in (".svg", ".pdf", ".png")]})


def export(svg):
    """Export just this figure; replace PNG atomically on Windows."""
    F._enable_cairo()
    import cairosvg
    import pypdfium2 as pdfium

    cairosvg.svg2pdf(url=str(svg), write_to=str(svg.with_suffix(".pdf")))
    with pdfium.PdfDocument(str(svg.with_suffix(".pdf"))) as document:
        page = document[0]
        pixels = round(PRINT_WIDTH_CM / 2.54 * 300)
        bitmap = page.render(scale=pixels / page.get_width())
        image = bitmap.to_pil()
        data = BytesIO()
        image.save(data, format="PNG", dpi=(300, 300))
        image.close()
        bitmap.close()
        page.close()
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=svg.parent, prefix=".fig2_architecture-",
                                         suffix=".png", delete=False) as handle:
            temporary = handle.name
            handle.write(data.getvalue())
        os.replace(temporary, svg.with_suffix(".png"))
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)


if __name__ == "__main__":
    main()
