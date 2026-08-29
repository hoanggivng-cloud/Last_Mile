# DeliveryContract — FREEZE SNAPSHOT

**Trạng thái: SYSTEM READY TO FREEZE — xác nhận bởi tác giả nghiên cứu ngày 29/08/2026.**

Kể từ mốc này, `contracts/DeliveryContract.sol` **không thay đổi business logic/protocol** nữa trừ khi phát hiện BLOCKER/security bug nghiêm trọng. Mọi thí nghiệm gas/latency tiếp theo phải chạy trên đúng contract mô tả trong snapshot này.

Xem audit đầy đủ (rationale, function matrix, phân tích từng issue) trong lịch sử phiên làm việc dẫn tới snapshot này. File này chỉ chứa các con số/định danh đã khóa.

---

## Current source revision (không có git — dùng bytecode fingerprint làm định danh chính xác)

| | |
|---|---|
| `keccak256(deployedBytecode)` | `0xce9de5a10372263e7e7953293a51f775a30d31abb76709eebf298813df5cfb63` |
| Deployed bytecode size | 12,506 bytes (EIP-170 limit 24,576 — 51%, an toàn) |
| Xác minh | `eth_getCode` on-chain khớp **chính xác** phần logic thực thi với artifact build sạch cục bộ (đã loại trừ nhiễu do `hardhat coverage` ghi đè `artifacts/`) |
| File contract | `contracts/DeliveryContract.sol` (372 dòng) |

## Contract functions (đã khóa interface)

`pause() · unpause() · createOrder(address,string) · assignShipper(uint256,address) · acceptAssignment(uint256) · markDelivered(uint256,string) · confirmDelivery(uint256) · claimTimeout(uint256) · raiseDispute(uint256,string) payable · disputeBond(uint256) view · submitEvidence(uint256,string) · resolveDispute(uint256,bool) · claimDisputeTimeout(uint256) · withdraw() · getOrder(uint256) view · getOrderStatus(uint256) view · canClaimTimeout(uint256) view · canClaimDisputeTimeout(uint256) view · totalOrders() view · setPlatformFeeRate(uint256) · receive() [always revert]`

State machine: `CREATED→ASSIGNED→IN_TRANSIT→DELIVERED→{COMPLETED|CANCELLED|DISPUTED}→DISPUTED→{COMPLETED|CANCELLED|SPLIT}`. `CONFIRMED(4)` không bao giờ đạt được (đã ghi NatSpec, có chủ đích giữ nguyên để không lệch số thứ tự trạng thái so với bản đã deploy).

## Protocol parameters (đã khóa)

| Tham số | Giá trị |
|---|---|
| `CONFIRMATION_TIMEOUT` | 172,800s (48h) |
| `DISPUTE_TIMEOUT` | 259,200s (72h) |
| `MAX_PLATFORM_FEE` | 500 bps (5%) |
| `platformFeeRate` (tại thời điểm freeze) | 100 bps (1%) — biến, owner đổi được nhưng không hồi tố đơn cũ |
| `DISPUTE_BOND_BPS` | 1000 bps (10% trên `Order.amount`) |
| Governance | `Ownable` đơn (EOA) — chưa gắn Timelock/Multisig cho địa chỉ final này |

## Test result hiện tại

**50 passing** (`npx hardhat test`, sau clean+compile sạch)

## Coverage hiện tại

| Statements | Branches | Functions | Lines |
|---|---|---|---|
| 100% | 95.71% | 100% | 100% |

## Sepolia deployment (final)

| | |
|---|---|
| Address | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` |
| chainId | 11155111 |
| owner() | `0xd0f8B50505fb22092725a17706cA2B208e0b7F31` |
| paused() | `false` |
| totalOrders() | `0` (tại thời điểm snapshot — sẽ tăng khi bắt đầu thí nghiệm) |
| Snapshot lúc | 2026-08-28T18:25:20.267Z |

## Compiler settings (đã khóa)

`solc 0.8.28` · `optimizer.enabled=true, runs=200` · `viaIR=true` · `evmVersion="paris"`

## Open issues còn lại — KHÔNG phải blocker, KHÔNG làm thay đổi protocol

- **#4 (tooling)**: `npx hardhat coverage` ghi đè `artifacts/` bằng bytecode đã instrument, không tự phục hồi. Luôn `npx hardhat compile` tường minh ngay trước bất kỳ lệnh deploy nào sau khi chạy coverage.
- **#5 (process)**: `ignition/deployments/chain-11155111/deployed_addresses.json` trỏ địa chỉ cũ (`0xf200...`), không phải địa chỉ final (`0x8157...`) vì deploy dùng `scripts/deploy.js` (factory.deploy trực tiếp), không qua Ignition. Luôn set địa chỉ contract tường minh (`CONTRACT_ADDRESS`/`PERF_CONTRACT_ADDRESS`) cho các script đo lường, không để tự động đọc từ file Ignition.
- **#6 (optional)**: `withdraw()` không emit event.
- **#7 (optional)**: đơn hàng cực nhỏ có thể khiến `disputeBond` làm tròn về 0 — không xảy ra ở quy mô thí nghiệm thực tế.
- **#8 (optional)**: `assignShipper` không cấm `shipper == seller` — không phải lỗ hổng, có thể là hành vi hợp lệ.
- **#9 (optional)**: `scripts/simulate.js` có lỗi cú pháp, không chạy được, không được npm script nào tham chiếu — file mồ côi ngoài phạm vi final protocol.
