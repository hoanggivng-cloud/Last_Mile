# DeliveryEscrow — Last Mile Smart Contract

Smart contract escrow cho **phí vận chuyển** chặng cuối (last-mile), không phải tiền hàng. Buyer khóa ETH vào contract khi tạo đơn; seller chỉ định shipper; shipper cập nhật quá trình giao hàng; buyer xác nhận hoặc mở tranh chấp; contract giải ngân/hoàn tiền theo từng trạng thái qua mô hình pull-payment (`pendingWithdrawals` + `withdraw()`).

Vai trò: **buyer** khóa tiền và xác nhận giao hàng, **seller** chỉ điều phối (chỉ định shipper cho đơn của mình, không giữ tiền, không chịu rủi ro tài chính), **shipper** thực hiện giao hàng và là bên nhận `amount` (đã trừ phí nền tảng), **owner/admin** cấu hình phí và phân xử tranh chấp.

## Trạng thái dự án

Protocol đã **freeze** (không còn thay đổi business logic trừ khi phát hiện lỗi nghiêm trọng):

| | |
|---|---|
| Git tag | `deliveryescrow-final-protocol-v1` (commit `01c12885`) |
| Bytecode `keccak256` | `0xce9de5a10372263e7e7953293a51f775a30d31abb76709eebf298813df5cfb63` |
| Kích thước bytecode | 12,506 / 24,576 byte (giới hạn EIP-170, ~51%) |
| Sepolia address | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` (chainId `11155111`) |

Xem đầy đủ căn cứ đóng băng, kết quả kiểm thử/bảo mật/gas/latency và danh sách artifact tại **[`notebook/FREEZE_SNAPSHOT.md`](notebook/FREEZE_SNAPSHOT.md)** và **[`notebook/FINAL_ARTIFACT_MANIFEST.md`](notebook/FINAL_ARTIFACT_MANIFEST.md)**.

## Công nghệ

- Solidity `0.8.28` — optimizer bật, `runs = 200`, `viaIR = true`, `evmVersion = paris`
- Hardhat `2.28.6`, ethers `6.16.0` (qua `@nomicfoundation/hardhat-toolbox 5`)
- OpenZeppelin Contracts `5.6.1` (`Ownable`, `Pausable`, `ReentrancyGuard`, `TimelockController`)
- `solidity-coverage 0.8.17`, Slither `0.11.6`
- Ignition deploy modules
- Foundry (`forge-std`, `foundry.toml`) cho fuzz test invariant — **chưa chạy được trong môi trường này** (không có `forge` CLI), xem `test/DeliveryContract.t.sol`
- React + Vite + viem trong `frontend/`

## Cấu trúc project

```
contracts/
  DeliveryContract.sol          # contract escrow chính (đã freeze)
  DeliveryContractBaseline.sol  # bản cố ý chưa tối ưu, chỉ dùng để so sánh gas
  GovernanceImports.sol         # ép Hardhat compile TimelockController (dùng bởi deploy-governance.js)
test/
  DeliveryContract_test.js      # 50 test: lifecycle, dispute, timeout, phân quyền, biên
  BaselineEquivalence_test.js   # 10 test: chứng minh baseline tương đương chức năng với contract chính
  DeliveryContract.t.sol        # fuzz test Foundry (chưa chạy được, thiếu forge CLI)
scripts/
  deploy.js                     # deploy trực tiếp (factory.deploy), ghi ra ignition/deployments/...
  deploy-governance.js          # deploy TimelockController, chuyển ownership cho nó
  measure-gas.js                # đo gas từng hàm, baseline vs optimized -> gas-final.json/csv
  measure-performance.js        # đo latency/throughput createOrder (local hoặc mạng bất kỳ)
  measure-latency.js            # wrapper mỏng quanh measure-performance.js (mặc định cấu hình latency)
  measure-sepolia-latency.js    # đo latency Sepolia n mẫu, delay ngẫu nhiên, ghi CSV/JSON + recompute độc lập
  rq3-reconstruct.js            # RQ3: tái tạo lifecycle + kiểm tra toàn vẹn evidence chỉ từ on-chain data
  coverage-summary.js           # tóm tắt coverage.json
  send-op-tx.js                 # gửi 1 tx tuỳ ý (tiện ích debug)
frontend/                       # React app kết nối ví, thao tác contract qua viem
notebook/                       # toàn bộ kết quả nghiên cứu (xem mục "Kết quả đã kiểm chứng")
hardhat.config.js               # compiler + network (hardhat/localNode/sepolia/optimismSepolia/baseSepolia)
hardhat.measure.config.js       # config riêng cho đo gas (cho phép deploy baseline vượt EIP-170 cục bộ)
foundry.toml                    # config Foundry, tái dùng node_modules cho forge-std/OpenZeppelin
```

## Order lifecycle

```
CREATED → ASSIGNED → IN_TRANSIT → DELIVERED → COMPLETED
                                       ↓            ↑
                                   DISPUTED ─────────┘
                                       ↓
                              CANCELLED | SPLIT
```

Enum `OrderStatus`: `CREATED(0) → ASSIGNED(1) → IN_TRANSIT(2) → DELIVERED(3)`, `CONFIRMED(4)` **không bao giờ đạt được** (giữ slot để không lệch chỉ số các trạng thái sau, đã audit và ghi chú có chủ đích trong contract), `COMPLETED(5)`, `DISPUTED(6)`, `CANCELLED(7)`, `SPLIT(8)`.

### 1. Tạo đơn

```solidity
createOrder(address sellerAddr, string metadataURI) external payable
```

- `msg.value` là toàn bộ ETH buyer khóa vào escrow.
- Phí nền tảng được **chốt ngay tại thời điểm tạo đơn** theo `platformFeeRate` hiện hành (không hồi tố nếu owner đổi rate sau này) — mặc định `100` bps (1%), tối đa `MAX_PLATFORM_FEE = 500` bps (5%).
- Phần còn lại (`amount = msg.value - fee`) là số tiền sẽ trả cho shipper.
- Phí được cộng vào `pendingWithdrawals[owner()]`.

### 2. Gán shipper & nhận đơn

```solidity
assignShipper(uint256 orderId, address shipperAddr)   // seller gọi
acceptAssignment(uint256 orderId)                       // shipper gọi
```

### 3. Giao hàng

```solidity
markDelivered(uint256 orderId, string proofHash)        // shipper gọi
```

Lưu `proofHash`, `deliveredAt`, và đặt `confirmationDeadline = deliveredAt + CONFIRMATION_TIMEOUT (48h)`.

### 4. Xác nhận hoặc timeout

```solidity
confirmDelivery(uint256 orderId)   // buyer gọi, trước confirmationDeadline
claimTimeout(uint256 orderId)      // bất kỳ ai gọi, sau confirmationDeadline
```

Cả hai đường đều chuyển đơn sang `COMPLETED` và cộng `amount` vào `pendingWithdrawals[shipper]`.

### 5. Tranh chấp (dispute)

```solidity
raiseDispute(uint256 orderId, string reason) external payable   // buyer HOẶC shipper gọi
```

- Gọi được trong cửa sổ 48h kể từ `markDelivered`.
- Bắt buộc gửi đúng **coc tranh chấp** = `disputeBond(orderId)` = `DISPUTE_BOND_BPS` (10%) trên `amount` — chống mở tranh chấp vô căn cứ.
- Đặt `disputeDeadline = block.timestamp + DISPUTE_TIMEOUT (72h)`.

```solidity
submitEvidence(uint256 orderId, string evidenceHash)   // buyer và shipper nộp riêng biệt
```

`evidenceHash`/`proofHash` là **commitment on-chain** (hash/URI trỏ tới nội dung mã hóa off-chain) — không được chứa dữ liệu cá nhân dạng văn bản rõ, xem NatSpec đầu `DeliveryContract.sol`.

### 6. Xử lý tranh chấp

```solidity
resolveDispute(uint256 orderId, bool favorBuyer)   // chỉ owner/admin
```

- `favorBuyer = true`: đơn → `CANCELLED`, hoàn `amount` cho buyer.
- `favorBuyer = false`: đơn → `COMPLETED`, giải ngân `amount` cho shipper.
- Coc tranh chấp: hoàn cho người mở nếu họ thắng, **tịch thu cho phía thắng** nếu người mở thua (tranh chấp vô căn cứ).

Nếu admin không xử lý kịp trong 72h:

```solidity
claimDisputeTimeout(uint256 orderId)   // bất kỳ ai gọi
```

Không quy lỗi cho bên nào — `amount` **chia đôi** giữa buyer/shipper (đơn → `SPLIT`), coc luôn hoàn cho người đã mở tranh chấp.

### Rút tiền (pull-payment)

Contract không đẩy ETH trực tiếp trong luồng nghiệp vụ. Mọi khoản đến hạn được cộng vào `pendingWithdrawals(address)`; người nhận tự gọi `withdraw()` để rút. Có `nonReentrant` + checks-effects-interactions.

### Tạm dừng khẩn cấp (Pausable)

`pause()`/`unpause()` (chỉ owner) chặn các hành động **tạo rủi ro tài chính mới** (`createOrder`, `assignShipper`, `acceptAssignment`, `markDelivered`, `raiseDispute`, `submitEvidence`). Có chủ đích **không khóa** `withdraw`, `claimTimeout`, `claimDisputeTimeout`, `resolveDispute`, `confirmDelivery` — người dùng luôn rút được tiền đã thuộc về họ kể cả khi contract đang pause.

## Bảo mật & quản trị

- Quyền quản trị (`setPlatformFeeRate`, `resolveDispute`, `pause`/`unpause`) nằm dưới `owner()` của `Ownable`. **Trong production, `owner()` phải là một địa chỉ đã qua Multisig (Gnosis Safe) hoặc `TimelockController`**, không được là một EOA đơn lẻ — xem `scripts/deploy-governance.js`. Bản deploy Sepolia hiện tại (`0x8157...`) **vẫn dùng EOA đơn**, chưa gắn timelock/multisig.
- Đã chạy Slither `0.11.6`: 0 High/Critical, 3 Medium (`incorrect-equality` trên so sánh enum — false positive), 8 Low (`timestamp`, chấp nhận được vì cửa sổ tính bằng giờ), 1 Informational (`low-level-calls` trong `withdraw`, đúng pattern pull-payment). Chi tiết: `notebook/slither/analysis.md`.
- **`.env`/`.env.example` không bao giờ được chứa private key hoặc API key thật** — chỉ dùng placeholder dạng `0xYOUR_PRIVATE_KEY_HERE`. `.env` thật đã nằm trong `.gitignore` và không được commit. Nếu một giá trị thật từng lọt vào `.env.example`/git history, phải coi ví đó là compromised, rút hết ETH và tạo ví mới ngay — không sửa lại giá trị rồi coi như xong, vì lịch sử git vẫn giữ giá trị cũ.

## Cài đặt

Yêu cầu: Node.js, npm.

```bash
npm install
cd frontend && npm install
```

## Lệnh thường dùng

```bash
npm run compile              # compile contract
npm test                     # chạy toàn bộ test (DeliveryContract_test.js + BaselineEquivalence_test.js)
npm run test:contract        # chỉ chạy DeliveryContract_test.js
npm run coverage             # solidity-coverage (LƯU Ý: ghi đè artifacts/, luôn `npm run compile` lại
                              #   trước khi deploy/đo gas sau khi chạy lệnh này)
npm run coverage:summary
npm run measure:gas          # so sánh gas baseline vs optimized -> gas-final.json/csv (dùng hardhat.measure.config.js)
npm run measure:performance
```

Slither (yêu cầu `pip install slither-analyzer`):

```bash
slither . --compile-force-framework hardhat --filter-paths "node_modules|frontend|ignition|artifacts|cache"
```

Đo latency Sepolia có kiểm soát (n mẫu, delay ngẫu nhiên `[MIN_DELAY_SEC, MAX_DELAY_SEC]`, **tốn Sepolia ETH thật**):

```bash
# pilot 2 tx trước khi chạy thật
NUM_TX=2 MIN_DELAY_SEC=5 MAX_DELAY_SEC=10 npx hardhat run scripts/measure-sepolia-latency.js --network sepolia

# chạy chính thức
NUM_TX=30 MIN_DELAY_SEC=60 MAX_DELAY_SEC=600 npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
```

Yêu cầu `.env` có `SEPOLIA_RPC_URL` và `SEPOLIA_PRIVATE_KEY` của một ví testnet đủ ETH (script tự kiểm tra số dư trước khi chạy).

RQ3 — tái tạo lifecycle + kiểm tra toàn vẹn evidence chỉ từ on-chain data (chạy local, không tốn phí, không cần mạng thật):

```bash
npx hardhat run scripts/rq3-reconstruct.js
```

Chạy frontend:

```bash
cd frontend && npm run dev
```

## Kết quả đã kiểm chứng

Toàn bộ số liệu dưới đây được xác minh qua terminal thực tế, chi tiết và file gốc nằm trong `notebook/`:

| Hạng mục | Kết quả | Chi tiết |
|---|---|---|
| Test tự động | 60 passing (50 contract chính + 10 baseline-equivalence) | `test/`, `notebook/FREEZE_SNAPSHOT.md` |
| Coverage | Statements 100% · Branches 95.71% · Functions 100% · Lines 100% | `notebook/FREEZE_SNAPSHOT.md` (số liệu cũ hơn trong `notebook/coverage/` chưa cập nhật, xem ghi chú trong manifest) |
| Static security (Slither) | 0 High/Critical, 12 cảnh báo còn lại đều đã phân loại | `notebook/slither/` |
| Baseline functional equivalence | PASS, 10/10 kịch bản | `test/BaselineEquivalence_test.js` |
| Gas benchmark (baseline vs optimized) | −18.9% đến −43.2% ở hầu hết hàm ghi trạng thái | `gas-final.json`, `gas-final.csv`, `notebook/gas/gas-report.md` |
| Sepolia latency (n=30, decorrelated) | mean 13.70s, median 12.14s, SD 7.15s, 0 tx cùng/liền block | `notebook/latency/sepolia-30-controlled/` |
| RQ3 (reconstruction & evidence integrity) | PASS, xác định rõ field nào YES/PARTIAL/NO tái tạo được từ chain | `notebook/rq3/` |

Xem báo cáo tổng hợp cuối cùng: **[`notebook/FINAL_ARTIFACT_MANIFEST.md`](notebook/FINAL_ARTIFACT_MANIFEST.md)**.

## Deploy

```bash
# qua Ignition
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network <network>

# qua script trực tiếp (dùng cho bản deploy final)
npx hardhat run scripts/deploy.js --network <network>
```

Network cấu hình trong `hardhat.config.js`:

| Network | Ghi chú |
|---|---|
| `hardhat` | in-process, `allowUnlimitedContractSize: true` — **chỉ để test/đo gas local**, không suy ra baseline deploy được lên Sepolia/mainnet (EIP-170 vẫn áp dụng ở đó) |
| `localNode` | trỏ tới node ngoài (`npx hardhat node` hoặc `anvil`) tại `127.0.0.1:8545`, chainId `31337` |
| `sepolia` | dùng `SEPOLIA_RPC_URL`/`SEPOLIA_PRIVATE_KEY` |
| `optimismSepolia`, `baseSepolia` | tương tự, biến môi trường riêng |

Sau khi deploy lên mạng thật, luôn set `CONTRACT_ADDRESS`/`PERF_CONTRACT_ADDRESS`/`LATENCY_CONTRACT_ADDRESS` tường minh cho các script đo lường — **không** để chúng tự đọc từ `ignition/deployments/chain-11155111/` (thư mục đó có thể trỏ một địa chỉ deploy cũ, không phải bản final).

## Frontend

Mặc định kết nối local chainId `31337`, contract address:

```
0x5FbDB2315678afecb367f032d93F642f64180aa3
```

Nếu deploy ra địa chỉ khác, cập nhật `contractAddress` trong `frontend/src/hooks/useDeliveryContract.ts`.

## Tài liệu chi tiết

Toàn bộ hồ sơ nghiên cứu (test, coverage, Slither, gas, latency, RQ3, notebook tổng hợp) nằm trong [`notebook/`](notebook/README.md), mục lục và hướng dẫn chạy lại từng phần theo đúng thứ tự nằm trong `notebook/README.md`.
