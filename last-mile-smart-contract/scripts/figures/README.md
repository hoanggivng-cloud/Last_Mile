# Paper figures (v1.1)

Figure 1 now keeps its original landscape layout at a native print size of
22.0 x 14.11 cm, with all text at 11 pt. Its generator scales the complete
layout uniformly and exports SVG/PDF plus a 300 dpi PNG. Reducing its width
back to 16 cm also reduces the type back to 8 pt. Figure 1's width check uses
22 cm; the shared 8 pt drawing defaults for the other generators are unchanged.
The figure-specific verification is saved in
`docs/figures/fig1_fsm-validation.json`.

Generators for Figures 1–4. Every label and number is read from `contracts/DeliveryContract.sol` or `results/**`; each guard drawn in Figures 1 and 3 is asserted against the function body, so a script fails if the code changes.

| Figure | Script | Engine | Output (`docs/figures/`) |
|---|---|---|---|
| 1. Order-lifecycle FSM (landscape, orthogonal edges) | `fig1_fsm.py` | hand-placed SVG (`svgkit.py`) | `fig1_fsm.{svg,pdf,png}` |
| 2. System architecture (horizontal layer bands) | `fig2_architecture.py` | hand-placed SVG (`svgkit.py`) | `fig2_architecture.{svg,pdf,png}` |
| 3. Interaction sequence | `fig3_sequence.py` | PlantUML (teoz) | `fig3_sequence.{svg,pdf,png}` |
| 4. Per-function gas | `fig4_gas.py` | matplotlib | `fig4_gas.{svg,pdf,png}` |

`check_figures.py` converts nothing itself; it reads each PDF (exported from the SVG by cairosvg) with pdfplumber and checks: no overlapping word boxes, no word crossed by a stroked line/curve, all text inside the page, every glyph ≥ 8 pt at print size, width ≤ 16 cm, height ≤ 23 cm (Figure 3: ≤ 25.7 cm, one A4 text block). Results: `docs/figures/no-overlap-report.txt`. Sources of every label: `docs/figures/provenance.json`.

## Run

From `last-mile-smart-contract/`:

```sh
python scripts/figures/build_all.py
```

Requirements: Python 3 with `matplotlib`, `cairosvg`, `pdfplumber`, `Pillow` (text widths for `svgkit.py`, measured with the Times New Roman TTF files); Java 11+ and `plantuml.jar` (1.2026.9 used) in `scripts/figures/tools/` (not committed) or set `PLANTUML_JAR`. On Windows, cairosvg needs `libcairo-2.dll`; the scripts look in `C:\msys64\ucrt64\bin` (MSYS2 `mingw-w64-ucrt-x86_64-graphviz` installs both `dot` and cairo). Override paths with `DOT`, `JAVA`, `CAIRO_DLL_DIR`.

Data produced for these figures (re-run to refresh): `results/tests-v1.1/hardhat-tests.json` (`npx hardhat test`, mocha JSON reporter), `results/tests-v1.1/forge-tests.json` (`forge test --json`), `results/coverage-v1.1/coverage-summary.json` (`npx hardhat coverage`), `results/sepolia-v1.1/etherscan-verification.json` (Etherscan `getsourcecode`). Figures 1 and 2 are placed by hand in print points (16 cm wide); each script refuses to build if a label overflows its box or two labels overlap. Figure 2 uses `results/sepolia-v1.1/sepolia-latency-stats.json` when it exists and otherwise the provisional 25-sample file, labelled "provisional" on the figure.

Figure 3 note: PlantUML draws dashed lifelines straight through labels; `fig3_sequence.py` interrupts each lifeline where it passes behind a text box (computed from the SVG text boxes).
