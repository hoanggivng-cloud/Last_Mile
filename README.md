# DeliveryEscrow

Ethereum smart contract for **last-mile delivery-service escrow and order lifecycle management**.

DeliveryEscrow allows a Buyer to lock a delivery fee in a smart contract, while the Seller coordinates the order and assigns a Shipper. The contract then manages delivery confirmation, timeout, dispute handling, and payout based on predefined rules.

> The escrowed ETH represents the **delivery-service fee only**, not the value of the goods.

---

## How it works

```text
Buyer creates order + locks delivery fee
                    ↓
Seller assigns Shipper
                    ↓
Shipper accepts delivery
                    ↓
Shipper marks order as delivered
                    ↓
          Buyer confirms?
             /       \
           Yes        No
           ↓          ↓
      COMPLETED    Timeout / Dispute
           ↓
     Shipper payout
           ↓
        withdraw()
```

If a dispute occurs:

```text
DELIVERED
    ↓
DISPUTED
   / | \
  /  |  \
Buyer  Shipper  Timeout
wins    wins
 ↓       ↓       ↓
CANCELLED COMPLETED SPLIT
```

---

## Roles

| Role | Responsibility |
|---|---|
| **Buyer** | Creates orders, locks the delivery fee, confirms delivery, raises disputes |
| **Seller** | Coordinates the order and assigns a Shipper |
| **Shipper** | Accepts the task, delivers the order, submits delivery evidence, receives payout |
| **Admin / Owner** | Manages protocol settings and resolves disputes |

The Seller does **not** receive the escrow payout.

The current prototype still uses Admin/Owner-mediated dispute adjudication and is therefore **not a fully decentralized arbitration system**.

---

## Core features

- Delivery-service-fee escrow
- Finite-state order lifecycle
- Role-based access control
- Shipper assignment and acceptance
- Proof-of-Delivery references
- Buyer confirmation
- Confirmation timeout
- Dispute bond
- Evidence references
- Admin dispute resolution
- Dispute timeout with split settlement
- Pull-payment withdrawal
- Platform fee
- Emergency pause/unpause

---

## Order states

```text
CREATED
   ↓
ASSIGNED
   ↓
IN_TRANSIT
   ↓
DELIVERED
   ├──→ COMPLETED
   └──→ DISPUTED
          ├──→ COMPLETED
          ├──→ CANCELLED
          └──→ SPLIT
```

---

## Smart contract

Main contract:

```text
contracts/DeliveryContract.sol
```

Baseline used only for controlled gas comparison:

```text
contracts/DeliveryContractBaseline.sol
```

Final Sepolia deployment:

```text
Network: Ethereum Sepolia
Chain ID: 11155111

Contract:
0x81578Eb0824ba615bfA17C3d0111c2686D0BA638
```

---

## Technology

- Solidity `0.8.28`
- Hardhat
- ethers.js
- OpenZeppelin Contracts
- Slither
- solidity-coverage
- React + Vite frontend demo

Compiler configuration:

```text
Optimizer: enabled
Runs: 200
viaIR: true
EVM version: paris
```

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
| Slither High/Critical | **0** |
| Baseline equivalence | **PASS** |
| Gas benchmark | **PASS** |
| Sepolia latency experiment | **30/30 successful** |
| RQ3 reconstruction | **PASS** |

### Gas optimization

The optimized contract was compared with a functionally equivalent baseline under identical compiler settings.

Most evaluated state-changing functions reduced gas by approximately:

```text
18.9% – 43.2%
```

Raw data:

```text
gas-final.csv
gas-final.json
```

### Sepolia latency

30 `createOrder()` transactions were submitted at randomized 1–10 minute intervals.

```text
Mean:    13.696 s
Median:  12.139 s
SD:       7.149 s
P95:    ~26.31 s
```

These values represent **observed Sepolia transaction-confirmation behavior**, not intrinsic smart-contract execution latency.

---

## Evidence model

Delivery evidence is stored off-chain.

The contract records references such as:

```text
metadataURI
proofHash
evidenceHash
```

These references can be used to check whether available off-chain evidence has been modified.

They do **not** prove that a physical delivery event actually occurred.

---

## Project structure

```text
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

frontend/
  React/Vite demo

notebook/
  FREEZE_SNAPSHOT.md
  FINAL_ARTIFACT_MANIFEST.md
  slither/
  latency/
  rq3/
```

---

## Quick start

### Install

```bash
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
```

### Gas benchmark

```bash
npm run measure:gas
```

### RQ3 reconstruction

```bash
npx hardhat run scripts/rq3-reconstruct.js
```

### Frontend

```bash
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
  --network sepolia
```

Never commit `.env`, private keys, seed phrases, or API secrets.

---

## Research artifacts

Detailed experiment data and reproducibility information are stored in:

```text
notebook/FINAL_ARTIFACT_MANIFEST.md
notebook/FREEZE_SNAPSHOT.md
notebook/slither/
notebook/latency/
notebook/rq3/
gas-final.csv
gas-final.json
```

---

## Limitations

DeliveryEscrow is an academic research prototype.

Current limitations include:

- dispute adjudication remains Admin/Owner-mediated;
- blockchain cannot independently verify physical delivery;
- evidence availability depends on off-chain storage;
- the current escrow uses ETH;
- Sepolia results do not represent production Mainnet performance;
- the contract has not undergone a professional production audit or formal verification.

---

## Disclaimer

**Do not use this prototype with real funds.**

DeliveryEscrow was developed for academic research on smart-contract-based delivery-service escrow, lifecycle enforcement, gas optimization, public-testnet evaluation, and on-chain auditability.
