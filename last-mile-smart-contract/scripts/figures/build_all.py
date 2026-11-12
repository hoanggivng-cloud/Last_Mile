"""Build Figures 1-4 into docs/figures/ and run the no-overlap check.

Usage (from last-mile-smart-contract/):  python scripts/figures/build_all.py
Exit code 1 if any figure fails the check.
"""
from __future__ import annotations

import sys

import figlib as F
import fig1_fsm
import fig2_architecture
import fig3_sequence
import fig4_gas
import check_figures

if __name__ == "__main__":
    F.OUT_DIR.mkdir(parents=True, exist_ok=True)
    (F.OUT_DIR / "provenance.json").unlink(missing_ok=True)
    for mod in (fig1_fsm, fig2_architecture, fig3_sequence, fig4_gas):
        mod.main()
    sys.exit(check_figures.main([]))
