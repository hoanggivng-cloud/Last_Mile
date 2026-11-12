# DeliveryContract — FREEZE SNAPSHOT

**Trạng thái: SYSTEM READY TO FREEZE — xác nhận bởi tác giả nghiên cứu ngày 29/08/2026.**

Kể từ mốc này, `contracts/DeliveryContract.sol` **không thay đổi business logic/protocol** nữa trừ khi phát hiện BLOCKER/security bug nghiêm trọng. Mọi thí nghiệm gas/latency tiếp theo phải chạy trên đúng contract mô tả trong snapshot này.

Xem audit đầy đủ (rationale, function matrix, phân tích từng issue) trong lịch sử phiên làm việc dẫn tới snapshot này. File này chỉ chứa các con số/định danh đã khóa.

> **Cập nhật 06/11/2026 — phạm vi: v1.** Snapshot này khóa phiên bản **v1** (tag `deliveryescrow-final-protocol-v1` / `deliveryescrow-final-evaluation-v1`). Sau đó protocol đã được mở lại có chủ đích để sửa bốn lỗi của v1, tạo ra **v1.1** (nhánh `v1.1`, Sepolia `0x3188d803…E9B7`, bytecode 13,829 byte, keccak `0x13c137b8…08fb6`, thêm `cancelOrder()` và các hằng số `EVIDENCE_WINDOW`, `ACCEPT_TIMEOUT`, `DELIVERY_TIMEOUT`, `MIN_ORDER_AMOUNT`). Danh sách hàm, tham số và số liệu dưới đây **không** mô tả mã nguồn hiện hành. Đối chiếu: [`COMPARISON_v1_v1.1.md`](COMPARISON_v1_v1.1.md).

---

## Source revision v1 (lúc snapshot chưa có tag — nay là tag `deliveryescrow-final-protocol-v1`, commit `01c12885`; bytecode fingerprint vẫn là định danh on-chain)

Lưu ý: hash dưới đây tính trên toàn bộ deployed bytecode, gồm cả phần metadata CBOR mà solc gắn vào cuối. Phần này đổi khi mã nguồn đổi dù chỉ chú thích hay ký tự xuống dòng, nên một bản build khác của cùng mã v1 có thể cho hash khác (ví dụ `0xac295630…` trong `rq3/scenario-metadata.json`). Mã thực thi (bỏ metadata) của bản deploy và bản build từ tag là giống hệt nhau — xem `FINAL_ARTIFACT_MANIFEST.md` §8.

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

**50 passing** cho `test/DeliveryContract_test.js` (`npx hardhat test`, sau clean+compile sạch). Sau khi bổ sung `test/BaselineEquivalence_test.js` (10 test, EQ01–EQ10), toàn bộ suite là **60 passing** (xác nhận lại 17/09/2026).

## Coverage hiện tại

| Statements | Branches | Functions | Lines |
|---|---|---|---|
| 100% | 95.71% | 100% | 100% |

## Sepolia deployment (final)

| | |
|---|---|
| Address | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` |
| chainId | 11155111 |
| owner() | `0xd0f8B50505fb22092725a17706cA2B208e0b7F31` (tại thời điểm snapshot). **Cập nhật 29/09/2026:** chuyển sang `0x4a9487f6391A15fF884CC84d67D603B3b1a97f72` qua `transferOwnership` (tx `0x1f32ca96941ca17eacc829f1c470110c5ca2da7dd3715ba0848ec4225af5aaed`, block 11,808,412) do khóa cũ bị lộ. Chỉ đổi owner — bytecode/protocol không đổi. |
| paused() | `false` |
| totalOrders() | `0` (tại thời điểm snapshot — sẽ tăng khi bắt đầu thí nghiệm) |
| Snapshot lúc | 2026-08-28T18:25:20.267Z |

## Compiler settings (đã khóa)

`solc 0.8.28` · `optimizer.enabled=true, runs=200` · `viaIR=true` · `evmVersion="paris"`

## Open issues còn lại — KHÔNG phải blocker, KHÔNG làm thay đổi protocol

- **#4 (tooling)**: `npx hardhat coverage` ghi đè `artifacts/` bằng bytecode đã instrument, không tự phục hồi. Luôn `npx hardhat compile` tường minh ngay trước bất kỳ lệnh deploy nào sau khi chạy coverage.
- **#5 (process)**: `ignition/deployments/chain-11155111/deployed_addresses.json` trỏ địa chỉ cũ (`0xf200...`, bytecode cũ 11,074 byte), không phải địa chỉ final (`0x8157...`) — bản ghi deploy final nằm dưới deployment-id riêng `ignition/deployments/final-sepolia-20260829/` (journal Ignition, tx `0xa951d5c2…`, block 11,586,277). Hậu quả thực tế: lần chạy lại latency ngày 16/09/2026 đã đo nhầm trên `0xf200...` (đã tách sang `notebook/latency/sepolia-30-old-contract-0xf200-20260916/`, dữ liệu chính thức được khôi phục — xem `FINAL_ARTIFACT_MANIFEST.md` §7). Luôn set địa chỉ contract tường minh (`CONTRACT_ADDRESS`/`PERF_CONTRACT_ADDRESS`) cho các script đo lường, không để tự động đọc từ file Ignition.
- **#6 (optional)**: `withdraw()` không emit event.
- **#7 (optional)**: đơn hàng cực nhỏ có thể khiến `disputeBond` làm tròn về 0 — không xảy ra ở quy mô thí nghiệm thực tế.
- **#8 (optional)**: `assignShipper` không cấm `shipper == seller` — không phải lỗ hổng, có thể là hành vi hợp lệ.
- **#9 (optional)**: `scripts/simulate.js` có lỗi cú pháp, không chạy được, không được npm script nào tham chiếu — file mồ côi ngoài phạm vi final protocol.
