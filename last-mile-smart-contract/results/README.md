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

| Hàm | v1 tiết kiệm | v1.1 tiết kiệm |
|---|---:|---:|
| `createOrder` | -0.32% | -0.33% |
| `assignShipper` | 33.82% | 33.87% |
| `acceptAssignment` | 40.58% | 41.53% |
| `markDelivered` | 24.76% | 25.18% |
| `confirmDelivery` | 37.43% | 37.45% |
| `claimTimeout` | 36.70% | 36.73% |
| `raiseDispute` | 18.92% | 19.21% |
| `submitEvidence` | 43.18% | 42.05% |
| `resolveDispute` | 38.42% | 36.37% |
| `claimDisputeTimeout` | 29.62% | 29.65% |
| `withdraw` | 0% | 0% |
| `cancelOrder` (mới) | — | 35.02% / 49.51% / 47.14% (CREATED / ASSIGNED / IN_TRANSIT) |

## Slither

Lệnh chạy trong thư mục `last-mile-smart-contract/` của từng bản (crytic-compile → Hardhat, solc 0.8.28, optimizer 200, `viaIR`, EVM `paris`):

```sh
slither . --compile-force-framework hardhat --filter-paths "DeliveryContractBaseline.sol|contracts/legacy|node_modules|frontend|ignition|artifacts|cache" --json slither-main-report.json
slither . --compile-force-framework hardhat --filter-paths "contracts/legacy|node_modules|frontend|ignition|artifacts|cache" --json slither-full-report.json
```

Đây là lệnh trong [TRIAGE 05/10/2026](../notebook/slither/rerun-20261005/TRIAGE.md), thêm `contracts/legacy` vào bộ lọc. Bản v1 không có thư mục này nên kết quả v1 trùng khớp hoàn toàn với report đã lưu (13/13 và 33/33 finding giống hệt về check, impact, confidence, description).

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

## RQ3

Ma trận tái tạo trên v1.1 có **96 dòng** (5 kịch bản × 19 trường + 1 dòng toàn cục), giống hệt v1 về nội dung: 76 YES, 14 N/A, 5 PARTIAL, 1 NO. Hai lần tái tạo độc lập cho kết quả trùng nhau; kiểm tra toàn vẹn bằng chứng vẫn là original = MATCH, altered = MISMATCH. Các kịch bản RQ3 chưa gồm đường hủy đơn `cancelOrder` mới.
