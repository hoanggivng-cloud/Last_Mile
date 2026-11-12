"""Figure 2 - system architecture, horizontal layer bands with orthogonal arrows.

Hand-placed SVG (svgkit), modelled on the earlier architecture sketch:
participants -> client layer -> wallet layer -> blockchain networks ->
on-chain contract -> off-chain evidence (outside prototype scope), with a
"development and evaluation" column on the right. Every number is read from
contracts/, frontend/, node_modules/ or results/**; nothing is typed by hand
except wording.
"""
from __future__ import annotations

import json
import re

import figlib as F
import svgkit as K

FIG = "fig2_architecture"
PAD = 5.0          # inner padding of a box
TITLE_H = 12.0     # height of a band title row
GAP = 12.0         # vertical gap between bands
MISFIT: list[str] = []


def _ver(path) -> str:
    return json.loads(path.read_text(encoding="utf-8"))["version"]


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
        "react": _ver(fe_dir / "node_modules" / "react" / "package.json").split(".")[0],
        "vite": _ver(fe_dir / "node_modules" / "vite" / "package.json").split(".")[0],
        "viem": _ver(fe_dir / "node_modules" / "viem" / "package.json").split(".")[0],
        "hardhat": _ver(R / "node_modules" / "hardhat" / "package.json"),
        "ethers": _ver(R / "node_modules" / "ethers" / "package.json"),
        "oz": _ver(R / "node_modules" / "@openzeppelin" / "contracts" / "package.json"),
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
    def __init__(self, c: K.Canvas):
        self.c = c

    @staticmethod
    def h(rows) -> float:
        return len(rows) * K.LH + 2 * PAD - 2

    def box(self, x, y, w, rows, dash=False, center=False):
        """rows[0] is bold (title) unless it is a tuple. Returns (x, y, w, h)."""
        rows = [(r, i == 0) if isinstance(r, str) else r for i, r in enumerate(rows)]
        for s, b in rows:
            tw = K.width(s, bold=b)
            if tw > w - 2 * PAD + 0.01:
                MISFIT.append(f"({tw:.1f} > {w - 2 * PAD:.1f}): {s!r}")
        hh = self.h(rows)
        self.c.rect(x, y, w, hh, dash=dash)
        if center:
            self.c.lines(x + w / 2, y + PAD - 1, rows, anchor="middle")
        else:
            self.c.lines(x + PAD, y + PAD - 1, rows)
        return x, y, w, hh

    def band(self, x, y, w, h, title, dash=False):
        self.c.rect(x, y, w, h, dash=dash, sw=0.8)
        self.c.text(x + PAD, y + 9, title, bold=True)


def build():
    f = facts()
    k, hdr, ver, t, cov, fz, mu, sl, rq, sp = (f["k"], f["hdr"], f["ver"], f["t"], f["cov"], f["fz"], f["mu"],
                                              f["sl"], f["rq"], f["sp"])
    H = F.fmt_duration
    pc = lambda d: f"{d['covered']}/{d['total']}"

    W = F.PRINT_WIDTH_CM * F.PT_PER_CM
    M = 4.0
    SW = 128.0                         # side column width
    XS = W - M - SW                    # side column x
    XM0, XM1 = M, XS - 12              # main column x-range
    WM = XM1 - XM0
    IN = 6.0                           # inset of boxes inside a band

    c = K.Canvas(W, 1000, F.FONT)      # height fixed at the end
    d = Draw(c)

    # ------------------------------------------------------------ participants
    parts = [["Buyer", ("pays, confirms,", False), ("disputes, cancels", False)],
             ["Seller", ("assigns Shipper,", False), ("no payout", False)],
             ["Shipper", ("delivers, disputes,", False), ("receives A", False)],
             ["Platform Admin", ("owner(): fee rate,", False), ("pause, rulings", False)]]
    pw = (WM - 3 * 6) / 4
    y = M
    pboxes = [d.box(XM0 + i * (pw + 6), y, pw, rows, center=True) for i, rows in enumerate(parts)]
    y_part_bot = y + pboxes[0][3]

    # ------------------------------------------------------------ client layer
    y_cl = y_part_bot + GAP + 4
    wv = 152.0
    viem_rows = ["viem client layer", ("hooks: useDeliveryContract, useRole", False),
                 ("publicClient (reads)", False), ("walletClient (writes)", False),
                 ("VITE_NETWORK: local (default)", False), ("or sepolia", False)]
    scr_rows = ["Role-based UI screens", ("Connect, Buyer, Seller, Shipper,", False),
                ("Admin; role read on-chain:", False), ("owner(), order buyer / seller /", False),
                ("shipper", False)]
    bh = max(d.h(viem_rows), d.h(scr_rows))
    band_cl_h = TITLE_H + bh + IN
    d.band(XM0, y_cl, WM, band_cl_h,
           f"Client layer: frontend/ (React {ver['react']}, Vite {ver['vite']}, TypeScript, viem {ver['viem']})")
    viem = d.box(XM0 + IN, y_cl + TITLE_H, wv, viem_rows)
    scr_x = XM0 + IN + wv + 22
    scr = d.box(scr_x, y_cl + TITLE_H, XM1 - IN - scr_x, scr_rows)
    # participants -> screens (bus)
    bus_y = y_part_bot + 7
    for b in pboxes:
        c.line(b[0] + b[2] / 2, y_part_bot, b[0] + b[2] / 2, bus_y)
    c.line(pboxes[0][0] + pw / 2, bus_y, pboxes[-1][0] + pw / 2, bus_y)
    scr_in = scr[0] + scr[2] / 2
    c.poly([(scr_in, bus_y), (scr_in, scr[1])])
    # screens -> viem
    ymid = viem[1] + 14
    c.poly([(scr[0], ymid), (viem[0] + viem[2], ymid)])
    c.text((scr[0] + viem[0] + viem[2]) / 2, ymid - 2.5, "calls", anchor="middle")
    y_cl_bot = y_cl + band_cl_h

    # ------------------------------------------------------------ wallet layer
    y_w = y_cl_bot + GAP
    mm_rows = ["Browser wallet: MetaMask", ("EIP-1193 provider (window.ethereum)", False)]
    band_w_h = TITLE_H + d.h(mm_rows) + IN
    d.band(XM0, y_w, WM, band_w_h, "Wallet layer")
    mm_x = XM0 + 120
    mm = d.box(mm_x, y_w + TITLE_H, XM1 - IN - mm_x, mm_rows)
    sign_x = viem[0] + viem[2] - 14
    c.poly([(sign_x, viem[1] + viem[3]), (sign_x, mm[1])])
    c.text(sign_x + 4, y_w + 9, "eth_requestAccounts; sign tx", anchor="start")
    y_w_bot = y_w + band_w_h

    # ------------------------------------------------------------ networks
    y_n = y_w_bot + GAP
    hh_rows = ["Hardhat Network (local)", ("chainId 31337, 127.0.0.1:8545", False),
               ("tests, coverage, gas, RQ3,", False), ("frontend demo (default)", False)]
    sp_rows = [f"Ethereum Sepolia, chainId 11155111", ("DeliveryContract at", False),
               (sp["address"], False) if K.width(sp["address"]) < 150 else (F.short_addr(sp["address"]), False),
               ("source verified on Etherscan" if sp["verified"] else "source NOT verified", False)]
    nb_h = max(d.h(hh_rows), d.h(sp_rows))
    band_n_h = TITLE_H + nb_h + IN
    d.band(XM0, y_n, WM, band_n_h, "Networks (JSON-RPC)")
    hh_w = 130.0
    hh = d.box(XM0 + IN, y_n + TITLE_H, hh_w, hh_rows)
    sp_x = hh[0] + hh_w + 12
    spb = d.box(sp_x, y_n + TITLE_H, XM1 - IN - sp_x, sp_rows)
    # reads: viem -> networks (left line), signed tx: wallet -> both networks
    read_x = XM0 + 100
    c.poly([(read_x, viem[1] + viem[3]), (read_x, hh[1])])
    c.lines(read_x - 4, y_w + TITLE_H + 1, [("JSON-RPC reads", False), ("(publicClient)", False)], anchor="end")
    tx_y = mm[1] + mm[3]
    fork_y = y_w_bot + GAP / 2
    hh_in, sp_in = hh[0] + hh_w - 8, spb[0] + spb[2] / 2
    c.line(mm[0] + mm[2] / 2, tx_y, mm[0] + mm[2] / 2, fork_y)
    c.line(hh_in, fork_y, sp_in, fork_y)
    c.dot(mm[0] + mm[2] / 2, fork_y, 1.4)
    c.poly([(hh_in, fork_y), (hh_in, hh[1])])
    c.poly([(sp_in, fork_y), (sp_in, spb[1])])
    c.text(sp_in + 4, y_n + 9, "signed tx", anchor="start")
    y_n_bot = y_n + band_n_h

    # ------------------------------------------------------------ on-chain
    y_o = y_n_bot + GAP
    pfee = f["k"]["platformFeeRate"]
    dc_rows = ["DeliveryContract.sol", (f"Solidity {hdr['pragma']}", False),
               ("order FSM; delivery-fee escrow", False),
               (f"platform fee fixed per order at createOrder", False),
               (f"dispute bond D = {k['DISPUTE_BOND_BPS'] // 100}% of A", False),
               (f"timeouts {H(k['CONFIRMATION_TIMEOUT'])} / {H(k['DISPUTE_TIMEOUT'])}; "
                f"evidence window {H(k['EVIDENCE_WINDOW'])}", False),
               (f"cancel after {H(k['ACCEPT_TIMEOUT'])} (not accepted) /", False),
               (f"{H(k['DELIVERY_TIMEOUT'])} (not delivered)", False),
               ("pull-payment withdraw()", False),
               ("evidence references stored as strings", False)]
    oz_rows = [f"OpenZeppelin {ver['oz']}"] + [(b, False) for b in hdr["bases"]]
    ad_rows = ["Admin access: owner()", ("single EOA;", False), ("no Timelock / Multisig", False),
               ("onlyOwner: " + ", ".join(x for x in f["only_owner"] if x in ("pause", "unpause")) + ",", False),
               ("setPlatformFeeRate,", False), ("resolveDispute", False)]
    dc_w = 168.0
    right_x = XM0 + IN + dc_w + 18
    right_w = XM1 - IN - right_x
    col_h = d.h(oz_rows) + 8 + d.h(ad_rows)
    band_o_h = TITLE_H + max(d.h(dc_rows), col_h) + IN
    d.band(XM0, y_o, WM, band_o_h, "On-chain smart contract")
    dc = d.box(XM0 + IN, y_o + TITLE_H, dc_w, dc_rows)
    oz = d.box(right_x, y_o + TITLE_H, right_w, oz_rows)
    ad = d.box(right_x, oz[1] + oz[3] + 8, right_w, ad_rows)
    # networks -> contract
    c.poly([(XM0 + 120, hh[1] + hh[3]), (XM0 + 120, dc[1])])
    c.poly([(spb[0] + 10, spb[1] + spb[3]), (spb[0] + 10, dc[1])])
    assert spb[0] + 10 < dc[0] + dc[2] - 4
    # inheritance (hollow) and owner calls
    yi = oz[1] + oz[3] / 2
    c.poly([(dc[0] + dc[2], yi), (oz[0], yi)], head="hollow")
    ya = ad[1] + ad[3] / 2
    c.poly([(ad[0], ya), (dc[0] + dc[2], ya)])
    y_o_bot = y_o + band_o_h

    # ------------------------------------------------------------ off-chain (outside scope)
    y_x = y_o_bot + GAP + 6
    off_rows = ["Off-chain evidence files: no storage service implemented",
                ("on-chain: metadataURI, proofHash, evidence-hash strings only;", False),
                ("frontend demo passes placeholder ipfs:// strings;", False),
                ("RQ3 compares keccak256(local evidence JSON) with the on-chain string", False)]
    band_x_h = TITLE_H + d.h(off_rows) + IN
    d.band(XM0, y_x, WM, band_x_h, "Off-chain (outside scope)", dash=True)
    off = d.box(XM0 + IN, y_x + TITLE_H, WM - 2 * IN, off_rows, dash=True)
    ref_x = dc[0] + 135
    c.poly([(ref_x, dc[1] + dc[3]), (ref_x, off[1])], dash=True)
    c.text(ref_x + 4, y_x - 3, "reference strings only", anchor="start")
    y_bottom = y_x + band_x_h

    # ------------------------------------------------------------ side column
    side = [
        # legacy-defect reproduction tests are deliberately not shown (paper figure scope)
        [f"Hardhat {ver['hardhat']} + ethers {ver['ethers']}",
         (f"{t['functional'] + t['equivalence']} tests ({t['functional']} functional", False),
         (f"+ {t['equivalence']} equivalence), all passing", False)],
        ["solidity-coverage", (f"statements {pc(cov['statements'])}", False), (f"lines {pc(cov['lines'])}", False),
         (f"functions {pc(cov['functions'])}", False),
         (f"branches {pc(cov['branches'])} ({cov['branches']['pct']:.2f}%)", False)],
        [f"Foundry and mutation", (f"{fz['invariants']} invariants, {fz['fuzz']} fuzz tests", False),
         (f"mutants killed: {mu['killed']}/{mu['total']}", False)],
        [f"Slither {ver['slither']}", (f"{sl['total']} findings: {sl['High']} High,", False),
         (f"{sl['Medium']} Medium, {sl['Low']} Low, {sl['Informational']} Info.", False)],
        ["Sepolia latency", ("measure-sepolia-latency.js", False), ("createOrder(), 1 confirmation", False),
         (f"n = {sp['n']} (complete, uninterrupted)", False),
         (f"mean {sp['mean']:.2f} s, median {sp['median']:.2f} s", False),
         (f"SD {sp['sd']:.2f} s, P95 {sp['p95']:.2f} s", False),
         (f"delay U({f['sep_delay'][0]}, {f['sep_delay'][1]}) min between tx", False)],
        ["Gas benchmark (Hardhat)", ("measure-gas.js, " + f"{len(F.LIFECYCLE)} functions", False),
         ("vs DeliveryContractBaseline.sol", False)],
        ["RQ3 reconstruction", ("rq3-reconstruct.js on local", False), ("Hardhat (evm_increaseTime)", False),
         (f"{rq['orders']} orders, {rq['matrix_rows']}-row matrix", False),
         (f"{rq['runs']} runs {'identical' if rq['identical'] else 'DIFFERENT'}", False),
         (f"evidence: original {rq['integrity']['originalVsOnChain']},", False),
         (f"altered {rq['integrity']['alteredVsOnChain']}", False)],
    ]
    legend_rows = ["Legend", ("solid arrow: call / data flow", False), ("hollow head: inheritance", False),
                   ("dashed: outside prototype scope", False)]
    inner = SW - 2 * IN
    heights = [d.h(r) for r in side]
    lg_h = d.h(legend_rows)
    side_bot = y_bottom - lg_h - 8                       # side band ends above the legend
    gap = (side_bot - M - TITLE_H - IN - sum(heights)) / (len(side) - 1)
    if gap < 5:
        side_bot += (5 - gap) * (len(side) - 1)
        gap = 5.0
    d.band(XS, M, SW, side_bot - M, "Development and evaluation")
    yy = M + TITLE_H
    sideb = []
    for r, hh_ in zip(side, heights):
        sideb.append(d.box(XS + IN, yy, inner, r))
        yy += hh_ + gap
    # Sepolia latency box -> Sepolia network box
    sb = sideb[4]
    y_lo, y_hi = max(sb[1], spb[1]) + 4, min(sb[1] + sb[3], spb[1] + spb[3]) - 4
    if y_lo < y_hi:
        ya2 = (y_lo + y_hi) / 2
        c.poly([(sb[0], ya2), (spb[0] + spb[2], ya2)])
    else:
        ys, yn = sb[1] + 10, spb[1] + spb[3] / 2
        c.poly([(sb[0], ys), (XM1 + 6, ys), (XM1 + 6, yn), (spb[0] + spb[2], yn)])
    lg = d.box(XS, side_bot + 8, SW, legend_rows)
    # legend samples drawn inside the legend box would clutter it; wording only
    Ht = max(y_bottom, lg[1] + lg[3]) + M
    c.h = Ht
    return c, f


def main():
    F.OUT_DIR.mkdir(parents=True, exist_ok=True)
    c, f = build()
    if MISFIT:
        raise SystemExit("text does not fit:\n  " + "\n  ".join(MISFIT))
    svg = F.OUT_DIR / f"{FIG}.svg"
    c.save(svg)
    size = F.normalize_svg_size(svg)
    F.export(svg)
    t, cov, sp = f["t"], f["cov"], f["sp"]
    F.write_provenance(FIG, [
        {"label": f"Hardhat {t['functional'] + t['equivalence']} = {t['functional']} functional + "
                  f"{t['equivalence']} equivalence (all passing; the {t['v1_reproduction']} legacy-defect "
                  f"reproduction tests of the {t['total']}-test run are not shown)",
         "source": t["_src"], "field": "passesByFile, stats.failures"},
        {"label": "coverage", "source": cov["_src"], "field": "statements/lines/functions/branches"},
        {"label": "Foundry", "source": f["fz"]["_src"], "field": "summary"},
        {"label": "mutants", "source": f["mu"]["_src"], "field": "result"},
        {"label": "Slither counts", "source": f["sl"]["_src"], "field": "results.detectors[].impact"},
        {"label": "Slither version", "source": "notebook/slither/analysis.md", "field": "tool line"},
        {"label": "gas benchmark", "source": f["gas"]["_src"], "field": "rows, meta.baseline"},
        {"label": "RQ3", "source": f["rq"]["_src"], "field": "scenarios, csv rows, identicalAcrossRuns, verification"},
        {"label": f"Sepolia n={sp['n']}/{sp['requested']} provisional={sp['provisional']}",
         "source": sp["_src"][0], "field": "latencySecondsStats"},
        {"label": "Sepolia delay, confirmations", "source": "results/sepolia-v1.1/sepolia-latency-30.json",
         "field": "meta.minDelaySec, maxDelaySec, confirmationsRequested"},
        {"label": "address, verification", "source": ", ".join(sp["_src"][1:]), "field": "deployed_addresses / getsourcecode"},
        {"label": "Solidity, bases, timeouts, bond, onlyOwner set, string evidence fields",
         "source": "contracts/DeliveryContract.sol", "field": "pragma, contract ... is, constants, modifiers, struct Order"},
        {"label": "React / Vite / viem / Hardhat / ethers / OpenZeppelin versions",
         "source": "frontend/node_modules/*/package.json, node_modules/*/package.json", "field": "version"},
        {"label": "hooks, screens, VITE_NETWORK, MetaMask, eth_requestAccounts, role derivation",
         "source": "frontend/src/hooks/*.ts, frontend/src/screens/, frontend/src/App.tsx", "field": "source text"},
    ])
    print(FIG, {k: round(v, 2) for k, v in size.items()})


if __name__ == "__main__":
    main()
