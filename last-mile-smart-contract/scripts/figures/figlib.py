"""Shared helpers for the paper figures (Figures 1-4).

Every label or number that appears on a figure is read here from
contracts/DeliveryContract.sol or results/** so that the figures cannot drift
from the code and the evaluation data. Nothing in the figure scripts is typed
by hand except wording.
"""
from __future__ import annotations

import csv
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]          # last-mile-smart-contract/
CONTRACT = ROOT / "contracts" / "DeliveryContract.sol"
RESULTS = ROOT / "results"
OUT_DIR = ROOT / "docs" / "figures"
TOOLS = Path(__file__).resolve().parent / "tools"

# ---------------------------------------------------------------- style -----
FONT = "Times New Roman"          # fallback chain used by matplotlib/PlantUML
FONT_FALLBACK = ["Times New Roman", "Liberation Serif", "Times", "serif"]
PRINT_WIDTH_CM = 16.0
MIN_FONT_PT = 8.0
PT_PER_CM = 72.0 / 2.54


# ---------------------------------------------------------- tool lookup -----
def _first_existing(cands):
    for c in cands:
        if c and Path(c).exists():
            return str(c)
    return None


def dot_exe() -> str:
    exe = _first_existing([os.environ.get("DOT"), shutil.which("dot"),
                           r"C:\msys64\ucrt64\bin\dot.exe", r"C:\Program Files\Graphviz\bin\dot.exe"])
    if not exe:
        raise SystemExit("Graphviz 'dot' not found (set DOT=...)")
    return exe


def java_exe() -> str:
    cands = [os.environ.get("JAVA"), shutil.which("java")]
    for base in (r"C:\Program Files\Eclipse Adoptium", r"C:\Program Files\Java"):
        if Path(base).exists():
            cands += sorted(Path(base).glob("*/bin/java.exe"), reverse=True)
    exe = _first_existing(cands)
    if not exe:
        raise SystemExit("java not found (set JAVA=...)")
    return exe


def plantuml_jar() -> str:
    jar = _first_existing([os.environ.get("PLANTUML_JAR"), TOOLS / "plantuml.jar"])
    if not jar:
        raise SystemExit("plantuml.jar not found (set PLANTUML_JAR=... or put it in scripts/figures/tools/)")
    return jar


def _enable_cairo():
    """cairosvg needs libcairo-2.dll; on Windows it comes from MSYS2 or GTK."""
    for d in (os.environ.get("CAIRO_DLL_DIR"), r"C:\msys64\ucrt64\bin", r"C:\msys64\mingw64\bin"):
        if d and Path(d, "libcairo-2.dll").exists():
            os.environ["PATH"] = os.environ.get("PATH", "") + os.pathsep + d
            if hasattr(os, "add_dll_directory"):
                os.add_dll_directory(d)
            return


# ------------------------------------------------------- contract facts -----
def contract_source() -> str:
    return CONTRACT.read_text(encoding="utf-8")


def _duration(expr: str) -> int:
    m = re.fullmatch(r"\s*([\d_]+)\s*(seconds|minutes|hours|days|weeks)?\s*", expr)
    if not m:
        raise ValueError(f"cannot parse duration {expr!r}")
    n = int(m.group(1).replace("_", ""))
    mult = {None: 1, "seconds": 1, "minutes": 60, "hours": 3600, "days": 86400, "weeks": 604800}[m.group(2)]
    return n * mult


def contract_constants() -> dict:
    src = contract_source()
    out = {}
    for name, expr in re.findall(r"uint256\s+public\s+constant\s+(\w+)\s*=\s*([^;]+);", src):
        out[name] = _duration(expr)
    m = re.search(r"uint256\s+public\s+platformFeeRate\s*=\s*([\d_]+)", src)
    out["platformFeeRate"] = int(m.group(1).replace("_", ""))
    return out


def fmt_duration(seconds: int) -> str:
    if seconds % 86400 == 0 and seconds >= 7 * 86400:
        return f"{seconds // 86400} d"
    if seconds % 3600 == 0:
        return f"{seconds // 3600} h"
    return f"{seconds} s"


def fmt_int(n: int) -> str:
    return f"{n:,}"


def function_body(name: str) -> str:
    """Signature + body of a contract function (brace-matched)."""
    src = contract_source()
    m = re.search(rf"function\s+{name}\s*\(", src)
    if not m:
        raise SystemExit(f"function {name} not found in DeliveryContract.sol")
    i = src.index("{", m.end())
    depth, j = 0, i
    while True:
        if src[j] == "{":
            depth += 1
        elif src[j] == "}":
            depth -= 1
            if depth == 0:
                return src[m.start(): j + 1]
        j += 1


def require_in(fn: str, *patterns: str) -> None:
    """Fail loudly if a guard/action drawn on a figure is not in the code."""
    body = re.sub(r"\s+", " ", function_body(fn))
    for p in patterns:
        if not re.search(p, body):
            raise SystemExit(f"figure/code mismatch: {fn}() does not match /{p}/")


def is_pausable(fn: str) -> bool:
    sig = function_body(fn).split("{", 1)[0]
    return "whenNotPaused" in sig


def order_states() -> list[str]:
    src = contract_source()
    body = re.search(r"enum\s+OrderStatus\s*\{(.*?)\}", src, re.S).group(1)
    names = re.findall(r"^\s*([A-Z_]+)\s*,?", body, re.M)
    return names


def unreachable_states() -> list[str]:
    """States never assigned anywhere in the contract (CONFIRMED)."""
    src = contract_source()
    return [s for s in order_states()
            if not re.search(rf"status\s*=\s*OrderStatus\.{s}\b", src)
            and not re.search(rf"status:\s*OrderStatus\.{s}\b", src)]


def contract_header() -> dict:
    src = contract_source()
    pragma = re.search(r"pragma\s+solidity\s+([^;]+);", src).group(1).strip()
    bases = [b.strip() for b in re.search(r"contract\s+DeliveryContract\s+is\s+([^{]+)\{", src).group(1).split(",")]
    return {"pragma": pragma, "bases": bases}


# ------------------------------------------------------------- results ------
def rel(p) -> str:
    return Path(p).resolve().relative_to(ROOT).as_posix()


def _json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def hardhat_tests() -> dict:
    p = RESULTS / "tests-v1.1" / "hardhat-tests.json"
    j = _json(p)
    by = j["passesByFile"]
    functional = by["test/DeliveryContract_test.js"] + by["test/DeliveryContract_v11_test.js"]
    equivalence = by["test/BaselineEquivalence_test.js"]
    reproduction = by["test/V1Reproduction_test.js"]
    assert j["stats"]["failures"] == 0
    assert functional + equivalence + reproduction == j["stats"]["passes"]
    return {"total": j["stats"]["passes"], "functional": functional, "equivalence": equivalence,
            "v1_reproduction": reproduction, "_src": rel(p)}


def forge_tests() -> dict:
    p = RESULTS / "tests-v1.1" / "forge-tests.json"
    s = _json(p)["summary"]
    assert s["failed"] == 0
    return {"invariants": s["invariantPassed"], "fuzz": s["fuzzPassed"], "_src": rel(p)}


def mutants() -> dict:
    p = RESULTS / "mutants-v1.1" / "summary.csv"
    rows = list(csv.DictReader(p.open(encoding="utf-8")))
    return {"total": len(rows), "killed": sum(r["result"] == "KILLED" for r in rows), "_src": rel(p)}


def coverage() -> dict:
    p = RESULTS / "coverage-v1.1" / "coverage-summary.json"
    j = _json(p)
    return {k: j[k] for k in ("statements", "lines", "functions", "branches")} | {"_src": rel(p)}


def slither() -> dict:
    p = RESULTS / "slither-v1.1" / "slither-main-report.json"
    det = _json(p)["results"]["detectors"]
    touching = [d for d in det if any((e.get("source_mapping") or {}).get("filename_relative", "").replace("\\", "/")
                                      == "contracts/DeliveryContract.sol" for e in d["elements"])]
    counts = {}
    for d in touching:
        counts[d["impact"]] = counts.get(d["impact"], 0) + 1
    return {"total": len(touching), "High": counts.get("High", 0), "Medium": counts.get("Medium", 0),
            "Low": counts.get("Low", 0), "Informational": counts.get("Informational", 0),
            "_src": rel(p)}


LIFECYCLE = ["createOrder", "assignShipper", "acceptAssignment", "markDelivered", "confirmDelivery",
             "claimTimeout", "raiseDispute", "submitEvidence", "resolveDispute", "claimDisputeTimeout",
             "withdraw", "cancelOrder"]


def gas() -> dict:
    p = RESULTS / "gas-v1.1" / "gas-final.json"
    j = _json(p)
    rows = {r["function"]: {"baseline": r["baselineGas"], "optimized": r["optimizedGas"], "pct": r["changePct"]}
            for r in j["rows"]}
    pc = RESULTS / "gas-v1.1" / "cancelOrder-gas.txt"
    cancel = {}
    for line in pc.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(\w+)\s+baseline\s+(\d+)n?\s+optimized\s+(\d+)n?\s+saved%\s+([\d.]+)", line)
        if m:
            b, o = int(m.group(2)), int(m.group(3))
            cancel[m.group(1)] = {"baseline": b, "optimized": o, "pct": round((o - b) / b * 100, 2)}
    rows["cancelOrder"] = cancel["CREATED"]
    missing = [f for f in LIFECYCLE if f not in rows]
    if missing:
        raise SystemExit(f"gas data missing {missing}")
    return {"rows": rows, "cancel_states": cancel, "deployment": j.get("deploymentGas"),
            "solc": j["meta"]["solc"], "optimizer": j["meta"]["optimized"],
            "_src": [rel(p), rel(pc)]}


def rq3() -> dict:
    pj = RESULTS / "rq3-v1.1" / "rq3-reconstruction.json"
    pc = RESULTS / "rq3-v1.1" / "rq3-reconstruction.csv"
    j = _json(pj)
    rows = sum(1 for _ in csv.DictReader(pc.open(encoding="utf-8")))
    identical = j["identicalAcrossRuns"]
    # The script reconstructs twice from the same chain data and compares r1 with r2.
    script = (ROOT / "scripts" / "rq3-reconstruct.js").read_text(encoding="utf-8")
    m = re.search(r"across (\d+) independent runs", script)
    runs = int(m.group(1))
    integ = _json(RESULTS / "rq3-v1.1" / "rq3-evidence-integrity.json")["verification"]
    scen = _json(RESULTS / "rq3-v1.1" / "scenario-metadata.json")["scenarios"]
    return {"matrix_rows": rows, "runs": runs, "identical": bool(identical), "orders": len(scen),
            "integrity": integ, "_src": [rel(pc), rel(pj), "scripts/rq3-reconstruct.js"]}


def _find_key(obj, key):
    if isinstance(obj, dict):
        if key in obj:
            return obj[key]
        for v in obj.values():
            r = _find_key(v, key)
            if r is not None:
                return r
    elif isinstance(obj, list):
        for v in obj:
            r = _find_key(v, key)
            if r is not None:
                return r
    return None


def sepolia() -> dict:
    d = RESULTS / "sepolia-v1.1"
    p = d / "sepolia-latency-stats.json"
    if not p.exists():
        raise SystemExit("results/sepolia-v1.1/sepolia-latency-stats.json missing (run finalize-sepolia-latency-stats.js)")
    j = _json(p)
    # only the official, audited, complete run may appear on a figure (the interrupted pilot is excluded)
    if not str(j.get("status", "")).startswith("OFFICIAL") or not j.get("audit", {}).get("pass"):
        raise SystemExit("sepolia-latency-stats.json is not the official audited file")
    provisional = False
    st = j["latencySecondsStats"]
    assert st["n"] == j["successfulSamples"] == j["parameters"]["requestedSamples"], "incomplete latency run"
    addr = _json(ROOT / "ignition" / "deployments" / "sepolia-v1_1" / "deployed_addresses.json")
    address = next(iter(addr.values()))
    ver = _json(d / "etherscan-verification.json")
    assert ver["address"].lower() == address.lower()
    assert j["contractAddress"].lower() == address.lower()
    requested = j["parameters"]["requestedSamples"]
    return {"address": address, "verified": ver["verified"], "n": st["n"], "requested": requested,
            "mean": st["mean"], "median": st["median"], "sd": st["sd"], "p95": st["p95"],
            "min": st["min"], "max": st["max"], "provisional": provisional,
            "_src": [rel(p), "ignition/deployments/sepolia-v1_1/deployed_addresses.json",
                     "results/sepolia-v1.1/etherscan-verification.json"]}


def short_addr(a: str) -> str:
    return f"{a[:10]}…{a[-4:]}"


# ------------------------------------------------------ output pipeline -----
def normalize_svg_size(svg_path: Path, max_width_cm: float = PRINT_WIDTH_CM) -> dict:
    """Give the SVG an explicit physical size: its natural size, or 16 cm wide if wider.

    The viewBox is kept, so the drawing is scaled uniformly; after this the SVG's
    physical size is the print size and font sizes in the exported PDF are the
    printed point sizes.
    """
    txt = svg_path.read_text(encoding="utf-8")
    m = re.search(r"<svg\b[^>]*>", txt, re.S)
    tag = m.group(0)
    vb = re.search(r'viewBox="([^"]+)"', tag)
    w_attr = re.search(r'\bwidth="([\d.]+)(pt|px|in|cm)?"', tag)
    h_attr = re.search(r'\bheight="([\d.]+)(pt|px|in|cm)?"', tag)
    to_pt = {"pt": 1.0, "px": 0.75, "in": 72.0, "cm": PT_PER_CM, None: 0.75}
    w_pt = float(w_attr.group(1)) * to_pt[w_attr.group(2)]
    h_pt = float(h_attr.group(1)) * to_pt[h_attr.group(2)]
    max_w = max_width_cm * PT_PER_CM
    scale = min(1.0, max_w / w_pt)
    nw, nh = w_pt * scale, h_pt * scale
    # PlantUML also writes the size into style="width:..px;height:..px", which wins over the attributes
    new_tag = re.sub(r'(style="[^"]*?)\bwidth:[^;"]*;?', r"\1", tag, count=1)
    new_tag = re.sub(r'(style="[^"]*?)\bheight:[^;"]*;?', r"\1", new_tag, count=1)
    new_tag = re.sub(r'\bwidth="[^"]+"', f'width="{nw:.2f}pt"', new_tag, count=1)
    new_tag = re.sub(r'\bheight="[^"]+"', f'height="{nh:.2f}pt"', new_tag, count=1)
    if not vb:
        new_tag = new_tag.replace("<svg", f'<svg viewBox="0 0 {w_pt / to_pt[w_attr.group(2)]:.2f} '
                                          f'{h_pt / to_pt[h_attr.group(2)]:.2f}"', 1)
    svg_path.write_text(txt.replace(tag, new_tag, 1), encoding="utf-8")
    return {"natural_width_cm": w_pt / PT_PER_CM, "natural_height_cm": h_pt / PT_PER_CM,
            "print_width_cm": nw / PT_PER_CM, "print_height_cm": nh / PT_PER_CM, "scale": scale}


def export(svg_path: Path, print_width_cm: float = PRINT_WIDTH_CM) -> dict:
    """SVG -> PDF (cairosvg) -> PNG (300 dpi at the requested print width)."""
    _enable_cairo()
    import cairosvg  # noqa: E402
    import pypdfium2 as pdfium  # comes with pdfplumber

    pdf_path = svg_path.with_suffix(".pdf")
    png_path = svg_path.with_suffix(".png")
    cairosvg.svg2pdf(url=str(svg_path), write_to=str(pdf_path))
    doc = pdfium.PdfDocument(str(pdf_path))
    page = doc[0]
    w_pt = page.get_width()
    target_px = round(print_width_cm / 2.54 * 300)
    img = page.render(scale=target_px / w_pt).to_pil()
    img.save(png_path, dpi=(300, 300))
    doc.close()
    return {"pdf": pdf_path, "png": png_path}


def write_provenance(fig: str, items: list[dict]) -> None:
    p = OUT_DIR / "provenance.json"
    data = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    data[fig] = items
    p.write_text(json.dumps(dict(sorted(data.items())), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def run(cmd: list[str], **kw) -> None:
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        raise SystemExit(f"command failed: {' '.join(cmd)}\n{r.stdout}\n{r.stderr}")
