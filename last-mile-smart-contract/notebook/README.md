# Hồ sơ kiểm thử và phân tích hợp đồng

Thư mục này lưu toàn bộ kết quả đánh giá của `DeliveryContract.sol` (bản frozen `deliveryescrow-final-protocol-v1`): kiểm thử, coverage, phân tích tĩnh, gas, latency Sepolia và RQ3. Các tệp JSON/CSV là đầu ra gốc do công cụ tạo ra; các tệp Markdown là bản tóm tắt để đọc và đưa vào báo cáo.

Nguồn số liệu chính thức: [FINAL_ARTIFACT_MANIFEST.md](FINAL_ARTIFACT_MANIFEST.md) và [FREEZE_SNAPSHOT.md](FREEZE_SNAPSHOT.md).

> **Phạm vi: chỉ phiên bản v1** (tag `deliveryescrow-final-evaluation-v1`, contract Sepolia `0x8157…A638`). Đây **không** phải bản mới nhất. Mã nguồn hiện hành trên nhánh `v1.1` đã thay đổi (thêm `cancelOrder`, cửa sổ bằng chứng, `MIN_ORDER_AMOUNT`…) và được đánh giá trong [`../results/`](../results/README.md). Bảng đối chiếu hai phiên bản: [COMPARISON_v1_v1.1.md](COMPARISON_v1_v1.1.md).
>
> Các lệnh chạy lại ở cuối tệp này, nếu chạy trên nhánh `v1.1`, sẽ cho số liệu của v1.1 chứ không phải số liệu dưới đây. Để tái tạo v1, checkout tag `deliveryescrow-final-evaluation-v1` trước.

## Mục lục

| Nhóm | Tệp | Nội dung |
| --- | --- | --- |
| Tổng hợp | [FINAL_ARTIFACT_MANIFEST.md](FINAL_ARTIFACT_MANIFEST.md) | Danh sách artifact cuối, kết quả từng hạng mục, các vấn đề còn mở |
| Tổng hợp | [FREEZE_SNAPSHOT.md](FREEZE_SNAPSHOT.md) | Định danh bytecode, tham số protocol, địa chỉ Sepolia final |
| Đối chiếu | [COMPARISON_v1_v1.1.md](COMPARISON_v1_v1.1.md) | Số liệu v1 và v1.1 đặt cạnh nhau |
| Notebook | [Last_Mile_Project_Report.ipynb](Last_Mile_Project_Report.ipynb) | Tổng hợp mã nguồn và bảng kết quả |
| Test | [tests/test-results.md](tests/test-results.md) | 60 ca kiểm thử Hardhat (50 contract chính + 10 baseline-equivalence) |
| Coverage | [coverage/coverage-results.md](coverage/coverage-results.md) | Tóm tắt độ phủ mã nguồn |
| Coverage | [coverage/coverage.json](coverage/coverage.json) | Kết quả coverage nguyên bản |
| Slither | [slither/analysis.md](slither/analysis.md) | Kết luận và giải thích các cảnh báo (13 trong report main, 14 chạm hợp đồng chính) |
| Slither | [slither/rerun-20261005/TRIAGE.md](slither/rerun-20261005/TRIAGE.md) | Chạy lại 05/10/2026 và phân loại từng finding |
| Slither | [slither/slither-main-report.json](slither/slither-main-report.json) | Kết quả cho hợp đồng chính, đã loại baseline |
| Slither | [slither/slither-full-report.json](slither/slither-full-report.json) | Kết quả toàn bộ, gồm cả baseline |
| Gas | [gas/gas-report.md](gas/gas-report.md) | Gas theo hàm (gas-reporter) và benchmark baseline vs optimized |
| Gas | [`../gas-final.json`](../gas-final.json), [`../gas-final.csv`](../gas-final.csv) | Dữ liệu gốc benchmark gas chính thức |
| Latency | [latency/sepolia-30-controlled/](latency/sepolia-30-controlled/) | **Thí nghiệm latency chính thức** (n=30) |
| Latency | [latency/README.md](latency/README.md) | Phương pháp đo, dữ liệu chính thức và dữ liệu thăm dò cũ |
| Latency | [latency/sepolia-30-old-contract-0xf200-20260916/](latency/sepolia-30-old-contract-0xf200-20260916/) | Lần chạy lại trên contract cũ — lưu trữ, không dùng |
| RQ3 | [rq3/](rq3/) | Tái tạo lifecycle từ dữ liệu on-chain và kiểm tra toàn vẹn evidence |
| Ảnh | `screenshots/` | Nơi lưu ảnh minh chứng nếu cần |

## Kết quả chính

| Hạng mục | Kết quả |
| --- | --- |
| Test | `60 passing` (50 `DeliveryContract_test.js` + 10 `BaselineEquivalence_test.js`) |
| Coverage | Statements 100% · Branches 95.71% (134/140) · Functions 100% · Lines 100% |
| Slither | 0 High/Critical; 14 finding chạm hợp đồng chính: 4 Medium, 8 Low, 2 Informational (`low-level-calls`, `solc-version`). Report main ghi 13 vì `solc-version` bị bộ lọc Baseline loại — xem [TRIAGE](slither/rerun-20261005/TRIAGE.md). Đã phân loại, không cần sửa mã |
| Baseline equivalence | PASS 10/10 |
| Gas | 9/11 hàm ghi trạng thái giảm 18.9%–43.2%; `createOrder` +0.32%, `withdraw` 0% |
| Latency Sepolia | n=30 trên contract final, 30/30 thành công; mean 13.696s, median 12.139s, SD 7.149s (tổng thể), P95 26.31s |
| RQ3 | PASS — tái tạo xác định, evidence MATCH/MISMATCH đúng |

Throughput **không** thuộc kết quả của đề án.

Về dữ liệu latency: `latency/sepolia-30-controlled/` chứa thí nghiệm chính thức ngày 28/08/2026 trên contract final `0x8157…A638` (đã khôi phục từ commit `c2a54101`). Lần chạy lại ngày 16/09/2026 đo nhầm trên contract cũ `0xf200…` và được tách sang `latency/sepolia-30-old-contract-0xf200-20260916/`, không dùng trong kết quả.

## Môi trường đã kiểm tra

- Ngày chạy lại: 17/09/2026 (trên contract frozen final)
- Solidity `0.8.28`, optimizer bật `200` lượt, `viaIR = true`, EVM target `paris`
- Hardhat `2.28.6`, ethers `6.16.0`, OpenZeppelin `5.6.1`, solidity-coverage `0.8.17`
- Slither `0.11.6`
- Node.js `v24.15.0`

Lần đo 14/08/2026 (35 passing, branch 108/116 = 93.1%) chạy trên bản trước đợt vá dispute bond/Pausable/MAX_PLATFORM_FEE/SPLIT và được giữ trong lịch sử các tệp Markdown chỉ để đối chiếu.

## Chạy lại thủ công trên Windows

Mở PowerShell tại thư mục `last-mile-smart-contract`:

```powershell
pip install slither-analyzer
npm install
npx hardhat compile
```

Nếu `solc-select` không có quyền ghi vào thư mục người dùng, tạo một thư mục môi trường cục bộ:

```powershell
New-Item -ItemType Directory -Path .slither-home -Force | Out-Null
$env:VIRTUAL_ENV = (Resolve-Path .slither-home).Path
```

Slither — hợp đồng chính (bỏ qua baseline) và toàn bộ:

```powershell
slither . --compile-force-framework hardhat --filter-paths "DeliveryContractBaseline.sol|node_modules|frontend|ignition|artifacts|cache" --json notebook/slither/slither-main-report.json
slither . --compile-force-framework hardhat --filter-paths "node_modules|frontend|ignition|artifacts|cache" --json notebook/slither/slither-full-report.json
```

Slither trả mã thoát `1` khi có cảnh báo — không có nghĩa là công cụ lỗi; đọc JSON hoặc `analysis.md`.

Kiểm thử, coverage, gas, RQ3 (đều chạy local, không tốn phí):

```powershell
npm test
npm run coverage
npm run coverage:summary
npx hardhat compile        # coverage ghi đè artifacts/, compile lại trước khi đo gas/deploy
npm run measure:gas
npx hardhat run scripts/rq3-reconstruct.js
```

Latency Sepolia chính thức (**tốn Sepolia ETH thật**; điền `SEPOLIA_RPC_URL`, `SEPOLIA_PRIVATE_KEY` trong `.env`):

```powershell
Copy-Item .env.example .env
$env:CONTRACT_ADDRESS = "0x81578Eb0824ba615bfA17C3d0111c2686D0BA638"
$env:NUM_TX = "30"; $env:MIN_DELAY_SEC = "60"; $env:MAX_DELAY_SEC = "600"
npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
```

Kết quả ghi vào `notebook/latency/sepolia-30-controlled/`. Chạy lại sẽ **tiếp tục/ghi đè** bộ dữ liệu chính thức — luôn sao lưu thư mục này trước, và chỉ chạy khi thực sự muốn thay thế kết quả.

## Quy ước cập nhật

Mỗi lần đánh giá lại, cập nhật ngày chạy, phiên bản công cụ và kết quả trong các tệp Markdown, đồng thời cập nhật `FINAL_ARTIFACT_MANIFEST.md`. Có thể ghi đè các tệp JSON của công cụ, nhưng **không** ghi đè dữ liệu thí nghiệm đã chốt để công bố. Không lưu `node_modules/`, `artifacts/`, `cache/` hoặc `.slither-home/` vào thư mục này.
