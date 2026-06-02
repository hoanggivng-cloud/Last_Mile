# Last Mile Smart Contract

Smart contract escrow cho quy trinh giao hang chang cuoi. Contract giu ETH cua buyer, cho phep seller chi dinh shipper, mo cua so xac nhan/khieu nai sau khi giao, va giai ngan hoac hoan tien theo tung tinh huong.

## Muc tieu

- Khoa tien cua buyer trong escrow ngay khi tao don.
- Chi seller moi duoc gan shipper cho don hang.
- Chi shipper duoc nhan don va danh dau da giao.
- Buyer co 48 gio de xac nhan da nhan hang hoac mo dispute.
- Neu buyer im lang qua han, bat ky ai cung co the goi timeout de giai ngan.
- Khi dispute xay ra, buyer va shipper co the nop bang chung rieng.
- Admin co the xu ly dispute, hoac sau 72 gio dispute se timeout va hoan tien cho buyer.

## Cong nghe

- Solidity `0.8.28`
- Hardhat `3`
- OpenZeppelin Contracts `5`
- TypeScript + `node:test`
- Viem
- Ignition

## Cau truc project

- `contracts/DeliveryContract.sol`: contract escrow chinh cho nghiep vu giao hang.
- `contracts/Counter.sol`: contract mau cua scaffold Hardhat, giu lai de tham chieu/test co ban.
- `test/DeliveryContract_test.ts`: integration test cho luong DeliveryContract.
- `test/Counter.ts`: test mau cho contract Counter.
- `ignition/modules/DeliveryContract.ts`: module deploy DeliveryContract.
- `ignition/modules/Counter.ts`: module deploy mau cua Hardhat.
- `hardhat.config.ts`: cau hinh compiler va networks.

## Order lifecycle

Trang thai don hang trong `DeliveryContract`:

1. `CREATED`: buyer tao don va nap ETH vao escrow.
2. `ASSIGNED`: seller chi dinh shipper.
3. `IN_TRANSIT`: shipper nhan don va bat dau giao.
4. `DELIVERED`: shipper danh dau da giao, nop `proofHash`, bat dau cua so 48 gio.
5. `COMPLETED`: tien duoc ghi vao `pendingWithdrawals` cua shipper.
6. `DISPUTED`: buyer mo tranh chap trong thoi gian cho phep.
7. `CANCELLED`: buyer duoc hoan tien.

## Luong nghiep vu

### 1. Tao don

Buyer goi:

```solidity
createOrder(address sellerAddr, string metadataURI)
```

- `msg.value` la tong so ETH buyer nap vao.
- Contract tinh phi nen tang theo `platformFeeRate`.
- So tien thuc nhan cua shipper duoc luu trong `amount`.
- Phi duoc cong vao `pendingWithdrawals[owner()]`.

### 2. Gan shipper

Seller goi:

```solidity
assignShipper(uint256 orderId, address shipperAddr)
```

- Chi seller cua order duoc thuc hien.
- Khong cho phep dia chi zero.
- Khong cho phep shipper trung voi buyer.

### 3. Nhan don va giao hang

Shipper goi:

```solidity
acceptAssignment(uint256 orderId)
markDelivered(uint256 orderId, string proofHash)
```

- `acceptAssignment` chuyen sang `IN_TRANSIT`.
- `markDelivered` luu `proofHash`, dong dau `deliveredAt`, va set `confirmationDeadline = deliveredAt + 48 hours`.

### 4. Xac nhan thanh cong

Buyer goi:

```solidity
confirmDelivery(uint256 orderId)
```

- Phai duoc goi truoc `confirmationDeadline`.
- Contract cong tien vao `pendingWithdrawals` cua shipper.
- Trang thai order chuyen sang `COMPLETED`.

### 5. Timeout sau giao hang

Neu buyer khong phan hoi trong 48 gio:

```solidity
claimTimeout(uint256 orderId)
```

- Bat ky ai cung co the goi.
- Dieu kien: order dang `DELIVERED` va qua han xac nhan.
- Tien van duoc ghi vao `pendingWithdrawals` cua shipper.

### 6. Dispute

Buyer goi:

```solidity
raiseDispute(uint256 orderId, string reason)
```

- Chi buyer duoc mo tranh chap.
- Phai goi trong cua so 48 gio sau khi giao.
- Contract set `disputeDeadline = block.timestamp + 72 hours`.

Buyer va shipper co the nop bang chung rieng:

```solidity
submitEvidence(uint256 orderId, string evidenceHash)
```

- Bang chung cua buyer luu o `buyerEvidenceHash`.
- Bang chung cua shipper luu o `shipperEvidenceHash`.
- Khong con bi ghi de l nhau nhu phien ban cu.

### 7. Xu ly dispute

Admin goi:

```solidity
resolveDispute(uint256 orderId, bool favorBuyer)
```

- `favorBuyer = true`: hoan tien cho buyer va chuyen `CANCELLED`.
- `favorBuyer = false`: giai ngan cho shipper va chuyen `COMPLETED`.

Neu admin khong xu ly trong 72 gio:

```solidity
claimDisputeTimeout(uint256 orderId)
```

- Bat ky ai cung co the goi.
- Buyer duoc hoan tien.

## Withdraw pattern

Contract dung `pendingWithdrawals` de tranh reentrancy khi chuyen ETH:

```solidity
withdraw()
```

- Owner rut phi nen tang.
- Shipper rut tien sau khi don `COMPLETED`.
- Buyer rut tien hoan lai khi order `CANCELLED`.

## Cai dat

Yeu cau:

- Node.js 22+
- npm

Cai dependency:

```bash
npm install
```

## Lenh thong dung

Compile:

```bash
npm run compile
```

Chay toan bo test:

```bash
npm test
```

Chi chay Solidity tests:

```bash
npm run test:solidity
```

Chi chay Node.js integration tests:

```bash
npm run test:nodejs
```

## Deploy bang Ignition

Deploy local:

```bash
npx hardhat ignition deploy ignition/modules/DeliveryContract.ts
```

Deploy contract mau Counter:

```bash
npx hardhat ignition deploy ignition/modules/Counter.ts
```

## Cau hinh network

Trong `hardhat.config.ts` dang co cac network:

- `hardhatMainnet`: mo phong L1 bang EDR.
- `hardhatOp`: mo phong OP chain type.
- `sepolia`: deploy/test tren Sepolia RPC.

De dung `sepolia`, can ca hai bien:

```bash
SEPOLIA_RPC_URL
SEPOLIA_PRIVATE_KEY
```

Co the dat bang environment variable hoac su dung Hardhat keystore.

Vi du deploy len Sepolia:

```bash
npx hardhat ignition deploy --network sepolia ignition/modules/DeliveryContract.ts
```

## Cac ham quan trong

### Buyer

- `createOrder`
- `confirmDelivery`
- `raiseDispute`
- `withdraw`

### Seller

- `assignShipper`

### Shipper

- `acceptAssignment`
- `markDelivered`
- `submitEvidence`
- `withdraw`

### Admin

- `setPlatformFeeRate`
- `resolveDispute`
- `withdraw`

## View functions huu ich

- `getOrder(uint256 orderId)`
- `getOrderStatus(uint256 orderId)`
- `canClaimTimeout(uint256 orderId)`
- `canClaimDisputeTimeout(uint256 orderId)`
- `totalOrders()`
- `pendingWithdrawals(address account)`

## Ghi chu thay doi

Ban cap nhat nay da sua cac van de chinh sau:

- Sua script `npm test` de chay Hardhat test that su.
- Sua test `DeliveryContract` de goi dung signature cua `createOrder`.
- Loai bo trang thai trung gian khong duoc su dung trong state machine.
- Tach bang chung dispute thanh 2 truong rieng cho buyer va shipper.
- Them module Ignition cho `DeliveryContract`.
- Viet lai `README` chi tiet theo dung nghiep vu cua project.
