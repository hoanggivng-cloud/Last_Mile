# Last Mile Smart Contract

Smart contract escrow cho quy trinh giao hang chang cuoi. Buyer nap ETH vao
contract, seller gan shipper, shipper cap nhat giao hang, buyer xac nhan hoac
mo tranh chap, va contract giai ngan/hoan tien theo tung trang thai.

## Cong nghe

- Solidity `0.8.28` trong Hardhat config
- Hardhat `2`
- Ethers/Chai thong qua `@nomicfoundation/hardhat-toolbox`
- OpenZeppelin Contracts `5`
- Ignition deploy modules
- React + Vite frontend trong thu muc `frontend`
- Viem de frontend doc/ghi contract

## Cau truc project

- `contracts/DeliveryContract.sol`: contract escrow chinh.
- `contracts/DeliveryContractBaseline.sol`: ban baseline kem toi uu de so sanh gas.
- `test/DeliveryContract_test.js`: test lifecycle va cac case revert chinh.
- `ignition/modules/DeliveryContract.js`: module deploy contract bang Ignition.
- `scripts/deploy.js`: deploy script va ghi thong tin ra `deployed.json`.
- `scripts/measure-gas.js`: so sanh gas giua contract chinh va baseline.
- `scripts/measure-performance.js`: do latency/throughput cho `createOrder`.
- `frontend/`: giao dien React de ket noi vi va thao tac voi contract local.
- `hardhat.config.js`: cau hinh compiler, optimizer, network va etherscan key.

## Order lifecycle

Trang thai trong `DeliveryContract`:

1. `CREATED`: buyer tao order va nap ETH vao escrow.
2. `ASSIGNED`: seller gan shipper.
3. `IN_TRANSIT`: shipper nhan don.
4. `DELIVERED`: shipper danh dau da giao va nop `proofHash`.
5. `CONFIRMED`: trang thai hien co trong enum nhung chua duoc dung trong luong hien tai.
6. `COMPLETED`: tien cua order duoc ghi vao `pendingWithdrawals` cua shipper.
7. `DISPUTED`: buyer mo tranh chap trong cua so 48 gio.
8. `CANCELLED`: order bi huy/hoan tien cho buyer.

## Luong nghiep vu

### 1. Tao order

Buyer goi:

```solidity
createOrder(address sellerAddr, string metadataURI)
```

- `msg.value` la tong ETH buyer nap vao escrow.
- Contract tinh phi nen tang theo `platformFeeRate`.
- Mac dinh `platformFeeRate = 100`, tuc 1%.
- Phan con lai duoc luu trong `amount` de tra cho shipper.
- Platform fee duoc cong vao `pendingWithdrawals[owner()]`.

### 2. Gan shipper

Seller goi:

```solidity
assignShipper(uint256 orderId, address shipperAddr)
```

- Chi seller cua order duoc goi.
- Shipper khong duoc la dia chi zero.
- Shipper khong duoc trung buyer.

### 3. Nhan don va giao hang

Shipper goi:

```solidity
acceptAssignment(uint256 orderId)
markDelivered(uint256 orderId, string proofHash)
```

- `acceptAssignment` chuyen order sang `IN_TRANSIT`.
- `markDelivered` luu `proofHash`, `deliveredAt`, va dat
  `confirmationDeadline = deliveredAt + 48 hours`.

### 4. Xac nhan hoac timeout

Buyer goi:

```solidity
confirmDelivery(uint256 orderId)
```

Neu buyer khong phan hoi sau 48 gio, bat ky ai co the goi:

```solidity
claimTimeout(uint256 orderId)
```

Ca hai duong nay deu chuyen order sang `COMPLETED` va cong tien cho shipper vao
`pendingWithdrawals`.

### 5. Dispute

Buyer goi:

```solidity
raiseDispute(uint256 orderId, string reason)
```

- Chi buyer duoc mo dispute.
- Phai goi trong 48 gio sau khi shipper danh dau da giao.
- Contract dat `disputeDeadline = block.timestamp + 72 hours`.

Buyer va shipper nop bang chung rieng:

```solidity
submitEvidence(uint256 orderId, string evidenceHash)
```

- Buyer ghi vao `buyerEvidenceHash`.
- Shipper ghi vao `shipperEvidenceHash`.

### 6. Xu ly dispute

Owner/admin goi:

```solidity
resolveDispute(uint256 orderId, bool favorBuyer)
```

- `favorBuyer = true`: order sang `CANCELLED`, tien hoan cho buyer.
- `favorBuyer = false`: order sang `COMPLETED`, tien giai ngan cho shipper.

Neu dispute qua 72 gio chua duoc xu ly:

```solidity
claimDisputeTimeout(uint256 orderId)
```

Bat ky ai cung co the goi, va contract hoan tien cho buyer.

## Withdraw pattern

Contract khong day ETH truc tiep trong luong nghiep vu. Thay vao do, tien duoc
ghi vao:

```solidity
pendingWithdrawals(address account)
```

Nguoi nhan goi:

```solidity
withdraw()
```

De rut tien cua minh.

## Cai dat

Yeu cau:

- Node.js
- npm

Cai dependency contract:

```bash
npm install
```

Cai dependency frontend:

```bash
cd frontend
npm install
```

## Lenh thong dung

Compile contract:

```bash
npm run compile
```

Chay test:

```bash
npm test
```

Do gas:

```bash
npx hardhat run scripts/measure-gas.js --config hardhat.measure.config.js
```

Do performance:

```bash
npm run measure:performance
```

Do latency chuan voi 50 mau tren Sepolia:

1. Sao chep `.env.example` thanh `.env`, sau do dien
   `SEPOLIA_RPC_URL` va `SEPOLIA_PRIVATE_KEY` cua vi testnet.
2. Dam bao vi co Sepolia ETH de gui 50 giao dich va tra gas.
3. Chay:

```powershell
npm run measure:latency:sepolia
```

Mac dinh script gui 50 giao dich `createOrder`, nghi 60 giay voi jitter
`+/- 15` giay giua cac mau, va cho 1 confirmation. Mot phien thuong mat khoang
50-60 phut. Dia chi contract Sepolia duoc doc tu Ignition deployment; co the
ghi de bang `PERF_CONTRACT_ADDRESS`.

Ket qua duoc luu lien tuc vao `notebook/latency/`:

- `latency-latest.json`: du lieu day du va thong ke cua phien moi nhat.
- `latency-latest.csv`: tung mau de ve bieu do/kiem tra thu cong.
- `latency-report.md`: bang min, average, median, P75, P90, P95, P99 va max.

Neu RPC bi timeout, chay lai cung lenh. Script se doc `latency-latest.json` va
tiep tuc tu mau ke tiep neu mang, contract, vi va cau hinh van trung khop.

Moi mau mac dinh gui `0.000001 ETH`. Vi contract chua co duong huy tai trang
thai `CREATED`, phan ETH nay se nam trong escrow; 50 mau khoa tong cong
`0.00005 ETH` tru phan fee co the rut boi owner. Chi chay tren testnet.

Chay frontend:

```bash
cd frontend
npm run dev
```

## Deploy

Deploy bang Ignition:

```bash
npx hardhat ignition deploy ignition/modules/DeliveryContract.js
```

Deploy bang script:

```bash
npx hardhat run scripts/deploy.js --network localNode
```

Network trong `hardhat.config.js`:

- `localNode`: local RPC `http://127.0.0.1:8545`, chain id `31337` (Hardhat node `npx hardhat node` hoac Anvil `anvil`). Ganache da ngung phat trien tu 02/2024 nen khong con duoc ho tro.
- `sepolia`: dung `SEPOLIA_RPC_URL` va `SEPOLIA_PRIVATE_KEY`.
- `optimismSepolia`: dung `OPTIMISM_SEPOLIA_RPC_URL`.
- `baseSepolia`: dung `BASE_SEPOLIA_RPC_URL`.

## Frontend

Frontend hien ket noi local chain id `31337` va contract address mac dinh:

```ts
0x5FbDB2315678afecb367f032d93F642f64180aa3
```

Neu deploy ra dia chi khac, cap nhat `contractAddress` trong:

```text
frontend/src/hooks/useDeliveryContract.ts
```

## Ghi chu hien tai

- Contract chinh co enum `CONFIRMED`, nhung luong hien tai chuyen truc tiep tu
  `DELIVERED` sang `COMPLETED`.
- Test dang bam theo revert message va enum cua `DeliveryContract.sol`.
- `DeliveryContractBaseline.sol` chi dung cho do gas, khong phai ban deploy chinh.
