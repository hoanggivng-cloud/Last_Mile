# Báo cáo gas

## Tổng quan

Số liệu được ghi nhận khi chạy `npm test` ngày 28/08/2026, **sau đợt vá lỗ hổng** (dispute bond, Pausable, MAX_PLATFORM_FEE, trạng thái SPLIT — xem `notebook/coverage/coverage-results.md`), với optimizer bật, `runs = 200`, `viaIR = true` và EVM target `paris`. Số liệu 14/08/2026 bên dưới là của bản trước khi vá, giữ lại để đối chiếu.

| Hàm | Gas trung bình (28/08/2026) | Gas trung bình (14/08/2026, bản cũ) |
| --- | ---: | ---: |
| `withdraw` | 30,994 | 30,928 |
| `unpause` *(mới)* | 27,612 | — |
| `pause` *(mới)* | 27,990 | — |
| `setPlatformFeeRate` | 28,414 | 26,429 |
| `submitEvidence` | 55,705 | 53,393 |
| `acceptAssignment` | 57,559 | 55,247 |
| `confirmDelivery` | 62,200 | 62,080 |
| `claimTimeout` | 58,505 | 64,045 |
| `resolveDispute` | 73,325 | 66,470 |
| `assignShipper` | 76,937 | 74,625 |
| `claimDisputeTimeout` | 95,510 | 64,127 |
| `markDelivered` | 105,769 | 103,502 |
| `raiseDispute` | 132,489 | 81,445 |
| `createOrder` | 250,961 | 254,307 |

`raiseDispute` và `claimDisputeTimeout` tăng gas rõ rệt so với bản cũ vì giờ ghi thêm 2 field (`disputeInitiator`, `disputeBond`) và xử lý logic chia sẻ/tịch thu coc tranh chấp — đây là chi phí gas thật của tính năng bảo mật mới (chống dispute vô căn cứ), không phải hồi quy hiệu năng.

## So sánh baseline (chưa tối ưu) vs optimized

Đo bằng `npm run measure:gas` (một lần gọi mỗi hàm, cùng lifecycle, cùng tham số) trên **cùng một bộ tính năng** ở cả hai hợp đồng — xem `contracts/DeliveryContractBaseline.sol` và biểu đồ `docs/images/gas-per-function.png`.

| Hàm | Baseline | Optimized | Tiết kiệm |
| --- | ---: | ---: | ---: |
| `createOrder` | 260,765 | 261,605 | -0.3% (coi như bằng nhau) |
| `assignShipper` | 116,260 | 76,937 | 33.8% |
| `acceptAssignment` | 96,867 | 57,559 | 40.6% |
| `markDelivered` | 140,572 | 105,769 | 24.8% |
| `confirmDelivery` | 99,416 | 62,200 | 37.4% |
| `claimTimeout` | 101,429 | 64,205 | 36.7% |
| `raiseDispute` | 161,019 | 130,559 | 18.9% |
| `submitEvidence` | 96,118 | 54,614 | 43.2% |
| `resolveDispute` | 91,349 | 56,253 | 38.4% |
| `claimDisputeTimeout` | 111,406 | 78,410 | 29.6% |
| `withdraw` | 30,994 | 30,994 | 0% (code giống hệt) |

## Triển khai

- Gas triển khai ghi nhận (28/08/2026): `2,824,141` (`DeliveryContract`), tỷ lệ `4.7%` so với block gas limit trong báo cáo.
- Gas triển khai bản cũ (14/08/2026): `2,514,617` (`4.2%`).
- Bytecode `DeliveryContract.sol`: `12,506` / `24,576` bytes giới hạn EIP-170 (~51%, an toàn triển khai testnet/mainnet).
- Bytecode `DeliveryContractBaseline.sol`: vượt EIP-170 (dùng để đo gas local qua `hardhat.measure.config.js` với `allowUnlimitedContractSize: true`), **không** deploy được lên Sepolia/mainnet — đây là chủ đích của baseline, không phải lỗi.

## Lưu ý

Số liệu gas phụ thuộc compiler, cấu hình optimizer, dữ liệu đầu vào và mạng triển khai. Khi thay đổi mã hợp đồng hoặc cấu hình Hardhat, cần chạy lại `npm test` (bảng "Tổng quan") và `npm run measure:gas` (bảng "So sánh baseline") rồi cập nhật file này.
