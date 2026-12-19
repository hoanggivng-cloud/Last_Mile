# Kết quả đánh giá v1 và v1.1

Số liệu trong thư mục này được chạy ngày 03/11/2026 trên máy local. Bản v1 là mã nguồn trong [`contracts/legacy/`](../contracts/legacy/) và tag `deliveryescrow-final-evaluation-v1`; bản v1.1 là tag `deliveryescrow-paper-evaluation-r3`. Hồ sơ v1 gốc trong [`notebook/`](../notebook/README.md) không bị ghi đè.

| Thư mục | Nội dung |
|---|---|
| `gas-v1/` | Số đo gas v1, sao từ `gas-data.json` và `gas-final.*` đã lưu ở gốc dự án |
| `gas-v1.1/` | Số đo gas v1.1 bằng `npm run measure:gas`; `cancelOrder-gas.txt` đo bằng `scripts/measure-cancel-gas.js` |
| `slither-v1/`, `slither-v1.1/` | Slither 0.11.6, cùng một lệnh cho cả hai bản (xem dưới) |
| `mutants-v1.1/` | Kết quả `scripts/run-mutants.sh`: `summary.csv` và log `forge test` của từng mutant |
| `rq3-v1.1/` | `scripts/rq3-reconstruct.js` chạy trên v1.1 với `RQ3_OUT_DIR=results/rq3-v1.1` |
| `sepolia-v1.1/` | Latency `createOrder` trên Sepolia (bản chính thức, 30/30, đã audit), chuyển quyền owner, nạp ví buyer (xem mục Sepolia) |
| `sepolia-pilot-interrupted/` | Đợt đo thử 25 mẫu bị gián đoạn (ví đã lộ khóa); giữ nguyên để minh bạch, không dùng |
| `sepolia-aborted-attempt-20261111/` | Lần chạy đầu của đợt đo chính thức, dừng ở 9/30 do tiến trình bị kill; giữ nguyên, không dùng |

## Gas

Đo trên Hardhat Network local (solc 0.8.28, optimizer 200, `viaIR`, EVM `paris`), một lần gọi mỗi hàm trong cùng lifecycle. `cancelOrder` được đo ở cả ba trạng thái nó chấp nhận; bản `CREATED` đắt hơn vì là lần đầu ghi `pendingWithdrawals[buyer]` từ 0 sang khác 0.

| Hàm | Baseline | Optimized | Giảm (gas) | Giảm (%) | v1 giảm (%) |
|---|---:|---:|---:|---:|---:|
| `createOrder` | 260,883 | 261,744 | -861 | -0.33% | -0.32% |
| `assignShipper` | 116,442 | 77,005 | 39,437 | 33.87% | 33.82% |
| `acceptAssignment` | 94,843 | 55,451 | 39,392 | 41.53% | 40.58% |
| `markDelivered` | 138,546 | 103,661 | 34,885 | 25.18% | 24.76% |
| `confirmDelivery` | 99,610 | 62,310 | 37,300 | 37.45% | 37.43% |
| `claimTimeout` | 101,579 | 64,271 | 37,308 | 36.73% | 36.70% |
| `raiseDispute` | 158,995 | 128,451 | 30,544 | 19.21% | 18.92% |
| `submitEvidence` | 94,306 | 54,655 | 39,651 | 42.05% | 43.18% |
| `resolveDispute` | 91,887 | 58,469 | 33,418 | 36.37% | 38.42% |
| `claimDisputeTimeout` | 111,556 | 78,476 | 33,080 | 29.65% | 29.62% |
| `withdraw` | 30,994 | 30,994 | 0 | 0.00% | 0.00% |
| `cancelOrder` (CREATED) | 118,207 | 76,805 | 41,402 | 35.02% | — |
| `cancelOrder` (ASSIGNED, sau 24 giờ) | 84,247 | 42,534 | 41,713 | 49.51% | — |
| `cancelOrder` (IN_TRANSIT, sau 7 ngày) | 84,449 | 44,642 | 39,807 | 47.14% | — |

Tổng gas luồng happy path `createOrder → assignShipper → acceptAssignment → markDelivered → confirmDelivery → withdraw` (Shipper rút tiền):

| Luồng | Baseline | Optimized | Giảm |
|---|---:|---:|---:|
| v1.1, gồm `withdraw` | 741,318 | 591,165 | 150,153 (20.25%) |
| v1.1, không `withdraw` | 710,324 | 560,171 | 150,153 (21.14%) |
| v1, gồm `withdraw` | 744,874 | 595,064 | 149,810 (20.11%) |

Số gas này chỉ có ý nghĩa trên lịch gas của Hardhat Network. Trên Sepolia hiện tại cùng một lời gọi tốn nhiều gas hơn hẳn (xem mục Sepolia), nên không so trực tiếp gas local với gas on-chain.

## Slither

Lệnh chạy trong thư mục `last-mile-smart-contract/` của từng bản (crytic-compile → Hardhat, solc 0.8.28, optimizer 200, `viaIR`, EVM `paris`):

```sh
slither . --compile-force-framework hardhat --filter-paths "DeliveryContractBaseline.sol|contracts/legacy|node_modules|frontend|ignition|artifacts|cache" --json slither-main-report.json
slither . --compile-force-framework hardhat --filter-paths "contracts/legacy|node_modules|frontend|ignition|artifacts|cache" --json slither-full-report.json
```

Đây là lệnh trong [TRIAGE 05/10/2026](../notebook/slither/rerun-20261005/TRIAGE.md), thêm `contracts/legacy` vào bộ lọc. Report được chạy trước khi có `contracts/mocks/`; khi chạy lại trên nhánh hiện tại cần thêm `|contracts/mocks` vào cả hai `--filter-paths` để có cùng phạm vi. Bản v1 không có thư mục này nên kết quả v1 trùng khớp hoàn toàn với report đã lưu (13/13 và 33/33 finding giống hệt về check, impact, confidence, description).

| Finding chạm `DeliveryContract.sol` | v1 | v1.1 |
|---|---:|---:|
| Medium `incorrect-equality` | 4 | 4 |
| Low `timestamp` | 8 | 10 |
| Informational `low-level-calls` | 1 | 1 |
| Informational `solc-version` | 1 | 0 |
| **Tổng** | **14** | **15** |
| Report main | 13 | 15 |
| Report full (mọi contract) | 33 | 43 |

**Vì sao v1 ra 13 nhưng bài ghi 14.** Report main ra 13 vì `--filter-paths` loại một finding nếu *bất kỳ* element nào nằm trong đường dẫn bị lọc. Finding `solc-version` của v1 gộp pragma `^0.8.19` của ba file `DeliveryContract.sol`, `DeliveryContractBaseline.sol` và `GovernanceImports.sol`; vì có element thuộc Baseline nên nó bị loại khỏi report main dù trỏ tới `DeliveryContract.sol#2`. Report full giữ finding này, nên số finding chạm tới `DeliveryContract.sol` là 13 + 1 = 14, đúng con số trong bài.

Ở v1.1, cả ba file dùng `pragma solidity 0.8.28` nên `solc-version` không còn; report main và tổng số finding chạm `DeliveryContract.sol` cùng là 15. Hai finding `timestamp` mới nằm ở `cancelOrder` và `resolveDispute`, là các mốc thời gian có chủ đích (24 giờ, 7 ngày, 72 giờ).

Phân bố 15 finding v1.1 (report main):

| Mức | Số | Detector (confidence) | Vị trí |
|---|---:|---|---|
| High | 0 | — | — |
| Medium | 4 | `incorrect-equality` (High) | `inStatus`, `raiseDispute`, `canClaimTimeout`, `canClaimDisputeTimeout` |
| Low | 10 | `timestamp` (Medium) | `assignShipper`, `confirmDelivery`, `claimTimeout`, `cancelOrder`, `raiseDispute`, `submitEvidence`, `resolveDispute`, `claimDisputeTimeout`, `canClaimTimeout`, `canClaimDisputeTimeout` |
| Informational | 1 | `low-level-calls` (High) | `withdraw` |

Bốn finding Medium giống hệt v1: so sánh giá trị enum trạng thái và `msg.value == requiredBond`, không phải so sánh số dư có thể bị thao túng. Chưa có phân loại từng finding (disposition) cho v1.1 như TRIAGE của v1.

## Sepolia

v1.1 được deploy tại `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7` (block 12,053,971, [`ignition/deployments/sepolia-v1_1/`](../ignition/deployments/sepolia-v1_1/)), bytecode keccak `0x13c137b8…08fb6`, khớp với build local.

Phép đo latency `createOrder` **chính thức** nằm trong [`sepolia-v1.1/`](sepolia-v1.1/): 30/30 giao dịch thành công, gửi tuần tự bằng một ví buyer mới `0xDC4669EdA620B4D69CDABAAA775d433843A396AA` (nonce 9–38), 1 confirmation, nghỉ ngẫu nhiên đều 60–600 s, phí lấy từ `getFeeData()` của RPC, máy giữ thức (`scripts/run-sepolia-latency-keepawake.ps1`), chạy liên tục từ 05:44:59Z đến 08:15:16Z ngày 12/11/2026. Thống kê chính thức ở [`sepolia-latency-stats.json`](sepolia-v1.1/sepolia-latency-stats.json) (kèm phương pháp): mean 15.375 s, median 12.137 s, SD tổng thể 11.403 s (SD mẫu 11.598 s), min 5.120 s, max 63.302 s, P95 32.630 s (nội suy tuyến tính giữa các thứ hạng, kiểu type 7). Mẫu đầu tiên (63.302 s) là outlier duy nhất (> mean + 3·SD). Gas mỗi `createOrder` 1,077,558–1,077,570. Cột `effectiveGasPrice` trong CSV vẫn ghi 0 nên không tính phí giao dịch từ tệp này.

Kiểm tra on-chain bằng `scripts/audit-sepolia-latency.js` ([`sepolia-latency-audit.json`](sepolia-v1.1/sepolia-latency-audit.json), đọc từ block 12113652, `DEPLOY_NONCE=8`): 30 dòng CSV khớp đúng 30 sự kiện `OrderCreated` của buyer, 0 trùng hash, 0 giao dịch bị loại, 0 nonce không giải thích được, mọi khoảng nghỉ nằm trong kế hoạch. `scripts/finalize-sepolia-latency-stats.js` chỉ ghi tệp chính thức khi các kiểm tra này đạt và đủ 30/30. (Lần chạy audit đầu dùng `FROM_BLOCK` lệch một block nên đếm thêm giao dịch cuối của lần chạy bị huỷ; đã chạy lại với block đúng.)

Hai tập dữ liệu trước **không dùng**: [`sepolia-pilot-interrupted/`](sepolia-pilot-interrupted/) (25 mẫu, gián đoạn 7,8 giờ, ví cũ) và [`sepolia-aborted-attempt-20261111/`](sepolia-aborted-attempt-20261111/) (9 mẫu, tiến trình bị kill). Cả hai giữ nguyên byte, kèm SHA-256 trong README của từng thư mục.

Ví deploy/buyer cũ `0xd0f8B505…` bị lộ khóa (khóa nằm trong `.env.example` ở commit `01c12885`, xoá ở `8d6b9b66`, vẫn còn trong lịch sử git). Quyền owner của `0x3188…E9B7` đã chuyển sang `0xd2c444e8E0DcC0d620a1d8245D4d357Fda6D5978` bằng `transferOwnership` (tx `0xcc8229a29849ccdd0de9af39fbd74d919ae6e41b7c5cd4f63813ab3c230c060c`, block 12,113,402; [`ownership-transfer.json`](sepolia-v1.1/ownership-transfer.json)). Ví cũ chỉ gửi đúng giao dịch này. Khóa cũ vẫn nằm trong lịch sử git công khai nên phải coi là bị lộ vĩnh viễn; ngoài khóa này, không có khóa nào khác trong working tree hay lịch sử.

Gas mỗi `createOrder` trên Sepolia gấp khoảng 4 lần v1 (271,939–271,951 ngày 28/08/2026), trong khi gas local gần như không đổi (261,605 → 261,744). Chênh lệch này đến từ phía mạng tại thời điểm đo, chưa được giải thích chi tiết, nên không so gas Sepolia giữa hai bản và không so gas local với gas on-chain. Chi tiết và bảng so sánh với v1: [`../notebook/COMPARISON_v1_v1.1.md`](../notebook/COMPARISON_v1_v1.1.md) §5.

## Mutation testing

Không tìm thấy mutant nào trong repository hoặc lịch sử git, nên 8 mutant trong [`test/mutants/`](../test/mutants/) được tạo mới: M1–M6 phá lần lượt INV1–INV6, M7–M8 gỡ guard mới của v1.1. Chạy bằng `bash scripts/run-mutants.sh`.

| Mutant | Lỗi cấy | Kết quả | Test bắt được |
|---|---|---|---|
| M1 | `claimTimeout` không đổi trạng thái (quyết toán lặp) | Bị bắt | INV1, INV2, INV4, INV7 |
| M2 | `assignShipper` bỏ `onlySeller` | Bị bắt | INV2 |
| M3 | `submitEvidence` bỏ `inStatus(DISPUTED)` | Bị bắt | INV2, INV3 |
| M4 | `claimDisputeTimeout` không hoàn cọc | Bị bắt | INV1, INV4, fuzz I6 |
| M5 | `withdraw` không đưa pending về 0 | Bị bắt | INV4, INV5, fuzz I4 |
| M6 | `claimDisputeTimeout` bị pause chặn | Bị bắt | INV6, INV7 |
| M7 | `resolveDispute` bỏ `EVIDENCE_WINDOW` | Bị bắt | INV2 |
| M8 | `cancelOrder` đảo dấu so sánh `ACCEPT_TIMEOUT` | Bị bắt | INV2, INV7 |

Mutation score: **8/8**.

## Coverage

`npx hardhat coverage` trên `DeliveryContract.sol` (đã loại `DeliveryContractBaseline.sol`, `legacy/`, `mocks/`):

| Lần đo | Lines | Statements | Functions | Branches |
|---|---:|---:|---:|---:|
| Trước khi thêm V23–V26 | 135/135 | 94/94 | 28/28 | 147/154 (95.45%) |
| Sau khi thêm V23–V26 | 135/135 | 94/94 | 28/28 | **153/154 (99.35%)** |

solidity-coverage tính mỗi modifier trên dòng khai báo hàm là một nhánh (đi tiếp / revert), xếp theo thứ tự modifier. 7 nhánh chưa cover trước khi thêm V23–V26 đều là nhánh revert:

| # | Hàm | Dòng | Điều kiện chưa được kích hoạt | Phân loại |
|---|---|---:|---|---|
| 1 | `createOrder` | 163 | `nonReentrant` revert | Guard, chỉ đạt được qua re-entrancy chéo hàm |
| 2 | `claimTimeout` | 246 | `nonReentrant` revert | Guard, chỉ đạt được qua re-entrancy chéo hàm |
| 3 | `cancelOrder` | 260 | `orderExists` revert (`orderId` không tồn tại) | Nhánh lỗi, đạt được dễ; TC32 chưa gồm `cancelOrder` |
| 4 | `resolveDispute` | 337 | `nonReentrant` revert | Guard, chỉ đạt được qua re-entrancy chéo hàm khi `owner()` là contract |
| 5 | `claimDisputeTimeout` | 376 | `nonReentrant` revert | Guard, chỉ đạt được qua re-entrancy chéo hàm |
| 6 | `withdraw` | 394 | `nonReentrant` revert | Guard, đạt được bằng contract nhận ETH gọi lại `withdraw()` |
| 7 | `withdraw` | 399 | `require(ok)` sai (chuyển ETH thất bại) | Nhánh lỗi, đạt được khi người nhận là contract từ chối ETH |

Không nhánh nào là không thể đạt tới. `ReentrancyGuard` dùng một khóa chung cho cả contract và lời gọi ra ngoài duy nhất là `call` trong `withdraw()`, nên nhánh 1, 2, 4, 5 chỉ mở được khi contract nhận ETH từ `withdraw()` gọi ngược vào hàm đó.

Bốn test thêm trong `test/DeliveryContract_v11_test.js` (helper trong `contracts/mocks/`, chỉ dùng cho test) đã cover 6/7 nhánh:

| Test | Nhánh cover | Kiểm tra |
|---|---|---|
| V23 | 3 | `cancelOrder(999)` và `cancelOrder(0)` revert `Order: khong ton tai` |
| V24 | 7 | `RejectingReceiver` (`receive()` revert) rút tiền: revert `withdraw: that bai`, pending và số dư contract giữ nguyên |
| V25 | 6 | `ReentrancyAttacker` gọi lại `withdraw()` trong `receive()`: bị chặn với `ReentrancyGuardReentrantCall`, attacker nhận đúng một lần |
| V26 | 1, 2, 5 | Re-entrancy chéo hàm từ `withdraw()` vào `createOrder`, `claimTimeout`, `claimDisputeTimeout`: đều bị chặn với `ReentrancyGuardReentrantCall` |

Còn lại nhánh 4 (`nonReentrant` của `resolveDispute`): `onlyOwner` đứng trước `nonReentrant`, nên chỉ đạt được khi `owner()` chính là contract nhận ETH và gọi ngược. Đây là guard, không phải nhánh không thể đạt tới; chưa có test vì cần dựng owner là contract tấn công.

## RQ3

Kịch bản E (v1.1) thêm ba đơn hủy bằng `cancelOrder`: E1 hủy từ `CREATED` bởi Buyer, E2 hủy từ `ASSIGNED` sau 25 giờ bởi người ngoài, E3 hủy từ `IN_TRANSIT` sau 8 ngày bởi người ngoài. Bộ tái tạo phân biệt `cancelOrder` với `resolveDispute(favorBuyer=true)` (cùng phát `PaymentRefunded`) bằng việc có hay không `DisputeRaised`, và suy ra trạng thái trước khi hủy từ `StatusUpdated` liền trước.

Ma trận tái tạo trên v1.1 có **153 dòng** (8 đơn × 19 trường + 1 dòng toàn cục): 113 YES, 31 N/A, 8 PARTIAL, 1 NO. 96 dòng của kịch bản A–D và dòng toàn cục giữ nguyên so với v1, chỉ khác câu chữ dòng toàn cục (bỏ số "5 orders" cố định). Hai lần tái tạo độc lập cho kết quả trùng nhau; kiểm tra toàn vẹn bằng chứng vẫn là original = MATCH, altered = MISMATCH.

## Bảng truy vết số liệu trong bài

Mỗi số dưới đây đã được đối chiếu với file nguồn ngày 26/11/2026; Table VII còn được tính lại từ `sepolia-latency-30.csv`. Log chạy lại test có lệnh, phiên bản và thời gian nằm ở [`test-logs/`](test-logs/).

| Số liệu trong bài | Giá trị | Nguồn |
|---|---|---|
| Table VI: 12 dòng (11 hàm + `cancelOrder` đo ở trạng thái `CREATED`) | Baseline, Optimized, chênh lệch, % như bảng Gas ở trên | `gas-v1.1/gas-final.json` (11 hàm), `gas-v1.1/cancelOrder-gas.txt` (`CREATED`: 118,207 / 76,805, 35.02%) |
| Table VI: tổng happy path, không `withdraw` | Optimized 560,171; Baseline 710,324 | Cộng 5 hàm `createOrder` đến `confirmDelivery` trong `gas-v1.1/gas-final.json` |
| Table VI: tổng happy path, gồm `withdraw` | Optimized 591,165; Baseline 741,318 | Như trên, cộng `withdraw` 30,994 |
| Table VII: Sepolia latency `createOrder` | n = 30; mean 15.375 s; median 12.137 s; SD tổng thể 11.403 s; min 5.120 s; max 63.302 s; P95 32.630 s (nội suy tuyến tính) | `sepolia-v1.1/sepolia-latency-stats.json` (`latencySecondsStats`; SD tổng thể là trường `sd`, SD mẫu 11.598 là `sdSampleNminus1`) |
| Số test | 78 functional = 50 (`DeliveryContract_test.js`) + 28 (`DeliveryContract_v11_test.js`); 12 equivalence; 6 defect-reproduction; tổng 96 | `tests-v1.1/hardhat-tests.json` (`passesByFile`: 50, 28, 12, 6); log `test-logs/hardhat-test.log` |
| Coverage | Lines 135/135; Statements 94/94; Functions 28/28; Branches 153/154 (99.35%), tính từ 90 test chạy trên `DeliveryContract` (78 functional + 12 equivalence). 6 test tái hiện lỗi chỉ chạy trên `DeliveryContractV1` trong `contracts/legacy/`, bị `.solcover.js` loại khỏi coverage | `coverage-v1.1/coverage-summary.json`, `.solcover.js` |
| Foundry | 3 fuzz, 7 invariant, mỗi invariant 256 runs × 25,600 lời gọi | `tests-v1.1/forge-tests.json`; log `test-logs/foundry-fuzz.log`, `test-logs/foundry-invariant.log` |
| Mutation | 8/8 mutant bị bắt | `mutants-v1.1/summary.csv`; log `test-logs/mutation-testing.log` |
| Slither | 15 finding: 4 Medium, 10 Low, 1 Informational; 0 High/Critical | `slither-v1.1/slither-main-report.json` |
| RQ3 | 153 dòng (113 YES, 31 N/A, 8 PARTIAL, 1 NO); original MATCH, altered MISMATCH | `rq3-v1.1/rq3-reconstruction.csv`, `rq3-v1.1/rq3-evidence-integrity.json` |
