# Hướng dẫn phát triển DeliveryEscrow

[Tổng quan dự án](../README.md) · [Frontend](frontend/README.md) · [Hồ sơ đánh giá](notebook/README.md)

## Paper reproduction map (SCI-2027 manuscript)

Evaluated contract: `contracts/DeliveryContract.sol` (v1.1), deployed on Sepolia at
`0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7`.
Pre-revision contract (v1): `contracts/legacy/` — used only by `test/V1Reproduction_test.js`.
Release tag for the paper: `deliveryescrow-paper-evaluation-r3`.

| Paper item | Evidence in this repository |
|---|---|
| Table 4 – Hardhat tests (50 + 28 + 12, plus 6 v1 reproductions) | `results/tests-v1.1/hardhat-tests.json`, `results/test-logs/hardhat-test.log` |
| Table 4 – coverage | `results/coverage-v1.1/coverage-summary.json` |
| Table 4 – Foundry invariants and fuzz (Forge 1.5.1) | `results/test-logs/foundry-invariant.log`, `results/test-logs/foundry-fuzz.log` |
| Table 4 – injected faults | `results/mutants-v1.1/` |
| Table 4 – Slither | `results/slither-v1.1/slither-main-report.json` |
| Table 5 – gas | `results/gas-v1.1/gas-final.json`, `results/gas-v1.1/cancelOrder-gas.txt`, `scripts/measure-gas.js` |
| Sect. 5.2 – Sepolia latency | `results/sepolia-v1.1/sepolia-latency-30.csv`, `sepolia-latency-stats.json` |
| Excluded Sepolia runs | `results/sepolia-pilot-interrupted/`, `results/sepolia-aborted-attempt-20261111/` |
| Sect. 6 – ownership transfer | `results/sepolia-v1.1/ownership-transfer.json` |
| Sect. 5.3 – RQ3 reconstruction | `results/rq3-v1.1/`, `scripts/rq3-reconstruct.js` |

Runtime bytecode size (compiled with the settings in `hardhat.config.js`):
DeliveryContract 13,829 bytes; DeliveryContractBaseline 35,205 bytes (exceeds EIP-170,
so the baseline runs only on the local Hardhat network with `allowUnlimitedContractSize`).

Chạy các lệnh dưới đây tại thư mục `last-mile-smart-contract/`.

## Cài đặt và kiểm thử

Yêu cầu Node.js 22.12+ và npm. Foundry chỉ cần khi chạy bộ fuzz/invariant.

```sh
npm ci
npm run compile
npm test
```

| Lệnh | Mục đích |
|---|---|
| `npm run test:contract` | Chỉ chạy test hợp đồng chính |
| `npx hardhat test test/DeliveryContract_v11_test.js` | Chỉ chạy test hồi quy v1.1: hủy đơn, cửa sổ bằng chứng, tạm dừng, biên thời gian, thứ tự quyết toán |
| `npx hardhat test test/V1Reproduction_test.js` | Tái hiện bốn lỗi trên mã nguồn v1 trong `contracts/legacy/` |
| `bash scripts/run-mutants.sh` | Mutation testing: áp từng mutant trong `test/mutants/`, chạy `forge test`, ghi `results/mutants-v1.1/` |
| `RQ3_OUT_DIR=results/rq3-v1.1 npx hardhat run scripts/rq3-reconstruct.js` | Chạy RQ3 mà không ghi đè `notebook/rq3/` (thư mục đích cần có sẵn hai file evidence) |
| `npm run coverage` | Đo độ phủ Solidity |
| `npm run coverage:summary` | Tóm tắt báo cáo coverage |
| `npm run measure:gas` | So sánh gas baseline và bản tối ưu, ghi đè `gas-data.json` và `gas-final.json/csv` |
| `npx hardhat run scripts/rq3-reconstruct.js` | Tái tạo vòng đời đơn và kiểm tra toàn vẹn bằng chứng trên mạng local |
| `python scripts/figures/build_all.py` | Dựng Hình 1–4 vào `docs/figures/` và kiểm tra chồng chữ/độ đọc được; yêu cầu công cụ xem [`scripts/figures/README.md`](scripts/figures/README.md) |
| `powershell -File scripts/run-sepolia-latency-keepawake.ps1` | Đo 30 mẫu `createOrder()` trên Sepolia, giữ máy thức; cần `SEPOLIA_BUYER_PRIVATE_KEY` trong `.env` và tốn ETH Sepolia |
| `npx hardhat run scripts/audit-sepolia-latency.js --network sepolia` rồi `node scripts/finalize-sepolia-latency-stats.js` | Đối chiếu CSV với sự kiện on-chain (chỉ đọc; cần `LATENCY_OUT_DIR`, `FROM_BLOCK`, `DEPLOY_NONCE`), rồi ghi `sepolia-latency-stats.json` chính thức khi các kiểm tra đạt |

Coverage thay đổi artifacts biên dịch; chạy `npm run compile` lại trước khi triển khai. Baseline vượt giới hạn kích thước EIP-170, chỉ dùng để kiểm thử và đo gas local. `npm run measure:gas` ghi đè số liệu gas v1 đã lưu; sao lưu các file đó trước nếu cần giữ.

Bộ Foundry dùng cấu hình trong [`foundry.toml`](foundry.toml):

```sh
forge test --match-contract DeliveryContractFuzzTest -vv
forge test --match-contract DeliveryContractInvariantTest -vv
```

Bộ invariant kiểm tra 7 bất biến, trong đó INV7 yêu cầu mọi đơn chưa kết thúc đều thoát được về trạng thái kết thúc sau khi hết thời hạn, kể cả khi hợp đồng đang tạm dừng.

## Chạy demo local

Terminal 1:

```sh
npx hardhat node
```

Terminal 2:

```sh
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network localNode
cd frontend
npm ci
npm run dev
```

Thêm mạng MetaMask với RPC `http://127.0.0.1:8545`, chain ID `31337`, ký hiệu `ETH`; import tài khoản thử nghiệm do node cung cấp. Dùng các ví khác nhau cho Buyer, Seller và Shipper; ví triển khai là Owner.

Mặc định frontend dùng Hardhat Local (chainId `31337`) và địa chỉ `0x5FbDB2315678afecb367f032d93F642f64180aa3`, tương ứng lần triển khai đầu tiên từ tài khoản mặc định trên node mới. Đặt `VITE_NETWORK=sepolia` (tùy chọn `VITE_SEPOLIA_RPC_URL`) để dùng Sepolia (chainId `11155111`) và bản v1.1 tại `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7`. Nếu địa chỉ triển khai khác, cập nhật `LOCAL_CONTRACT_ADDRESS` hoặc `SEPOLIA_V11_CONTRACT_ADDRESS` trong [`frontend/src/hooks/useDeliveryContract.ts`](frontend/src/hooks/useDeliveryContract.ts). Xem [README frontend](frontend/README.md) để biết chức năng và giới hạn giao diện.

> **Lưu ý v1.1:** ABI trong `useDeliveryContract.ts` đã được cập nhật theo v1.1 (struct `Order` có `assignedAt` ngay sau `status`, có hàm `cancelOrder`). Hook đã có hàm `cancelOrder()` nhưng giao diện chưa có nút gọi nó.

## Triển khai Sepolia

Tạo `.env` với hai biến sau; không commit khóa ví:

```dotenv
SEPOLIA_RPC_URL=YOUR_RPC_URL
SEPOLIA_PRIVATE_KEY=YOUR_TEST_WALLET_PRIVATE_KEY
```

`ETHERSCAN_API_KEY` chỉ dùng cho bước verify mã nguồn trên Etherscan; compile, test, coverage, Foundry, Slither, gas benchmark và RQ3 chạy local không cần API key hay RPC bên ngoài.

Biên dịch rồi triển khai với deployment ID riêng:

```sh
npm run compile
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network sepolia --deployment-id sepolia-new
```

Theo [hồ sơ triển khai đã lưu](notebook/FREEZE_SNAPSHOT.md), bản Sepolia final là `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638`, chain ID `11155111`; bản ghi nằm tại [`ignition/deployments/final-sepolia-20260829/`](ignition/deployments/final-sepolia-20260829/). Thư mục `chain-11155111` chứa bản cũ. Địa chỉ này chạy mã nguồn **v1**, không phải mã nguồn hiện tại. Bản **v1.1** được deploy tại `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7` (block 12,053,971), bản ghi ở [`ignition/deployments/sepolia-v1_1/`](ignition/deployments/sepolia-v1_1/). Frontend cấu hình Hardhat Local (31337) và Sepolia v1.1.

## Key rotation

Ví `0xd0f8B50505fb22092725a17706cA2B208e0b7F31`, có khóa riêng xuất hiện trong commit lịch sử `01c12885` (`.env.example`), đã **ngừng sử dụng**. Quyền owner của contract Sepolia `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7` được chuyển sang `0xd2c444e8E0DcC0d620a1d8245D4d357Fda6D5978` bằng `transferOwnership` trong tx `0xcc8229a29849ccdd0de9af39fbd74d919ae6e41b7c5cd4f63813ab3c230c060c`; số ETH Sepolia còn lại của ví cũ được chuyển sang ví owner mới trong tx `0xac2564c5bcffad40e7c2bdb3405730edcbf21e287e7174475965ddbc1476c13a`. Lịch sử git được giữ nguyên (không viết lại), nên khóa cũ vẫn xem được trong commit đó và phải coi là đã bị lộ. Repository không chứa khóa riêng hiện hành; khóa nằm trong `.env` cục bộ (đã được `.gitignore` loại trừ). Chi tiết: [`results/sepolia-v1.1/ownership-transfer.json`](results/sepolia-v1.1/ownership-transfer.json), [`results/sepolia-v1.1/retired-wallet-sweep.json`](results/sepolia-v1.1/retired-wallet-sweep.json).

## Phiên bản

| Phiên bản | Mã nguồn | Ghi chú |
|---|---|---|
| v1 | Bản sao mã nguồn trong [`contracts/legacy/`](contracts/legacy/), tag `deliveryescrow-final-evaluation-v1` | Bản đã triển khai Sepolia và dùng cho mọi số liệu trong mục kết quả v1 bên dưới |
| v1.1 | Thư mục `contracts/` hiện tại, tag `deliveryescrow-paper-evaluation-r3` | Sửa bốn lỗi của v1 (xem dưới) |

Bản sao mã nguồn v1 nằm ở [`contracts/legacy/`](contracts/legacy/) (chỉ đổi tên contract thành `DeliveryContractV1`, `DeliveryContractBaselineV1`), dùng bởi [`test/V1Reproduction_test.js`](test/V1Reproduction_test.js) để chứng minh bốn lỗi tồn tại trên v1. Thư mục này không được deploy và bị loại khỏi coverage và Slither.

Thay đổi của v1.1 so với v1:

- **Tạm dừng công bằng:** `pause()` chỉ chặn `createOrder()` và `assignShipper()`. Trước đây pause chặn `raiseDispute()` trong khi thời hạn 48 giờ vẫn chạy, nên Buyer có thể mất quyền khiếu nại.
- **Cửa sổ bằng chứng:** `resolveDispute()` chỉ gọi được từ giờ thứ 24 đến giờ thứ 72 sau khi mở tranh chấp; `submitEvidence()` mở đến hết giờ thứ 72, kể cả khi tạm dừng.
- **Hủy đơn chưa giao:** thêm `cancelOrder()` cho `CREATED`, `ASSIGNED` (sau 24 giờ) và `IN_TRANSIT` (sau 7 ngày). Trước đây ba trạng thái này không có lối thoát, tiền có thể bị khóa vĩnh viễn.
- **Giá trị đơn tối thiểu:** `MIN_ORDER_AMOUNT = 10.000 wei`, để cọc tranh chấp không bằng 0.
- **Khác:** vô hiệu `renounceOwnership()`, cố định `pragma solidity 0.8.28`, thêm `assignedAt` vào struct `Order`.

Kết quả đánh giá v1.1 (test, coverage và mutation sinh ngày 06/11/2026; RQ3 ngày 03/11/2026; latency Sepolia ngày 12/11/2026); dữ liệu và cách chạy nằm trong [`results/`](results/README.md):

| Hạng mục | Kết quả |
|---|---|
| Hardhat | 96 test đạt: 78 functional (50 hợp đồng chính, 28 hồi quy v1.1), 12 tương đương baseline, 6 tái hiện lỗi v1 |
| Foundry | 3 fuzz và 7 invariant đạt |
| Coverage hợp đồng chính | Lines 135/135 (100%); Statements 94/94; Functions 28/28; Branches 153/154 (99.35%) |
| Mutation | 8/8 mutant bị bắt: 6 mutant phá INV1–INV6, 2 mutant gỡ guard mới |
| Slither | 15 finding chạm hợp đồng chính: 4 Medium, 10 Low, 1 Informational; 0 High/Critical |
| Gas | 9/11 hàm vẫn giảm 19.2%–42.1%; chênh lệch so với v1 dưới khoảng 2.300 gas mỗi hàm |
| RQ3 | Ma trận 153 dòng (thêm kịch bản E hủy đơn); 96 dòng A–D giữ nguyên so với v1; kiểm tra toàn vẹn bằng chứng đạt |
| Kích thước | Bản tối ưu 13.829 byte, dưới giới hạn EIP-170; baseline 35.205 byte |
| Sepolia latency | 30/30 giao dịch `createOrder()` thành công trong một phiên liên tục (12/11/2026, ví buyer mới, 1 confirmation, nghỉ ngẫu nhiên 60–600 s); mean 15.375 s, median 12.137 s, SD 11.403 s, min 5.120 s, max 63.302 s, P95 32.630 s; audit on-chain đạt |

Trạng thái các hạng mục còn lại của v1.1 (12/11/2026): đã deploy Sepolia và cập nhật ABI frontend; latency Sepolia đã đo đủ 30/30 giao dịch (số liệu ở bảng trên và trong [`results/sepolia-v1.1/`](results/sepolia-v1.1/); hai tập đo cũ bị gián đoạn được giữ riêng, có nhãn, ở `results/sepolia-pilot-interrupted/` và `results/sepolia-aborted-attempt-20261111/` và không dùng); quyền owner của `0x3188…E9B7` đã chuyển khỏi ví bị lộ khóa (xem mục Key rotation); chưa phân loại từng finding Slither của lần chạy v1.1 (15 finding). Bảng đối chiếu v1 và v1.1: [`notebook/COMPARISON_v1_v1.1.md`](notebook/COMPARISON_v1_v1.1.md).

## Kết quả đánh giá đã lưu (v1)

Đây là số liệu từ hồ sơ trong repository cho bản v1, không phải kết quả chạy mới.

| Hạng mục | Kết quả | Nguồn |
|---|---|---|
| Hardhat | 60 test đạt: 50 hợp đồng chính, 10 tương đương baseline | [Test report](notebook/tests/test-results.md) |
| Coverage hợp đồng chính | Statements/Functions/Lines 100%; Branches 95.71% | [Coverage report](notebook/coverage/coverage-results.md) |
| Slither, lần chạy 05/10/2026 | 14 finding liên quan hợp đồng chính: 4 Medium, 8 Low, 2 Informational; 0 High/Critical | [Phân loại finding](notebook/slither/rerun-20261005/TRIAGE.md) |
| Gas | 9/11 hàm ghi trạng thái giảm 18.9%–43.2%; `createOrder` +0.32%, `withdraw` không đổi | [Gas report](notebook/gas/gas-report.md) |
| Sepolia latency | 30/30 giao dịch thành công; mean 13.696 giây, P95 26.31 giây | [Dữ liệu chính thức](notebook/latency/sepolia-30-controlled/) |
| RQ3 | Tái tạo vòng đời và kiểm tra toàn vẹn bằng chứng đạt | [Artifacts RQ3](notebook/rq3/) |

Latency là thời gian từ gửi giao dịch đến nhận receipt trên Sepolia, không phải thời gian thực thi riêng của contract. Hướng dẫn đo lại và danh sách artifacts nằm trong [`notebook/`](notebook/README.md).
