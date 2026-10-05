# Slither re-run — 05/10/2026 (reviewer error 2)

- Tool: `slither 0.11.6` (crytic-compile → Hardhat, solc 0.8.28, optimizer 200, viaIR — giống build-info bản deploy Sepolia `0x81578Eb0…A638`)
- Source: `contracts/DeliveryContract.sol` không đổi kể từ 29/08/2026 (`git status` sạch); 102 detectors, 19 contracts phân tích.
- Kết quả trùng khớp hoàn toàn (check, impact, confidence, description) với report 17/09/2026 trong `notebook/slither/`.

## Lệnh

```
slither . --compile-force-framework hardhat --filter-paths "DeliveryContractBaseline.sol|node_modules|frontend|ignition|artifacts|cache" --json slither-main-report.json   > slither-main-report.txt
slither . --compile-force-framework hardhat --filter-paths "node_modules|frontend|ignition|artifacts|cache"                         --json slither-full-report.json   > slither-full-report.txt
```

## Lưu ý về số lượng

`--filter-paths` loại một finding nếu BẤT KỲ element nào nằm trong path bị lọc. Finding `solc-version` dùng chung cho
pragma của 3 file (gồm Baseline) nên bị loại khỏi report main dù trỏ tới `DeliveryContract.sol#2`.
Số finding liên quan `DeliveryContract.sol` = 13 (report main) + 1 (`solc-version`, chỉ có trong report full) = **14**.
Các tài liệu cũ ghi "13" là số của report main, không phải toàn bộ finding chạm tới DeliveryContract.sol.

## Tổng hợp (DeliveryContract.sol)

| Severity | Count | Detector |
|---|---:|---|
| High / Critical | 0 | — |
| Medium | 4 | `incorrect-equality` |
| Low | 8 | `timestamp` |
| Informational | 2 | `low-level-calls`, `solc-version` |
| **Total** | **14** | |

Report full (toàn bộ `contracts/`): 33 finding; 19 còn lại thuộc `DeliveryContractBaseline.sol` (contract chỉ dùng đo gas, không deploy) — 3 `incorrect-equality`, 1 `uninitialized-local` (Medium), 14 `timestamp`, 1 `low-level-calls`.

## Phân loại từng finding

| # | Detector | Sev. / Conf. | Vị trí | Disposition | Lý do (theo code hiện tại) |
|---|---|---|---|---|---|
| 1 | incorrect-equality | Medium / High | `inStatus` L127 | False positive | So sánh giá trị `enum OrderStatus` (máy trạng thái hữu hạn), không phải số dư/ETH có thể bị thao túng. |
| 2 | incorrect-equality | Medium / High | `raiseDispute` L250 | False positive (thiết kế có chủ đích) | `msg.value == requiredBond`: bond tính xác định từ `amount` trong cùng lời gọi; buộc nộp đúng mức cọc, không phụ thuộc `address(this).balance`. |
| 3 | incorrect-equality | Medium / High | `canClaimTimeout` L357 | False positive | So sánh enum trong hàm `view`. |
| 4 | incorrect-equality | Medium / High | `canClaimDisputeTimeout` L361 | False positive | So sánh enum trong hàm `view`. |
| 5 | timestamp | Low / Medium | `confirmDelivery` L217 | Accepted | Deadline 48h; sai lệch timestamp của proposer (cỡ giây) không đáng kể so với cửa sổ. |
| 6 | timestamp | Low / Medium | `assignShipper` L186 | False positive | Biểu thức được gắn cờ (`shipperAddr != buyer`) không dùng `block.timestamp`. |
| 7 | timestamp | Low / Medium | `canClaimDisputeTimeout` L361 | Accepted | Hàm `view`, deadline 72h. |
| 8 | timestamp | Low / Medium | `submitEvidence` L272–275 | False positive | Biểu thức được gắn cờ là kiểm tra `msg.sender`, không dùng `block.timestamp`. |
| 9 | timestamp | Low / Medium | `canClaimTimeout` L357 | Accepted | Hàm `view`, deadline 48h. |
| 10 | timestamp | Low / Medium | `raiseDispute` L245, L246, L250 | Accepted (L246) / False positive (L245, L250) | L246 là deadline 48h thật; L245/L250 là kiểm tra caller và bond, không dùng timestamp. |
| 11 | timestamp | Low / Medium | `claimDisputeTimeout` L325 | Accepted | Deadline 72h. |
| 12 | timestamp | Low / Medium | `claimTimeout` L228 | Accepted | Deadline 48h. |
| 13 | low-level-calls | Info / High | `withdraw` L345 | Accepted | Pull-payment: pending về 0 trước khi chuyển, `nonReentrant`, revert nếu chuyển thất bại. Cũng được kiểm tra bởi Foundry INV5 (single withdrawal). |
| 14 | solc-version | Info / High | pragma `^0.8.19` L2 | Not applicable (deployed build) — pragma rộng còn mở | 3 lỗi compiler được nêu chỉ ảnh hưởng ≤0.8.22; bản deploy và mọi phép đo dùng solc 0.8.28 (không bị ảnh hưởng theo `slither.utils.buggy_versions`). Pragma vẫn cho phép biên dịch bằng phiên bản bị ảnh hưởng; không sửa vì contract đã freeze. |

Addressed (đã sửa bằng code): 0 · Unresolved theo nghĩa lỗi thật: 0 · Còn mở ở mức khuyến nghị: pragma (#14).

Slither là phân tích tĩnh dựa trên detector; kết quả này không chứng minh contract không có lỗ hổng và không thay thế kiểm toán độc lập.
