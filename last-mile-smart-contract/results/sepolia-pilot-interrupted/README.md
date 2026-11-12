# Sepolia pilot run (interrupted)

**Interrupted run, replaced by a complete run; retained for transparency.**

The three data files in this folder are byte-for-byte the files previously at `results/sepolia-v1.1/`. They were moved here unchanged on 2026-11-12. SHA-256 values at the time of the move:

| File | SHA-256 |
|---|---|
| `sepolia-latency-30.csv` | `bc143685ba321ac72904b849022920771f59bdc03f37cbb8b184e362e08f2f6c` |
| `sepolia-latency-30.json` | `7c3aed7960b43f5802c66fed23428866937eef2d567ea23e228b7c57d6848e42` |
| `sepolia-latency-stats-provisional-25.json` | `93a4d7867283f6da8dbef4b194b887d6592f1c18295cbf72b20f768a5c54f647` |

- Contract: `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7` (Sepolia, chainId 11155111).
- Buyer wallet: `0xd0f8B50505fb22092725a17706cA2B208e0b7F31`. Its private key had been committed to this repository's history, so the wallet is treated as compromised and is not used for any further measurement.
- Run started 2026-11-03T08:18:26Z. It stopped after 25 of 30 planned samples. There was also a gap of about 7.8 h between tx 10 and tx 11: the planned delay was 408.5 s and the actual gap was 28,189.7 s.
- None of these samples are used in the paper. The official measurement is the complete, uninterrupted 30-sample run in `results/sepolia-v1.1/`.
