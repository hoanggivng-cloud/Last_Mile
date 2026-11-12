# Aborted attempt of the official Sepolia run (2026-11-11)

**Interrupted run, replaced by a complete run; retained for transparency.**

This was the first attempt at the official 30-sample `createOrder()` latency run. It used the new buyer wallet `0xDC4669EdA620B4D69CDABAAA775d433843A396AA`, the same contract, and the same parameters as the official run.

- Started 2026-11-11T18:10:13Z.
- Stopped after 9 of 30 samples (buyer nonces 0–8, last block 12113651). The measurement process was a child of the operator's tool session and was killed when that session ended. It was not a network or contract failure.
- All 9 samples succeeded. None of them are used in the paper.
- The official run in `results/sepolia-v1.1/` was then started from scratch with the same buyer wallet. Its first transaction uses nonce 9, so its on-chain audit begins after block 12113651 with `DEPLOY_NONCE=8`.

The files were moved here unchanged on 2026-11-12. SHA-256 values at the time of the move:

| File | SHA-256 |
|---|---|
| `sepolia-latency-30.csv` | `8adc53a32685b99268d90995e3052ebfc063b81e29bf8a99dcce58b86e3e5067` |
| `sepolia-latency-30.json` | `e8e1c38562aebda2d58a7d231e20ab5b5d0760ad22cacdbd6839599786d71d45` |
| `run-console.log` | `648cc2aff3afb75e3baa68bcba4ee14328499d41fd7f719e9b9cfaf123fded4d` |
