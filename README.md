# DeliveryEscrow

Ethereum smart contract for **last-mile delivery-service escrow and order lifecycle management**.

DeliveryEscrow allows a Buyer to lock a delivery fee in a smart contract, while the Seller coordinates the order and assigns a Shipper. The contract then manages delivery confirmation, timeout, dispute handling, and payout based on predefined rules.

> The escrowed ETH represents the **delivery-service fee only**, not the value of the goods.

All code lives in [`last-mile-smart-contract/`](last-mile-smart-contract/). The detailed (Vietnamese) README is [`last-mile-smart-contract/README.md`](last-mile-smart-contract/README.md).

---

## How it works

```text
Buyer creates order + locks delivery fee
                    ↓
Seller assigns Shipper
                    ↓
Shipper accepts delivery
                    ↓
Shipper marks order as delivered (proofHash)
                    ↓
     Buyer confirms within 48 h?
             /           \
           Yes            No
            ↓              ↓
       COMPLETED    48 h timeout → COMPLETED
                    or dispute (Buyer or Shipper, 10% bond)
            ↓
  Shipper payout via withdraw()
```

If a dispute occurs:

```text
               DISPUTED
          /       |        \
   Admin: buyer  Admin: shipper  72 h timeout
        ↓            ↓              ↓
    CANCELLED    COMPLETED        SPLIT
  (refund buyer) (pay shipper)  (50/50, bond refunded)
```

The dispute bond is refunded to the initiator if they win (or on timeout) and forfeited to the winning party otherwise.

---

## Roles

| Role | Responsibility |
|---|---|
| **Buyer** | Creates orders, locks the delivery fee, confirms delivery, raises disputes, submits evidence |
| **Seller** | Coordinates the order and assigns a Shipper (receives no payout) |
| **Shipper** | Accepts the task, delivers, submits proof/evidence, may raise disputes, receives payout |
| **Admin / Owner** | Sets the platform fee, resolves disputes, pauses/unpauses the contract |

The current prototype uses **single-EOA owner** dispute adjudication and is therefore **not a decentralized arbitration system**. TimelockController / Gnosis Safe governance is **not deployed**; an optional script (`scripts/deploy-governance.js`) exists but has never been run.

---

## Core features

- Delivery-service-fee escrow (ETH)
- Finite-state order lifecycle
- Role-based access control (buyer / seller / shipper / owner)
- Shipper assignment and acceptance
- Proof-of-delivery and evidence **references** (hash / URI strings)
- Buyer confirmation with 48 h confirmation timeout
- Dispute bond (10% of the order amount)
- Owner dispute resolution with 72 h dispute timeout and split settlement
- Pull-payment withdrawal
- Platform fee locked at order creation (default 1%, max 5%)
- Emergency pause/unpause (withdrawals and settlements stay available)

---

## Order states

```text
CREATED → ASSIGNED → IN_TRANSIT → DELIVERED
                                     ├──→ COMPLETED
                                     └──→ DISPUTED
                                            ├──→ COMPLETED
                                            ├──→ CANCELLED
                                            └──→ SPLIT
```

`CONFIRMED` (enum value 4) exists but is intentionally never reached.

---

## Smart contract

Main contract: `contracts/DeliveryContract.sol` (frozen, tag `deliveryescrow-final-protocol-v1`).

Baseline used only for controlled local gas comparison: `contracts/DeliveryContractBaseline.sol`.

Final Sepolia deployment:

```text
Network:   Ethereum Sepolia (chainId 11155111)
Contract:  0x81578Eb0824ba615bfA17C3d0111c2686D0BA638
Owner:     0x4a9487f6391A15fF884CC84d67D603B3b1a97f72 (single EOA)
           transferred on 29 Sep 2026 (block 11,808,412) from the original
           deployer 0xd0f8B50505fb22092725a17706cA2B208e0b7F31, whose key leaked;
           all experiments ran under the original deployer; contract logic unchanged
Record:    ignition/deployments/final-sepolia-20260829/
```

Etherscan source verification has **not** been performed.

---

## Technology

- Solidity `0.8.28` (optimizer enabled, 200 runs, `viaIR`, EVM `paris`)
- Hardhat 2.28, ethers v6, Hardhat Ignition
- OpenZeppelin Contracts 5.6 (`Ownable`, `Pausable`, `ReentrancyGuard`)
- Slither, solidity-coverage, hardhat-gas-reporter
- React + Vite + viem frontend demo (local Hardhat network only)

---

## Evaluation results

| Evaluation | Result |
|---|---:|
| Main contract tests | 50 passing |
| Baseline-equivalence tests | 10 passing |
| Total automated tests | **60 passing** |
| Statement coverage | **100%** |
| Branch coverage | **95.71%** |
| Function coverage | **100%** |
| Line coverage | **100%** |
| Slither High/Critical | **0** (13 lower-severity findings triaged) |
| Baseline equivalence | **PASS** |
| Gas benchmark | **PASS** |
| Sepolia latency experiment | **30/30 successful** |
| RQ3 reconstruction | **PASS** |

Throughput is **not** part of the evaluation.

### Gas optimization

The optimized contract was compared with a functionally equivalent baseline under identical compiler settings. 9 of 11 state-changing functions reduced gas by:

```text
18.9% – 43.2%
```

`createOrder` changed by +0.32% and `withdraw` by 0%. Deployment gas fell from 6.88M to 2.82M.

Raw data: `gas-final.csv`, `gas-final.json`.

### Sepolia latency

30 `createOrder()` transactions were submitted sequentially to the final contract `0x81578Eb0…A638` at randomized 1–10 minute intervals (28 Aug 2026):

```text
Mean:    13.696 s
Median:  12.139 s
SD:       7.149 s   (population SD; sample SD = 7.271 s)
P95:     26.31 s
```

A later re-run (16 Sep 2026) was accidentally executed against an older contract (`0xf200…`, different bytecode). It is archived in `notebook/latency/sepolia-30-old-contract-0xf200-20260916/` and is **not** part of the results.

These values represent **observed Sepolia transaction-confirmation behavior**, not intrinsic smart-contract execution latency.

---

## Evidence model

Delivery evidence is kept off-chain. **No off-chain storage or encryption is implemented in this prototype**; demos use placeholder `ipfs://` URIs.

The contract records references such as:

```text
metadataURI
proofHash
evidenceHash
```

These references can be used to check whether available off-chain evidence has been modified (demonstrated in RQ3 by comparing the keccak256 digest of a local evidence file with the on-chain `evidenceHash`).

They do **not** prove that a physical delivery event actually occurred.

---

## Project structure

```text
last-mile-smart-contract/
  contracts/
    DeliveryContract.sol
    DeliveryContractBaseline.sol
  test/
    DeliveryContract_test.js
    BaselineEquivalence_test.js
  scripts/
    deploy.js
    measure-gas.js
    measure-sepolia-latency.js
    rq3-reconstruct.js
  ignition/
    modules/DeliveryContract.js
  docs/
    figure2-system-architecture.{png,pdf,svg}
  frontend/
    React/Vite demo
  notebook/
    FREEZE_SNAPSHOT.md
    FINAL_ARTIFACT_MANIFEST.md
    slither/  latency/  rq3/  gas/  coverage/  tests/
```

---

## Quick start

All commands run inside `last-mile-smart-contract/`.

### Install

```bash
cd last-mile-smart-contract
npm install
```

### Compile

```bash
npx hardhat clean
npx hardhat compile
```

### Test

```bash
npm test
```

### Coverage

```bash
npm run coverage
npx hardhat compile   # coverage overwrites artifacts/; recompile before deploying
```

### Gas benchmark

```bash
npm run measure:gas
```

### RQ3 reconstruction

```bash
npx hardhat run scripts/rq3-reconstruct.js
```

### Frontend (local Hardhat node)

```bash
npx hardhat node
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network localNode
cd frontend
npm install
npm run dev
```

---

## Deploy to Sepolia

Create a local `.env`:

```env
SEPOLIA_RPC_URL=YOUR_RPC_URL
SEPOLIA_PRIVATE_KEY=YOUR_TEST_WALLET_PRIVATE_KEY
```

Then deploy:

```bash
npx hardhat ignition deploy \
  ignition/modules/DeliveryContract.js \
  --network sepolia \
  --deployment-id <your-deployment-id>
```

Never commit `.env`, private keys, seed phrases, or API secrets.

---

## Research artifacts

```text
notebook/FINAL_ARTIFACT_MANIFEST.md
notebook/FREEZE_SNAPSHOT.md
notebook/slither/
notebook/latency/sepolia-30-controlled/
notebook/rq3/
gas-final.csv
gas-final.json
```

---

## Limitations

DeliveryEscrow is an academic research prototype.

- dispute adjudication is controlled by a single EOA owner (no timelock or multisig);
- blockchain cannot independently verify physical delivery;
- off-chain evidence storage and encryption are not implemented; evidence availability depends on external systems;
- the escrow uses ETH and covers the delivery fee only;
- orders in `CREATED` state cannot be cancelled;
- Sepolia results do not represent production Mainnet performance;
- the contract has not undergone a professional audit or formal verification, and its source is not verified on Etherscan.

---

## Disclaimer

**Do not use this prototype with real funds.**

DeliveryEscrow was developed for academic research on smart-contract-based delivery-service escrow, lifecycle enforcement, gas optimization, public-testnet evaluation, and on-chain auditability.
