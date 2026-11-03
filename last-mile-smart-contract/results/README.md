# Kết quả đánh giá v1 và v1.1

Số liệu trong thư mục này được chạy ngày 03/11/2026 trên máy local. Bản v1 là tag `deliveryescrow-final-evaluation-v1` (`c2a54101`); bản v1.1 là nhánh `v1.1`. Hồ sơ v1 gốc trong [`notebook/`](../notebook/README.md) không bị ghi đè.

| Thư mục | Nội dung |
|---|---|
| `gas-v1/` | Số đo gas v1, sao từ `gas-data.json` và `gas-final.*` đã lưu ở gốc dự án |
| `gas-v1.1/` | Số đo gas v1.1 bằng `npm run measure:gas`; `cancelOrder-gas.txt` đo bằng `scripts/measure-cancel-gas.js` |
| `slither-v1/`, `slither-v1.1/` | Slither 0.11.6, cùng một lệnh cho cả hai bản (xem dưới) |
| `mutants-v1.1/` | Kết quả `scripts/run-mutants.sh`: `summary.csv` và log `forge test` của từng mutant |
| `rq3-v1.1/` | `scripts/rq3-reconstruct.js` chạy trên v1.1 với `RQ3_OUT_DIR=results/rq3-v1.1` |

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
