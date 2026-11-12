# Đối chiếu kết quả v1 và v1.1

Cập nhật: 06/11/2026. Tài liệu này đặt số liệu của hai phiên bản cạnh nhau để tránh trích nhầm. Mọi con số đều lấy từ tệp dữ liệu gốc ghi ở cột "Nguồn"; không có số nào được ước lượng.

| Phiên bản | Mã nguồn | Hồ sơ đánh giá |
|---|---|---|
| **v1** | Tag `deliveryescrow-final-evaluation-v1` (`c2a54101`); bản sao ở `contracts/legacy/DeliveryContract_v1.sol` | Thư mục `notebook/` (trừ tệp này) |
| **v1.1** | `contracts/DeliveryContract.sol` trên nhánh `v1.1` (bản hiện hành) | Thư mục [`../results/`](../results/README.md) |

Quy ước khi trích dẫn: số liệu của bản đã công bố là **v1**; số liệu của bản sửa lỗi là **v1.1**. Không trộn hai cột trong cùng một bảng kết quả mà không ghi rõ phiên bản.

## 1. Định danh hợp đồng

| | v1 | v1.1 | Nguồn |
|---|---|---|---|
| Solidity pragma | `^0.8.19` (biên dịch bằng 0.8.28) | `0.8.28` cố định | Mã nguồn |
| Số dòng `DeliveryContract.sol` | 372 | 425 | Mã nguồn |
| Kích thước deployed bytecode | 12,506 byte | 13,829 byte | Artifact Ignition |
| `keccak256(deployedBytecode)` | `0xce9de5a1…cfb63` | `0x13c137b8…08fb6` | Artifact Ignition; v1.1 khớp với build local và với `meta` của dữ liệu latency |
| Địa chỉ Sepolia | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` | `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7` | `ignition/deployments/final-sepolia-20260829/`, `ignition/deployments/sepolia-v1_1/` |
| Block deploy | 11,586,277 | 12,053,971 | Journal Ignition |
| Tx deploy | `0xa951d5c2…c764a` | `0x44cff187…bef51` | Journal Ignition |
| Gas triển khai (local, optimized / baseline) | 2,824,141 / 6,875,676 | 3,110,145 / 7,732,989 | `results/gas-v1/gas-final.json`, `results/gas-v1.1/gas-final.json` |

Ghi chú về hash bytecode: solc gắn hash metadata (IPFS) vào cuối bytecode, và hash này đổi khi bất kỳ ký tự nào của mã nguồn đổi, kể cả chú thích hay ký tự xuống dòng. Vì vậy cùng một mã v1 có thể cho nhiều giá trị keccak khác nhau: `0xce9de5a1…` (bản deploy Sepolia), `0xac295630…` (bản RQ3 local ngày 29/08/2026) và `0x40ea2bc3…` (build sạch từ tag ngày 06/11/2026). Đã kiểm tra ngày 06/11/2026: sau khi bỏ phần metadata, mã thực thi của bản deploy và bản build từ tag **giống hệt nhau** (keccak `0x0200c064…e23d1`). Chạy lại RQ3 trên tag cho `rq3-reconstruction.csv` trùng từng byte với `notebook/rq3/`.

## 2. Thay đổi chức năng

| Nội dung | v1 | v1.1 |
|---|---|---|
| Hủy đơn chưa giao (`CREATED`, `ASSIGNED`, `IN_TRANSIT`) | Không có, tiền có thể bị khóa | `cancelOrder()`: `CREATED` bất kỳ lúc nào; `ASSIGNED` sau 24 giờ; `IN_TRANSIT` sau 7 ngày |
| `pause()` | Chặn cả `raiseDispute()` | Chỉ chặn `createOrder()` và `assignShipper()` |
| Cửa sổ bằng chứng | Không có | `resolveDispute()` chỉ từ giờ 24 đến giờ 72 (`EVIDENCE_WINDOW`) |
| Giá trị đơn tối thiểu | Không có (cọc có thể làm tròn về 0) | `MIN_ORDER_AMOUNT = 10,000 wei` |
| `renounceOwnership()` | Kế thừa từ OpenZeppelin | Bị vô hiệu |
| Hằng số mới | — | `EVIDENCE_WINDOW`, `ACCEPT_TIMEOUT`, `DELIVERY_TIMEOUT`, `MIN_ORDER_AMOUNT` |

`test/V1Reproduction_test.js` (6 test) chạy trên bản sao v1 để chứng minh các lỗi trên tồn tại ở v1.

## 3. Kiểm thử và phân tích

| Hạng mục | v1 | v1.1 | Nguồn |
|---|---|---|---|
| Hardhat | 60 passing (50 chính + 10 baseline EQ01–EQ10) | **96 passing** (50 chính + 28 hồi quy v1.1 + 12 baseline EQ01–EQ12 + 6 tái hiện lỗi v1); chạy lại ngày 06/11/2026 | `notebook/tests/test-results.md`; `npx hardhat test` |
| Foundry | Không có | 3 fuzz + 7 invariant đạt | `results/README.md` |
| Mutation | Không có | 8/8 mutant bị bắt | `results/mutants-v1.1/summary.csv` |
| Coverage — statements | 77/77 (100%) | 94/94 (100%) | `notebook/coverage/coverage.json`; `results/README.md` |
| Coverage — branches | 134/140 (95.71%) | 153/154 (99.35%) | như trên |
| Coverage — functions | 26/26 (100%) | 28/28 (100%) | như trên |
| Slither — finding chạm `DeliveryContract.sol` | 14 (4 Medium, 8 Low, 2 Informational) | 15 (4 Medium, 10 Low, 1 Informational) | `notebook/slither/rerun-20261005/TRIAGE.md`; `results/slither-v1.1/` |
| Slither — report main | 13 | 15 | `slither-main-report.json` của từng bản |
| Slither — High/Critical | 0 | 0 | như trên |
| Phân loại từng finding Slither | Có (TRIAGE 05/10/2026) | Chưa có | — |
| RQ3 — ma trận tái tạo | 96 dòng, kịch bản A–D | 153 dòng, thêm kịch bản E (hủy đơn); 96 dòng A–D giữ nguyên | `notebook/rq3/`; `results/rq3-v1.1/` |
| RQ3 — toàn vẹn bằng chứng | original MATCH, altered MISMATCH | original MATCH, altered MISMATCH | `rq3-evidence-integrity.json` |

Slither v1 có hai con số vì `--filter-paths` loại finding `solc-version` khỏi report main (finding này gộp pragma của cả Baseline). Số finding chạm hợp đồng chính là 14; report main là 13. Ở v1.1 pragma đã cố định nên không còn `solc-version`, hai con số trùng nhau ở 15.

Cách đếm dòng giữa hai hồ sơ không trùng nhau (v1 ghi 77 statements và 77 lines; v1.1 ghi 94 statements và 135 lines), nên không so số dòng tuyệt đối. So sánh dựa trên tỷ lệ phần trăm và số nhánh.

## 4. Gas (Hardhat Network local, một lần gọi mỗi hàm)

| Hàm | v1 baseline | v1 optimized | v1 giảm | v1.1 baseline | v1.1 optimized | v1.1 giảm |
|---|---:|---:|---:|---:|---:|---:|
| `createOrder` | 260,765 | 261,605 | -0.32% | 260,883 | 261,744 | -0.33% |
| `assignShipper` | 116,260 | 76,937 | 33.82% | 116,442 | 77,005 | 33.87% |
| `acceptAssignment` | 96,867 | 57,559 | 40.58% | 94,843 | 55,451 | 41.53% |
| `markDelivered` | 140,572 | 105,769 | 24.76% | 138,546 | 103,661 | 25.18% |
| `confirmDelivery` | 99,416 | 62,200 | 37.43% | 99,610 | 62,310 | 37.45% |
| `claimTimeout` | 101,429 | 64,205 | 36.70% | 101,579 | 64,271 | 36.73% |
| `raiseDispute` | 161,019 | 130,559 | 18.92% | 158,995 | 128,451 | 19.21% |
| `submitEvidence` | 96,118 | 54,614 | 43.18% | 94,306 | 54,655 | 42.05% |
| `resolveDispute` | 91,349 | 56,253 | 38.42% | 91,887 | 58,469 | 36.37% |
| `claimDisputeTimeout` | 111,406 | 78,410 | 29.62% | 111,556 | 78,476 | 29.65% |
| `withdraw` | 30,994 | 30,994 | 0.00% | 30,994 | 30,994 | 0.00% |
| `cancelOrder` (`CREATED`) | — | — | — | 118,207 | 76,805 | 35.02% |
| `cancelOrder` (`ASSIGNED`) | — | — | — | 84,247 | 42,534 | 49.51% |
| `cancelOrder` (`IN_TRANSIT`) | — | — | — | 84,449 | 44,642 | 47.14% |

Nguồn: `results/gas-v1/gas-final.csv` (trùng từng byte với `gas-final.csv` ở gốc dự án), `results/gas-v1.1/gas-final.csv`, `results/gas-v1.1/cancelOrder-gas.txt`. Bảng gas trung bình trong `notebook/gas/gas-report.md` là trung bình theo lượt gọi trong bộ test, không so trực tiếp với bảng này.

## 5. Độ trễ giao dịch Sepolia (`createOrder`, 1 confirmation)

| | v1 (chính thức) | v1.1 (chính thức) |
|---|---|---|
| Ngày đo | 28/08/2026, 19:00–21:45 UTC | 12/11/2026, 05:44–08:15 UTC |
| Contract | `0x8157…A638` | `0x3188…E9B7` |
| Mẫu | 30/30 thành công | 30/30 thành công, liên tục |
| Ví buyer | ví cũ | ví mới `0xDC46…96AA` (nonce 9–38) |
| Block | 11,586,740–11,587,540 | 12,116,856–12,117,595 |
| Gas used mỗi giao dịch (Sepolia) | 271,939–271,951 | 1,077,558–1,077,570 |
| Cặp tx cùng block / liền block | 0 / 0 | 0 / 0 |
| Mẫu trong dải 8–16 s | 19/30 (63.3%) | 16/30 (53.3%) |
| Outlier (\|x − mean\| > 3·SD) | tx #5, 38.152 s | tx #1, 63.302 s |

| Total latency (s) | v1 | v1.1 |
|---|---:|---:|
| Mean | 13.696 | 15.375 |
| Median | 12.139 | 12.137 |
| SD tổng thể | 7.149 | 11.403 |
| SD mẫu | 7.271 | 11.598 |
| Min / Max | 3.636 / 38.152 | 5.120 / 63.302 |
| P25 / P75 | 9.253 / 15.543 | 8.834 / 17.056 |
| P95 | 26.31 | 32.630 |
| Submission mean (t1 − t0) | 1.666 | 2.205 |
| Confirmation mean (t2 − t1) | 12.030 | 13.170 |

Nguồn: `notebook/latency/sepolia-30-controlled/sepolia-latency-stats.json`; `results/sepolia-v1.1/sepolia-latency-stats.json`. Cả hai tính bằng cùng hàm `computeStats` của `scripts/measure-sepolia-latency.js`. Median hai bản gần như trùng nhau; mean và SD của v1.1 cao hơn chủ yếu do một outlier (tx #1, 63.302 s).

Ghi chú về dữ liệu:

1. Đây là đợt đo thứ ba của v1.1. Hai đợt trước (25 mẫu gián đoạn 7,8 giờ bằng ví đã lộ khóa; 9 mẫu bị dừng do tiến trình bị kill) được giữ nguyên ở `results/sepolia-pilot-interrupted/` và `results/sepolia-aborted-attempt-20261111/`, không dùng.
2. Audit on-chain đạt: 30 dòng CSV = 30 sự kiện `OrderCreated` của buyer, không trùng hash, không nonce lạ, mọi khoảng nghỉ nằm trong kế hoạch (`results/sepolia-v1.1/sepolia-latency-audit.json`).
3. Cột `effectiveGasPrice` vẫn ghi 0 ở mọi dòng, nên không tính được phí giao dịch từ tệp này.
4. Gas used trên Sepolia của v1.1 cao gấp khoảng 4 lần v1, trong khi gas local chỉ tăng 0.05% (261,605 → 261,744). Khác biệt này chưa được giải thích và ghi nguồn; không dùng gas Sepolia để so sánh hiệu quả thiết kế.
5. Quyền owner của `0x3188…` đã chuyển khỏi ví bị lộ khóa `0xd0f8B505…` sang ví mới (tx `0xcc8229a2…c060c`). Khóa cũ vẫn còn trong lịch sử git công khai.

## 6. Việc còn lại để chốt v1.1

| Việc | Trạng thái |
|---|---|
| Đo đủ 30 giao dịch Sepolia và tạo `sepolia-latency-stats.json` chính thức | Còn 5 giao dịch |
| Chạy `scripts/audit-sepolia-latency.js` và lưu `sepolia-latency-audit.json` | Chưa có |
| Commit 4 dòng latency đang nằm trong working tree | Chưa |
| Phân loại từng finding Slither v1.1 (như TRIAGE của v1) | Chưa |
| Xoay ví owner/buyer của v1.1 khỏi ví đã lộ khóa | Chưa |
| Verify mã nguồn trên Etherscan (cả v1 và v1.1) | Chưa có bằng chứng |
