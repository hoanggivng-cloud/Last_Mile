# DeliveryEscrow — FINAL ARTIFACT MANIFEST

Generated: 2026-08-29. Compiled read-only from existing artifacts and terminal re-verification (test count, git state, secret scan). No contract, experiment, or manuscript changes were made while producing this document.

---

## ⚠ CRITICAL — SECRET LEAK FOUND (must be read before anything else below)

`last-mile-smart-contract/.env.example` — **tracked in git**, committed in `01c12885` ("Freeze final DeliveryEscrow protocol", tag `deliveryescrow-final-protocol-v1`) — contains a `SEPOLIA_PRIVATE_KEY=0x...` value that is **not a placeholder**. It is a syntactically valid secp256k1 key, and it was verified **offline, locally** (no network call, key never displayed again after this check) to derive the address `0xd0f8B50505fb22092725a17706cA2B208e0b7F31` — **the real, currently-funded buyer/owner/deployer wallet used for every Sepolia experiment in this project** (final contract owner, held ~0.068 ETH as of the latency run). The same file also has an `ETHERSCAN_API_KEY=` value that is not an obvious placeholder.

This key is compromised the moment it is committed to git, regardless of repository visibility. It has been in history since `01c12885`.

**Recommended immediate action (not performed by me — requires your decision):**
1. Treat this wallet as compromised now. Move any remaining ETH to a new wallet immediately.
2. Generate a new keypair for future Sepolia work; never reuse `0xd0f8B5...`.
3. Replace the real values in `.env.example` with obvious placeholders (e.g. `0xYOUR_PRIVATE_KEY_HERE`).
4. Rotate the Etherscan API key.
5. Because the key is already in git history, editing the file alone does not remove it from history — history rewrite (`git filter-repo`/BFG) or treating the repo as needing a fresh history is a separate decision; I have not touched git history and will not without explicit instruction.

This finding drives the **FAIL** verdict on the secrets-scan checklist item below. Everything else in this manifest is otherwise accurate and independent of this issue.

---

## 1. Contract source & compiler

| | |
|---|---|
| `DeliveryContract.sol` | `contracts/DeliveryContract.sol`, unchanged since git commit `01c128853103a73b88523944a0b357e73e3da0a3` (tag `deliveryescrow-final-protocol-v1`) — `git diff HEAD -- contracts/DeliveryContract.sol` empty, verified this session |
| `DeliveryContractBaseline.sol` | `contracts/DeliveryContractBaseline.sol`, also unchanged since the same commit — `git diff` empty, verified this session |
| Repo root (git toplevel) | `E:/lastmile/Last_Mile` (contract lives under `last-mile-smart-contract/`) |
| Deployed bytecode keccak256 | `0xce9de5a10372263e7e7953293a51f775a30d31abb76709eebf298813df5cfb63` |
| Deployed bytecode size | 12,506 bytes (EIP-170 limit 24,576 — 51%) |
| Solidity version | `0.8.28` |
| Optimizer | `enabled: true, runs: 200` |
| viaIR | `true` |
| evmVersion | `paris` |

**Repository state caveat:** the git history only goes up to the freeze commit. Everything produced by TASK 1–4 and RQ3 (`test/BaselineEquivalence_test.js`, `gas-final.json/csv`, `notebook/latency/sepolia-30-controlled/`, `scripts/rq3-reconstruct.js`, `notebook/rq3/`, plus edits to `scripts/measure-gas.js` and `scripts/measure-sepolia-latency.js`) exists only in the **working tree**, not yet committed. The contract sources themselves are unaffected (confirmed clean diff above), but if a "final artifact-complete" commit/tag is wanted for the paper, that is a separate, not-yet-taken step.

## 2. Toolchain versions

| | |
|---|---|
| Node.js | v24.15.0 |
| npm | 11.12.1 |
| Hardhat | 2.28.6 |
| ethers | 6.16.0 |
| @nomicfoundation/hardhat-toolbox | 5.0.0 |
| @openzeppelin/contracts | 5.6.1 |
| solidity-coverage | 0.8.17 |
| Slither | 0.11.6 |

## 3. Automated tests & coverage

| | |
|---|---|
| Full suite, re-run this session (`npx hardhat test`) | **60 passing**, 0 failing |
| — of which `test/DeliveryContract_test.js` | 50 (per `notebook/FREEZE_SNAPSHOT.md`, the frozen-protocol final contract suite) |
| — of which `test/BaselineEquivalence_test.js` | 10 (EQ01–EQ10, TASK 1 deliverable) |
| Coverage (authoritative, from `FREEZE_SNAPSHOT.md`, produced during the Final Protocol Audit) | Statements 100% · Branches 95.71% · Functions 100% · Lines 100% |

**Known documentation gap (not re-run, per instruction not to re-run experiments):** `notebook/coverage/coverage-results.md` and `notebook/coverage/coverage.json` are stale — they describe an earlier state (47 passing, 92.86% branches, dated 28/08/2026 pre-branch-gap-closing) and were never regenerated after the 3 branch-coverage tests (TC33b/TC38b/TC23b) were added. `FREEZE_SNAPSHOT.md`'s 95.71%/100%/100%/100% figures are the correct, current, authoritative ones (produced by the same audit that froze the protocol); the notebook file should be regenerated via `npm run coverage` before manuscript submission if the exact machine-readable coverage.json is needed, but that is a coverage re-run and is out of scope for this task.

## 4. Static security analysis (Slither)

Source: `notebook/slither/analysis.md`, `slither-main-report.json`, `slither-full-report.json`.

| Severity | Count | Class | Disposition |
|---|---|---|---|
| High | 0 | — | — |
| Medium | 3 | `incorrect-equality` | False positive — enum-based finite state-machine comparisons (`inStatus`, `canClaimTimeout`, `canClaimDisputeTimeout`), not manipulable balance/value comparisons. Accepted, no code change. |
| Low | 8 | `timestamp` | Accepted — dependencies are on 48h/72h windows; miner timestamp manipulation cannot meaningfully shift outcomes at this timescale. |
| Informational | 1 | `low-level-calls` | Accepted — `withdraw()`'s `.call{value:}` follows pull-payment + checks-effects-interactions + `nonReentrant`; appropriate pattern. |

**Result: no HIGH/CRITICAL findings, no code changes required. PASS.**

## 5. Baseline functional equivalence (TASK 1)

- Test file: `test/BaselineEquivalence_test.js`, 10/10 scenarios (EQ01–EQ10) passing, re-confirmed in this session's `npx hardhat test` run (part of the 60 passing).
- Covers: happy path, confirmation timeout, dispute→buyer, dispute→shipper, dispute timeout/SPLIT, bond accounting, platform-fee 0%/1%/5%, double-withdraw rejection, 5-point unauthorized-call rejection, pause/emergency-exit behavior.
- One documented, non-blocking behavioral difference: `raiseDispute` checks caller-role before status (baseline) vs status before caller-role (optimized, via `inStatus` modifier) — proven not to affect any final state or balance in the equivalence suite.
- **Result: PASS.**

## 6. Final controlled gas benchmark (TASK 3)

Raw files: `gas-final.json`, `gas-final.csv` (repo root, both present, schema `function,baselineGas,optimizedGas,difference,changePct`, `changePct = (optimized-baseline)/baseline*100`). Also mirrored in `notebook/gas/gas-report.md`.

| Function | Baseline | Optimized | Change |
|---|---:|---:|---:|
| `createOrder` | 260,765 | 261,605 | +0.32% |
| `assignShipper` | 116,260 | 76,937 | −33.82% |
| `acceptAssignment` | 96,867 | 57,559 | −40.58% |
| `markDelivered` | 140,572 | 105,769 | −24.76% |
| `confirmDelivery` | 99,416 | 62,200 | −37.43% |
| `claimTimeout` | 101,429 | 64,205 | −36.70% |
| `raiseDispute` | 161,019 | 130,559 | −18.92% |
| `submitEvidence` | 96,118 | 54,614 | −43.18% |
| `resolveDispute` | 91,349 | 56,253 | −38.42% |
| `claimDisputeTimeout` | 111,406 | 78,410 | −29.62% |
| `withdraw` | 30,994 | 30,994 | 0% |
| **Deployment** | 6,875,676 | 2,824,141 | — |

Reproduce: `npx hardhat run scripts/measure-gas.js` (local Hardhat network, deterministic single-run measurement per function, no averaging). **Result: PASS.**

## 7. Final Sepolia deployment & latency experiment (TASK 4)

| | |
|---|---|
| Contract address | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` |
| chainId | 11,155,111 (Sepolia) |
| Deployment tx hash | `0xa951d5c2552ed5ddb911f8365c8adc0ec927b0db9e46ad2fc076c8e7cfbc764a` |
| Deployment block | 11,586,277 |
| Deployer/owner | `0xd0f8B50505fb22092725a17706cA2B208e0b7F31` (see the CRITICAL section above — this wallet's key is leaked) |
| Deployment record source | `ignition/deployments/final-sepolia-20260829/{deployed_addresses.json,journal.jsonl}` |
| Source verification (Etherscan) | **Not verified — no verification record found in this repository.** `hardhat.config.js` has an `etherscan.apiKey.sepolia` slot configured but no evidence `npx hardhat verify` was ever run (no output, no notebook note, no screenshot). Open item, not blocking technical freeze, but the manuscript should not claim Etherscan-verified source unless this is done and evidenced. |

**Latency statistics** (n=30, from `notebook/latency/sepolia-30-controlled/sepolia-latency-stats.json`, independently recomputed from raw CSV, `matchesLiveInMemoryComputation: true`):

| Metric | Value |
|---|---|
| n / successful / failed | 30 / 30 / 0 |
| mean / median / SD | 13.696s / 12.139s / 7.149s |
| min / max | 3.636s / 38.152s |
| p25 / p75 / p95 / IQR | 9.253s / 15.543s / 26.31s / 6.29s |
| Consecutive-block tx pairs | 0 / 29 |
| Same-block tx pairs | 0 / 29 |
| Samples within [8s,16s] block-interval band | 63.3% |
| Outliers (\|x−mean\|>3·SD) | 1 (txNumber 5, 38.152s) |
| Experiment span | 9,837.8s (~2.73h), expected midpoint ~9,570s |

Raw files: `notebook/latency/sepolia-30-controlled/sepolia-latency-30.csv`, `sepolia-latency-30.json`, `sepolia-latency-stats.json` (final run); `sepolia-latency-test-2.csv/.json` (2-tx pilot, kept separate, not merged into the 30-run). Integrity re-verified this session prior to this manifest (mtimes consistent with single original write, 0 field-level mismatches CSV vs JSON).

Reproduce (pilot then final — **real Sepolia ETH cost, do not run casually**):
```
NUM_TX=2 MIN_DELAY_SEC=5 MAX_DELAY_SEC=10 npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
NUM_TX=30 MIN_DELAY_SEC=60 MAX_DELAY_SEC=600 npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
```
**Result: PASS.**

## 8. RQ3 — on-chain reconstruction & evidence-integrity experiment

Executed on the Hardhat in-process network (chainId 31337) deploying the identical frozen source/compiler settings, using `evm_increaseTime` to deterministically cross the 48h/72h deadlines — disclosed methodology choice (real-time Sepolia waits were impractical). Reconstruction logic verified deterministic: two independent chain-only reconstruction passes produced byte-identical output (`identicalAcrossRuns: true`).

| Scenario | OrderId | Path |
|---|---|---|
| A — normal completion | 1 | createOrder→...→confirmDelivery→withdraw |
| B — confirmation timeout | 2 | ...→markDelivered→(+49h)→claimTimeout→withdraw |
| C1 — dispute, admin favors initiator | 3 | ...→raiseDispute→submitEvidence(×2, incl. evidence-integrity check)→resolveDispute(true)→withdraw |
| C2 — dispute, admin favors non-initiator | 4 | ...→raiseDispute→submitEvidence→resolveDispute(false)→withdraw |
| D — dispute timeout / SPLIT | 5 | ...→raiseDispute(shipper)→(+73h)→claimDisputeTimeout→withdraw×2 |

Key findings (fact matrix, 96 rows): all identity/lifecycle/settlement/dispute-bond facts are YES-deterministic from events+getters; two structural gaps found and evidenced: `platformFee` is never emitted (storage-getter-only) and `withdraw()` emits no event at all (reconstructed only via calldata-selector scan + pre-call state snapshot). Evidence-integrity check: original file MATCH, 1-field-altered file MISMATCH, against the on-chain keccak256 digest.

Artifacts: `notebook/rq3/rq3-reconstruction.json`, `rq3-reconstruction.csv`, `rq3-evidence-integrity.json`, `evidence-original.json`, `evidence-altered.json`, `scenario-metadata.json`.

Reproduce: `npx hardhat run scripts/rq3-reconstruct.js` (no network flag — local Hardhat network; no secrets referenced). **Result: PASS.**

## 9. Secrets scan of the repository

| Check | Result |
|---|---|
| `.env` tracked in git | Not tracked (`git ls-files` confirms absence) — correct |
| `.gitignore` excludes `.env`, `.env.*`, keeps `.env.example` | Confirmed |
| Mnemonic phrase references in tracked files | None found |
| Hardcoded 64-hex private-key-shaped values in tracked source/docs | **FOUND — see CRITICAL section at top.** `.env.example` contains a real, working private key (verified offline to control the live deployer/buyer wallet) and a non-placeholder-looking Etherscan API key. Committed in `01c12885`. |
| Other 64-hex-char matches (tx hashes in latency CSV/JSON) | Reviewed — these are public Sepolia transaction hashes, not secrets; correctly excluded |

**Result: FAIL**, solely due to the `.env.example` leak above. No other secret material found.

---

## FINAL CHECKLIST

| Gate | Verdict |
|---|---|
| CODE FREEZE | **PASS** — `DeliveryContract.sol`/`DeliveryContractBaseline.sol` unchanged since commit `01c12885` (tag `deliveryescrow-final-protocol-v1`); bytecode fingerprint stable |
| BASELINE FREEZE | **PASS** — 10/10 equivalence scenarios, one documented non-blocking difference |
| TEST/SECURITY FREEZE | **PASS** — 60/60 tests passing (re-confirmed this session), coverage 100/95.71/100/100 (authoritative snapshot), Slither 0 High/Critical |
| GAS FREEZE | **PASS** — controlled, non-averaged, reproducible benchmark, `gas-final.json/csv` present |
| SEPOLIA/LATENCY FREEZE | **PASS** — n=30, 0 failures, 0 consecutive/same-block pairs, raw+stats files verified intact |
| RQ3 FREEZE | **PASS** — deterministic reconstruction (2/2 runs identical), evidence-integrity MATCH/MISMATCH demonstrated, all facts classified |

All six technical gates PASS. However, the repository currently **FAILS** the secrets-scan check due to the leaked private key in `.env.example` (git history, commit `01c12885`). This does not invalidate any of the six technical results above — the experiments themselves are sound — but it is a live security exposure independent of the manuscript question.

# TECHNICAL SYSTEM FINALIZED — SAFE TO UPDATE MANUSCRIPT

(Content-wise. The `.env.example` secret leak above is a separate, urgent operational matter — recommend acting on it regardless of manuscript timing, since it exposes real Sepolia funds and controls the wallet documented as the contract owner throughout this study.)
