# DeliveryEscrow — Last Mile Smart Contract

Smart contract escrow cho **phí dịch vụ vận chuyển** chặng cuối (last-mile), **không phải tiền hàng**. Buyer khóa ETH vào contract khi tạo đơn; seller chỉ định shipper; shipper cập nhật quá trình giao hàng; buyer xác nhận hoặc mở tranh chấp; contract giải ngân/hoàn tiền theo từng trạng thái qua mô hình pull-payment (`pendingWithdrawals` + `withdraw()`).

| Vai trò | Trách nhiệm | Nhận tiền |
|---|---|---|
| **Buyer** | Tạo đơn, khóa phí ship, xác nhận giao hàng, mở tranh chấp, nộp bằng chứng | Hoàn tiền khi thắng tranh chấp; nửa `amount` khi dispute timeout |
| **Seller** | Chỉ điều phối: chỉ định shipper cho đơn của mình | **Không** — không giữ tiền, không chịu rủi ro tài chính |
| **Shipper** | Nhận đơn, giao hàng, nộp `proofHash`/bằng chứng, có thể mở tranh chấp | `amount` (đã trừ phí nền tảng) |
| **Owner/Admin** | Cấu hình phí, phân xử tranh chấp, pause/unpause | Phí nền tảng |

> Đây là **prototype nghiên cứu**. Không dùng với tiền thật.

## Trạng thái dự án

Protocol đã **freeze** (không thay đổi business logic trừ khi phát hiện lỗi nghiêm trọng):

| | |
|---|---|
| Git tag | `deliveryescrow-final-protocol-v1` (commit `01c12885`) |
| Bytecode `keccak256` | `0xce9de5a10372263e7e7953293a51f775a30d31abb76709eebf298813df5cfb63` |
| Kích thước bytecode | 12,506 / 24,576 byte (giới hạn EIP-170, ~51%) |
| Sepolia address | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` (chainId `11155111`, block 11,586,277) |
| Owner | `0x4a9487f6391A15fF884CC84d67D603B3b1a97f72` — **một EOA duy nhất** (không có Timelock/Multisig). Đổi từ deployer `0xd0f8…7F31` ngày 29/09/2026 (block 11,808,412) do khóa cũ bị lộ; logic contract không đổi |
| Etherscan source verification | **Chưa thực hiện** |

Căn cứ đóng băng và danh sách artifact: [`notebook/FREEZE_SNAPSHOT.md`](notebook/FREEZE_SNAPSHOT.md), [`notebook/FINAL_ARTIFACT_MANIFEST.md`](notebook/FINAL_ARTIFACT_MANIFEST.md).

## Kiến trúc

![System architecture](docs/figure2-system-architecture.png)

Bản vector: [`docs/figure2-system-architecture.pdf`](docs/figure2-system-architecture.pdf) / [`.svg`](docs/figure2-system-architecture.svg); sinh lại bằng `python docs/gen_figure2_architecture.py <out.svg>`. Sơ đồ phản ánh đúng hệ thống đã triển khai:

- Frontend chỉ kết nối **Hardhat local (chainId 31337)**. Bản Sepolia được deploy và đo đạc qua script Hardhat, không qua DApp.
- Quyền quản trị nằm ở `owner()` = **EOA đơn**. `TimelockController`/Gnosis Safe **không** tham gia hệ thống đã triển khai (xem [Bảo mật & quản trị](#bảo-mật--quản-trị)).
- Lưu trữ/mã hóa evidence off-chain (IPFS, AES-GCM, ECDH…) **không được triển khai**. Contract chỉ lưu chuỗi tham chiếu (`metadataURI`, `proofHash`, `evidenceHash`); demo và test dùng URI giả dạng `ipfs://…`.

## Công nghệ

- Solidity `0.8.28` — optimizer bật, `runs = 200`, `viaIR = true`, `evmVersion = paris`
- Hardhat `2.28.6`, ethers `6.16.0` (qua `@nomicfoundation/hardhat-toolbox 5`), Hardhat Ignition
- OpenZeppelin Contracts `5.6.1` (`Ownable`, `Pausable`, `ReentrancyGuard`)
- `solidity-coverage 0.8.17`, `hardhat-gas-reporter`, Slither `0.11.6`
- React 19 + Vite + viem trong `frontend/`
- Jupyter notebook tổng hợp kết quả trong `notebook/`
- Foundry `1.5.1`: fuzz test (`test/DeliveryContract.t.sol`, 1000 runs) và invariant test cho 6 bất biến (`test/DeliveryContract.invariant.t.sol`, 256 runs × depth 100, seed `0x4c4d`) — lệnh, log và kết quả tại `performance-data/foundry/`

## Cấu trúc project

```
contracts/
  DeliveryContract.sol          # contract escrow chính (đã freeze)
  DeliveryContractBaseline.sol  # bản cố ý chưa tối ưu, CHỈ dùng so sánh gas trên Hardhat local
  GovernanceImports.sol         # ép compile TimelockController cho deploy-governance.js (chưa từng chạy)
test/
  DeliveryContract_test.js      # 50 test: lifecycle, dispute, timeout, phân quyền, biên, pause, bảo toàn quỹ
  BaselineEquivalence_test.js   # 10 test (EQ01–EQ10): baseline tương đương chức năng với contract chính
  DeliveryContract.t.sol        # fuzz test Foundry (stateless, 3 test)
  DeliveryContract.invariant.t.sol # invariant test Foundry (handler + 6 bất biến INV1–INV6)
scripts/
  deploy.js                     # deploy trực tiếp bằng factory, ghi deployed.json
  measure-gas.js                # gas từng hàm, baseline vs optimized -> gas-final.json/csv
  measure-sepolia-latency.js    # thí nghiệm latency Sepolia chính thức (n=30, delay ngẫu nhiên 1–10 phút)
  rq3-reconstruct.js            # RQ3: tái tạo lifecycle + kiểm tra toàn vẹn evidence chỉ từ dữ liệu on-chain
  coverage-summary.js           # tóm tắt coverage.json
  deploy-governance.js          # (tùy chọn, CHƯA chạy) deploy TimelockController + transferOwnership
  measure-performance.js        # (công cụ thăm dò) latency/throughput createOrder — không thuộc kết quả chính
  measure-latency.js            # wrapper của measure-performance.js — không thuộc kết quả chính
  send-op-tx.js                 # gửi 1 tx tự chuyển tiền (tiện ích debug)
  simulate.js                   # file mồ côi, lỗi cú pháp, không dùng
ignition/
  modules/DeliveryContract.js   # Ignition module dùng cho bản deploy final
  deployments/final-sepolia-20260829/  # bản ghi deploy FINAL trên Sepolia
docs/                           # sơ đồ kiến trúc, FSM, sequence, biểu đồ gas
frontend/                       # React app kết nối MetaMask, thao tác contract qua viem
notebook/                       # toàn bộ kết quả nghiên cứu (xem notebook/README.md)
performance-data/               # smoke test của measure-performance.js (thăm dò, không dùng trong kết quả)
hardhat.config.js               # compiler + network
hardhat.measure.config.js       # config riêng cho đo gas (cho phép deploy baseline vượt EIP-170 cục bộ)
foundry.toml                    # config Foundry
```

## Order lifecycle

```
CREATED → ASSIGNED → IN_TRANSIT → DELIVERED ──(confirm / 48h timeout)──→ COMPLETED
                                       │
                                       └──(raiseDispute)──→ DISPUTED ──→ COMPLETED  (admin: shipper thắng)
                                                                    ├──→ CANCELLED  (admin: buyer thắng)
                                                                    └──→ SPLIT      (72h dispute timeout)
```

Enum `OrderStatus`: `CREATED(0)`, `ASSIGNED(1)`, `IN_TRANSIT(2)`, `DELIVERED(3)`, `CONFIRMED(4)` — **không bao giờ đạt được** (giữ slot để không lệch chỉ số các trạng thái sau, có chủ đích), `COMPLETED(5)`, `DISPUTED(6)`, `CANCELLED(7)`, `SPLIT(8)`.

### 1. Tạo đơn

```solidity
createOrder(address sellerAddr, string metadataURI) external payable
```

- `msg.value` là toàn bộ ETH buyer khóa vào escrow; `sellerAddr` phải khác 0 và khác buyer.
- Phí nền tảng được **chốt tại thời điểm tạo đơn** theo `platformFeeRate` hiện hành (mặc định `100` bps = 1%, tối đa `MAX_PLATFORM_FEE = 500` bps = 5%) và cộng vào `pendingWithdrawals[owner()]`.
- `amount = msg.value - fee` là số tiền sẽ trả cho shipper.

### 2. Gán shipper & nhận đơn

```solidity
assignShipper(uint256 orderId, address shipperAddr)   // seller; shipper != 0 và != buyer
acceptAssignment(uint256 orderId)                     // shipper; ghi pickupTime
```

### 3. Giao hàng

```solidity
markDelivered(uint256 orderId, string proofHash)      // shipper; proofHash không rỗng
```

Lưu `proofHash`, `deliveredAt`, đặt `confirmationDeadline = deliveredAt + 48h`.

### 4. Xác nhận hoặc timeout

```solidity
confirmDelivery(uint256 orderId)   // buyer, trong 48h
claimTimeout(uint256 orderId)      // bất kỳ ai, sau 48h
```

Cả hai đều chuyển đơn sang `COMPLETED` và cộng `amount` vào `pendingWithdrawals[shipper]`.

### 5. Tranh chấp

```solidity
raiseDispute(uint256 orderId, string reason) external payable   // buyer HOẶC shipper, trong 48h
submitEvidence(uint256 orderId, string evidenceHash)            // buyer và shipper nộp riêng
```

- Bắt buộc gửi **đúng** cọc `disputeBond(orderId)` = 10% `amount` (`DISPUTE_BOND_BPS = 1000`).
- Đặt `disputeDeadline = now + 72h`.
- `proofHash`/`evidenceHash`/`metadataURI` là **chuỗi tham chiếu công khai on-chain** (hash/URI) — không được chứa dữ liệu cá nhân dạng rõ.

### 6. Xử lý tranh chấp

```solidity
resolveDispute(uint256 orderId, bool favorBuyer)   // chỉ owner
claimDisputeTimeout(uint256 orderId)               // bất kỳ ai, sau 72h
```

| Kết quả | Trạng thái | `amount` | Cọc |
|---|---|---|---|
| `favorBuyer = true` | `CANCELLED` | hoàn buyer | hoàn người mở nếu họ thắng, ngược lại tịch thu cho bên thắng |
| `favorBuyer = false` | `COMPLETED` | trả shipper | như trên |
| Dispute timeout | `SPLIT` | chia đôi (phần dư làm tròn cho buyer) | luôn hoàn người mở |

### Rút tiền (pull-payment)

Mọi khoản đến hạn được cộng vào `pendingWithdrawals(address)`; người nhận tự gọi `withdraw()` (`nonReentrant` + checks-effects-interactions). `withdraw()` không emit event. Gửi ETH trực tiếp vào contract luôn revert.

### Tạm dừng khẩn cấp

`pause()`/`unpause()` (chỉ owner) chặn `createOrder`, `assignShipper`, `acceptAssignment`, `markDelivered`, `raiseDispute`, `submitEvidence`. Có chủ đích **không khóa** `withdraw`, `confirmDelivery`, `claimTimeout`, `claimDisputeTimeout`, `resolveDispute`.

## Bảo mật & quản trị

- **Quyền quản trị** (`setPlatformFeeRate`, `resolveDispute`, `pause`, `unpause`) nằm dưới `owner()` của `Ownable`. Trên bản Sepolia final, `owner()` là **EOA đơn**: ban đầu là deployer `0xd0f8…7F31` (trong suốt toàn bộ thí nghiệm), sau đó được chuyển sang `0x4a94…7f72` ngày 29/09/2026 bằng `transferOwnership` (tx `0x1f32ca96…af5aaed`, block 11,808,412) vì khóa cũ bị lộ trong lịch sử git. Không có Timelock/Multisig ở cả hai thời điểm. Cùng một khóa vừa đặt phí vừa phân xử tranh chấp — đây là giới hạn tập trung hóa của prototype.
- **TimelockController / Gnosis Safe: chưa tích hợp.** `scripts/deploy-governance.js` là phương án tùy chọn (deploy timelock rồi `transferOwnership`), **chưa từng được chạy**; không có địa chỉ timelock/Safe nào. Đây là hướng phát triển (future work), không phải tính năng đã có.
- **Slither 0.11.6**: 0 High/Critical; 13 cảnh báo đều đã phân loại — 4 Medium (`incorrect-equality`: 3 so sánh enum + 1 so sánh cọc chính xác trong `raiseDispute`, đều dương tính giả), 8 Low (`timestamp`, chấp nhận vì cửa sổ tính bằng giờ), 1 Informational (`low-level-calls` trong `withdraw`, đúng pattern pull-payment). Chi tiết: [`notebook/slither/analysis.md`](notebook/slither/analysis.md).
- Contract **chưa được audit chuyên nghiệp hay kiểm chứng hình thức**.
- **Secrets**: `.env` nằm trong `.gitignore`; `.env.example` chỉ chứa placeholder. Nếu một khóa thật từng bị commit, phải coi ví đó là compromised (chuyển hết ETH, tạo ví mới, xoay API key) — sửa file thôi là không đủ vì lịch sử git vẫn giữ giá trị cũ. Xem [`notebook/FINAL_ARTIFACT_MANIFEST.md`](notebook/FINAL_ARTIFACT_MANIFEST.md) §9.

## Kết quả đã kiểm chứng

| Hạng mục | Kết quả | Chi tiết |
|---|---|---|
| Test tự động | **60 passing** (50 contract chính + 10 baseline-equivalence) | `test/`, `notebook/tests/test-results.md` |
| Coverage (`DeliveryContract.sol`) | Statements 100% · Branches 95.71% (134/140) · Functions 100% · Lines 100% | `notebook/coverage/` |
| Static analysis (Slither) | 0 High/Critical, 13 cảnh báo đã phân loại | `notebook/slither/` |
| Baseline functional equivalence | PASS, 10/10 kịch bản | `test/BaselineEquivalence_test.js` |
| Gas benchmark (baseline vs optimized) | 9/11 hàm ghi trạng thái giảm **18.9%–43.2%**; `createOrder` +0.32%, `withdraw` 0%; deploy 6.88M → 2.82M gas | `gas-final.json`, `gas-final.csv`, `notebook/gas/gas-report.md` |
| Sepolia latency (`createOrder` trên contract final, n=30) | 30/30 thành công; mean **13.696s**, median **12.139s**, SD **7.149s**, P95 **26.31s**; 0 cặp tx cùng/liền block | `notebook/latency/sepolia-30-controlled/` |
| RQ3 (reconstruction & evidence integrity) | PASS — tái tạo xác định (2/2 lần giống hệt), evidence MATCH/MISMATCH đúng | `notebook/rq3/` |

Ghi chú:

- **Latency** là thời gian xác nhận giao dịch quan sát được trên Sepolia (broadcast → receipt), **không** phải độ trễ thực thi nội tại của contract, và không đại diện cho Mainnet. Thí nghiệm chính thức chạy ngày **28/08/2026** trên contract final `0x8157…A638` (block 11,586,740–11,587,540). SD là độ lệch chuẩn tổng thể (population); SD mẫu = 7.271s.
- Một lần chạy lại ngày 16/09/2026 đo nhầm trên contract **cũ** `0xf200…` (bytecode khác bản final); dữ liệu này được tách sang `notebook/latency/sepolia-30-old-contract-0xf200-20260916/` và **không** dùng trong kết quả.
- **Throughput không phải kết quả của đề án.** `measure-performance.js` chỉ là công cụ thăm dò.
- RQ3 chạy trên Hardhat local (chainId 31337) với cùng source/compiler, dùng `evm_increaseTime` để vượt mốc 48h/72h. Hai khoảng trống được xác định: `platformFee` không được emit trong event, `withdraw()` không có event.

## Cài đặt

Yêu cầu: Node.js (đã kiểm tra với v24), npm.

```bash
npm install
cd frontend && npm install
```

## Lệnh thường dùng

```bash
npm run compile              # compile contract
npm test                     # 60 test (DeliveryContract_test.js + BaselineEquivalence_test.js)
npm run test:contract        # chỉ DeliveryContract_test.js
npm run coverage             # solidity-coverage — GHI ĐÈ artifacts/, luôn `npm run compile` lại trước khi deploy/đo gas
npm run coverage:summary
npm run measure:gas          # baseline vs optimized -> gas-final.json/csv (dùng hardhat.measure.config.js)
npx hardhat run scripts/rq3-reconstruct.js   # RQ3, chạy local, không tốn phí
```

Slither (yêu cầu `pip install slither-analyzer`):

```bash
slither . --compile-force-framework hardhat --filter-paths "DeliveryContractBaseline.sol|node_modules|frontend|ignition|artifacts|cache"
```

Thí nghiệm latency Sepolia (**tốn Sepolia ETH thật**; cần `SEPOLIA_RPC_URL`, `SEPOLIA_PRIVATE_KEY` trong `.env`; script tự kiểm tra số dư). Luôn chỉ định địa chỉ contract tường minh, vì nếu không script sẽ đọc `ignition/deployments/chain-11155111/` (địa chỉ cũ):

```bash
# pilot 2 tx
CONTRACT_ADDRESS=0x81578Eb0824ba615bfA17C3d0111c2686D0BA638 NUM_TX=2 MIN_DELAY_SEC=5 MAX_DELAY_SEC=10 \
  npx hardhat run scripts/measure-sepolia-latency.js --network sepolia

# chạy chính thức
CONTRACT_ADDRESS=0x81578Eb0824ba615bfA17C3d0111c2686D0BA638 NUM_TX=30 MIN_DELAY_SEC=60 MAX_DELAY_SEC=600 \
  npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
```

Các npm script `measure:performance`, `measure:latency*`, `measure:throughput` thuộc công cụ thăm dò `measure-performance.js` (cú pháp `set X=...&&` chỉ chạy trên Windows cmd) và **không** tạo ra số liệu dùng trong kết quả.

## Deploy

Bản final được deploy bằng Hardhat Ignition với deployment-id riêng:

```bash
npx hardhat compile
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network sepolia --deployment-id final-sepolia-20260829
```

Hoặc deploy trực tiếp (ghi `deployed.json`):

```bash
npx hardhat run scripts/deploy.js --network <network>
```

| Network | Ghi chú |
|---|---|
| `hardhat` | in-process, `allowUnlimitedContractSize: true` — **chỉ để test/đo gas local** (baseline vượt EIP-170, không deploy được lên mạng thật) |
| `localNode` | node ngoài (`npx hardhat node` hoặc `anvil`) tại `127.0.0.1:8545`, chainId `31337` — dùng cho frontend demo |
| `sepolia` | `SEPOLIA_RPC_URL` / `SEPOLIA_PRIVATE_KEY` — **network công khai duy nhất đã deploy** |
| `optimismSepolia`, `baseSepolia` | chỉ có cấu hình, **chưa deploy/đánh giá** |

Lưu ý: `ignition/deployments/chain-11155111/` trỏ tới một địa chỉ Sepolia **cũ** (`0xf200…`), không phải bản final. Bản ghi final nằm ở `ignition/deployments/final-sepolia-20260829/`.

## Frontend

Demo local: chạy `npx hardhat node`, deploy vào `localNode`, rồi `cd frontend && npm run dev`. Frontend cố định chainId `31337` và contract `0x5FbDB2315678afecb367f032d93F642f64180aa3` (địa chỉ deploy đầu tiên trên node mới). Chi tiết: [`frontend/README.md`](frontend/README.md).

## Giới hạn

- Phân xử tranh chấp do owner (một EOA) quyết định — chưa phi tập trung.
- Blockchain không tự xác minh được việc giao hàng vật lý; `proofHash`/`evidenceHash` chỉ giúp phát hiện evidence off-chain bị sửa, không chứng minh sự kiện đã xảy ra.
- Chưa triển khai lưu trữ/mã hóa evidence off-chain; tính sẵn có của evidence phụ thuộc hệ thống bên ngoài.
- Escrow chỉ hỗ trợ ETH, chỉ cho phí dịch vụ (không gồm tiền hàng).
- Không có cách hủy đơn ở trạng thái `CREATED`.
- Kết quả Sepolia không đại diện cho Mainnet; contract chưa audit chuyên nghiệp.

## Tài liệu chi tiết

Toàn bộ hồ sơ nghiên cứu nằm trong [`notebook/`](notebook/README.md).
