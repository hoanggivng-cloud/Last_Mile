# DeliveryEscrow — FINAL ARTIFACT MANIFEST

Generated: 2026-08-29. Compiled read-only from existing artifacts and terminal re-verification (test count, git state, secret scan). No contract, experiment, or manuscript changes were made while producing this document.

> **Scope (added 06/11/2026): this manifest covers v1 only** — tag `deliveryescrow-final-evaluation-v1` (`c2a54101`), Sepolia `0x81578Eb0…A638`. It is not the latest version. The `v1.1` branch changes `DeliveryContract.sol` (adds `cancelOrder`, evidence window, `MIN_ORDER_AMOUNT`, fixed pragma) and is evaluated in `results/`. Side-by-side numbers: [`COMPARISON_v1_v1.1.md`](COMPARISON_v1_v1.1.md). Statements below such as "unchanged since `01c12885`" and "`git diff HEAD` empty" were true for the v1 tag at the time of writing, not for the current `v1.1` branch.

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

**Remediation status (updated 29/09/2026):**

| Step | Status |
|---|---|
| 1. Move remaining ETH | **Done.** Pending fees withdrawn from the final contract (tx `0x52e2e68d…d82690f`, block 11,808,409) and from the old contract `0xf200…` (tx `0x7a44d911…3b0e00942`, block 11,808,410); 0.048133 ETH swept to the new wallet (tx `0xf7aa249e…45a712b0`, block 11,808,414). Old wallet left with ~0.000065 ETH dust. |
| 2. New keypair | **Done.** New wallet `0x4a9487f6391A15fF884CC84d67D603B3b1a97f72`, generated locally, key stored only in the gitignored `.env`. `owner()` of the final contract transferred to it (tx `0x1f32ca96941ca17eacc829f1c470110c5ca2da7dd3715ba0848ec4225af5aaed`, block 11,808,412; verified on-chain). |
| 3. Placeholders in `.env.example` | **Done** — working copy matches the committed placeholder version. |
| 4. Rotate Etherscan API key | **Done (new key)** — new key stored only in `.env`; `.env` no longer contains the leaked key. The leaked key must also be **deleted in the Etherscan dashboard** for it to be revoked. |
| 5. Git history | **Open** — the old private key and old Etherscan key remain in history from `01c12885`. The old wallet is emptied and no longer owns the contract; once the old Etherscan key is deleted, a history rewrite is optional hygiene rather than a security requirement. |

This finding drove the **FAIL** verdict on the secrets-scan checklist item below; with steps 1–4 done the residual risk is limited to the (now worthless) old credentials remaining in git history. Everything else in this manifest is otherwise accurate and independent of this issue.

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

**Update, 17/09/2026 (still uncommitted, per explicit instruction this session not to touch git):** `git status` now additionally shows modified `README.md`, `scripts/measure-sepolia-latency.js`, and all 5 files under `notebook/latency/sepolia-30-controlled/` (the latter is the dataset-changed-after-freeze issue in §7), plus untracked `docs/architecture-diagram.drawio` and 3 new `*.png` files in a legacy images folder (since removed). This session also regenerated (in place, uncommitted) `notebook/coverage/coverage.json`, `notebook/slither/slither-main-report.json` / `slither-full-report.json`, and re-executed `Last_Mile_Project_Report.ipynb`, plus edited `.env.example` to remove the plaintext secret from the working copy (see §9). None of this was committed.

**Update, 06/11/2026:** the caveats above are historical. The evaluation artifacts were committed and tagged as `deliveryescrow-final-evaluation-v1` (`c2a54101`); a later commit on `main` (`fe42dacb`) added the 05/10/2026 Slither re-run (`slither/rerun-20261005/`), Foundry tests and figures, without touching the contract sources. The v1 contract source is identical in tags `deliveryescrow-final-protocol-v1` and `deliveryescrow-final-evaluation-v1`, and is mirrored (renamed to `DeliveryContractV1`) in `contracts/legacy/DeliveryContract_v1.sol`.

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

**Documentation gap — RESOLVED 17/09/2026:** `notebook/coverage/coverage-results.md` and `notebook/coverage/coverage.json` were regenerated this session via `npm run coverage` on the frozen-final contract (60 passing) and now read 100% statements / 95.71% branches (134/140) / 100% functions / 100% lines — matching `FREEZE_SNAPSHOT.md` exactly. `notebook/tests/test-results.md`, `notebook/gas/gas-report.md`, `notebook/slither/analysis.md` and `notebook/README.md` were also regenerated/updated this session (local test/coverage/gas/Slither re-runs only — no Sepolia transactions were sent). `Last_Mile_Project_Report.ipynb` was re-executed (`Run All`) this session so its computed cells reflect current data; its hand-written markdown summary tables were manually updated to match.

## 4. Static security analysis (Slither)

Source: `notebook/slither/analysis.md`, `slither-main-report.json`, `slither-full-report.json`. Re-run this session (`slither 0.11.6`, `--compile-force-framework hardhat`) — the previous JSON reports (14/08/2026) predated the dispute-bond/Pausable/MAX_PLATFORM_FEE patch and were missing the `raiseDispute` bond-check finding; now current.

| Severity | Count | Class | Disposition |
|---|---|---|---|
| High | 0 | — | — |
| Medium | 4 | `incorrect-equality` | False positive — 3 enum-based finite state-machine comparisons (`inStatus`, `canClaimTimeout`, `canClaimDisputeTimeout`) plus 1 exact-bond-amount check (`msg.value == requiredBond` in `raiseDispute`, deterministic from `amount` computed in the same call, not an externally-driftable balance). Accepted, no code change. |
| Low | 8 | `timestamp` | Accepted — dependencies are on 48h/72h windows; miner timestamp manipulation cannot meaningfully shift outcomes at this timescale. |
| Informational | 1 | `low-level-calls` | Accepted — `withdraw()`'s `.call{value:}` follows pull-payment + checks-effects-interactions + `nonReentrant`; appropriate pattern. |

**Result: no HIGH/CRITICAL findings, no code changes required. PASS.**

**Count note (06/11/2026):** the table above is the main report (13). The full report has one more finding touching `DeliveryContract.sol` — Informational `solc-version` (pragma `^0.8.19`), excluded from the main report because it also references `DeliveryContractBaseline.sol`. The total for the main contract is therefore **14 (4 Medium, 8 Low, 2 Informational)**, as stated in `slither/rerun-20261005/TRIAGE.md`. Cite 14 for the main contract and 13 only when referring to the main-report file.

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
| Deployer | `0xd0f8B50505fb22092725a17706cA2B208e0b7F31` (owner during all experiments; key leaked — see CRITICAL section) |
| Current owner | `0x4a9487f6391A15fF884CC84d67D603B3b1a97f72` since 29/09/2026 (`transferOwnership`, block 11,808,412) |
| Deployment record source | `ignition/deployments/final-sepolia-20260829/{deployed_addresses.json,journal.jsonl}` |
| Source verification (Etherscan) | **Not verified — no verification record found in this repository.** `hardhat.config.js` has an `etherscan.apiKey.sepolia` slot configured but no evidence `npx hardhat verify` was ever run (no output, no notebook note, no screenshot). Open item, not blocking technical freeze, but the manuscript should not claim Etherscan-verified source unless this is done and evidenced. |

**Data provenance (resolved 29/09/2026):** on 2026-09-16 a second 30-tx run overwrote `sepolia-30-controlled/`. That re-run was sent to the **old contract** `0xf20030705792600068ecc46F6f951c37FEDc030d` (11,074-byte bytecode, a pre-freeze version — not the final 12,506-byte contract), so it does not measure the published protocol. It has been moved to `notebook/latency/sepolia-30-old-contract-0xf200-20260916/` (archived, not cited). The authoritative dataset — the original run on the final contract `0x81578Eb0…A638`, 28/08/2026 19:00–21:45 UTC, blocks 11,586,740–11,587,540 — was restored into `sepolia-30-controlled/` from commit `c2a54101`. All 30 rows target the final contract; statistics were independently recomputed from the restored CSV and match `sepolia-latency-stats.json` exactly; tx #1 was spot-checked on-chain (receipt `to` = final contract, block 11,586,740, gasUsed 271,939).

**Latency statistics** (n=30, final contract, from `notebook/latency/sepolia-30-controlled/sepolia-latency-stats.json`, independently recomputed from raw CSV, `matchesLiveInMemoryComputation: true`):

| Metric | Value |
|---|---|
| n / successful / failed | 30 / 30 / 0 |
| mean / median / SD | 13.696s / 12.139s / 7.149s (population SD; sample SD = 7.271s) |
| min / max | 3.636s / 38.152s |
| p25 / p75 / p95 / IQR | 9.253s / 15.543s / 26.31s / 6.29s |
| Consecutive-block tx pairs | 0 / 29 |
| Same-block tx pairs | 0 / 29 |
| Samples within [8s,16s] block-interval band | 63.3% (19/30) |
| Outliers (\|x−mean\|>3·SD) | 1 (txNumber 5, 38.152s) |
| Experiment span | 9,837.77s (~2.73h), expected midpoint ~9,570s |

Raw files: `notebook/latency/sepolia-30-controlled/sepolia-latency-30.csv`, `sepolia-latency-30.json`, `sepolia-latency-stats.json` (authoritative run, 28/08/2026, final contract); `sepolia-latency-test-2.csv/.json` (2-tx pilot on the final contract, kept separate, not merged into the 30-run). Re-running `measure-sepolia-latency.js` writes into this folder — back it up first and always pass `CONTRACT_ADDRESS` explicitly.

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

**Bytecode fingerprint note (verified 06/11/2026):** `scenario-metadata.json` records `bytecodeKeccak256 = 0xac295630…`, which differs from the frozen `0xce9de5a1…`. The difference is confined to the solc CBOR metadata (IPFS hash of the source/metadata JSON) appended to the bytecode, which changes with any byte of the source file, including comments and line endings. With the metadata section stripped, the deployed Sepolia bytecode and a clean build of tag `deliveryescrow-final-evaluation-v1` have identical executable code (keccak `0x0200c064…e23d1`). Re-running `scripts/rq3-reconstruct.js` on that tag reproduced `rq3-reconstruction.csv` byte-for-byte; `rq3-evidence-integrity.json` differed only in timestamps and evidence-file digests (the evidence files embed a generation timestamp), with the same MATCH/MISMATCH verdicts.

Reproduce: `npx hardhat run scripts/rq3-reconstruct.js` (no network flag — local Hardhat network; no secrets referenced). **Result: PASS.**

## 9. Secrets scan of the repository

| Check | Result |
|---|---|
| `.env` tracked in git | Not tracked (`git ls-files` confirms absence) — correct |
| `.gitignore` excludes `.env`, `.env.*`, keeps `.env.example` | Confirmed |
| Mnemonic phrase references in tracked files | None found |
| Hardcoded 64-hex private-key-shaped values in tracked source/docs | **Partially remediated 17/09/2026 (working tree only, not committed):** the real private key and Etherscan API key in `.env.example` were replaced with obvious placeholders (`0xYOUR_PRIVATE_KEY_HERE`, `YOUR_ETHERSCAN_API_KEY_HERE`) this session, per user instruction not to commit. **The secret is still present in git history** (commit `01c12885` onward) and in any clone/fork made before this edit — treat the wallet as compromised regardless; this file edit alone does not rotate the key or purge history. See CRITICAL section at top for the full remediation list (steps 1–5), none of which have been performed beyond step 3 (placeholder swap, uncommitted). |
| Other 64-hex-char matches (tx hashes in latency CSV/JSON) | Reviewed — these are public Sepolia transaction hashes, not secrets; correctly excluded |

**Update, 06/11/2026:** the row above and the paragraph below predate the 29/09/2026 remediation. Per the CRITICAL section, steps 1–4 are done (funds moved, new owner `0x4a9487f6…7f72`, placeholders, new Etherscan key); only step 5 (git history) is open. **New issue:** the v1.1 deployment (`0x3188d803…E9B7`, block 12,053,971) and its Sepolia latency run on 03/11/2026 were sent from the leaked wallet `0xd0f8B505…7F31`, which this manifest says must not be reused. That wallet is the owner of the v1.1 contract. See `COMPARISON_v1_v1.1.md` §5.

**Result (original 29/08 text): STILL FAIL at the git-history/wallet level** — the working-tree file no longer displays the secret, but the key remains compromised (in history, and potentially reused by whatever process produced the 2026-09-16 Sepolia re-run in §7) until it is rotated and history is addressed. Do not consider this closed.

---

## FINAL CHECKLIST

| Gate | Verdict |
|---|---|
| CODE FREEZE | **PASS** — `DeliveryContract.sol`/`DeliveryContractBaseline.sol` unchanged since commit `01c12885` (tag `deliveryescrow-final-protocol-v1`); bytecode fingerprint stable |
| BASELINE FREEZE | **PASS** — 10/10 equivalence scenarios, one documented non-blocking difference |
| TEST/SECURITY FREEZE | **PASS** — 60/60 tests passing (re-confirmed 17/09/2026), coverage 100/95.71/100/100 regenerated and matching (`coverage-results.md` no longer stale), Slither re-run (main report 13 findings; 14 touching the main contract incl. `solc-version`; 0 High/Critical) |
| GAS FREEZE | **PASS** — controlled, non-averaged, reproducible benchmark re-run 17/09/2026, identical to `gas-final.json/csv` (unchanged, as expected — contract untouched) |
| SEPOLIA/LATENCY FREEZE | **PASS (restored 29/09/2026)** — n=30 on the final contract, 0 failures, 0 consecutive/same-block pairs. The 16/09 overwrite (old contract `0xf200…`) was archived separately and the authoritative 28/08 dataset restored from commit `c2a54101` (§7). Commit the restored folder to lock it. |
| RQ3 FREEZE | **PASS** — deterministic reconstruction (2/2 runs identical), evidence-integrity MATCH/MISMATCH demonstrated, all facts classified (not re-run this session — local Hardhat only, no reason to expect drift, but not independently re-verified either) |

All six technical gates PASS; the Sepolia/latency dataset was restored to the final-contract run (§7) and should be committed to lock it. The repository **still fails** the secrets-scan check at the git-history/wallet level — the working-tree placeholder swap (§9) is cosmetic until the key is rotated and history is addressed. Neither issue invalidates the underlying experiments, but both are open items a manuscript reviewer or auditor would flag.

# TECHNICAL RESULTS SOUND — TWO OPEN OPERATIONAL ITEMS BEFORE CALLING THIS "FINAL"

1. Rotate the leaked Sepolia key / Etherscan key and decide how to handle its git-history presence (see CRITICAL section).
2. ~~Decide which Sepolia latency dataset is authoritative~~ — resolved 29/09/2026: the 28/08 run on the final contract (mean 13.696s) is authoritative and restored; commit `notebook/latency/sepolia-30-controlled/` and the archived `sepolia-30-old-contract-0xf200-20260916/` so the dataset cannot silently change again.
