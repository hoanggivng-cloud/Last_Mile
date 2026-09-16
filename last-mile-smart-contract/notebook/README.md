# Hồ sơ kiểm thử và phân tích hợp đồng

Thư mục này lưu kết quả kiểm thử, đo gas và phân tích tĩnh của dự án `last-mile-smart-contract`. Các tệp JSON là kết quả gốc do công cụ tạo ra; các tệp Markdown là bản tóm tắt để đọc và đưa vào báo cáo.

## Mục lục

| Nhóm | Tệp | Nội dung |
| --- | --- | --- |
| Notebook | [Last_Mile_Project_Report.ipynb](Last_Mile_Project_Report.ipynb) | Tổng hợp toàn bộ mã nguồn và bảng kết quả |
| Slither | [slither/analysis.md](slither/analysis.md) | Kết luận và giải thích cảnh báo |
| Slither | [slither/slither-main-report.json](slither/slither-main-report.json) | Kết quả cho hợp đồng chính, đã loại baseline |
| Slither | [slither/slither-full-report.json](slither/slither-full-report.json) | Kết quả toàn bộ, gồm cả baseline |
| Test | [tests/test-results.md](tests/test-results.md) | Kết quả 35 ca kiểm thử Hardhat |
| Coverage | [coverage/coverage-results.md](coverage/coverage-results.md) | Tóm tắt độ phủ mã nguồn |
| Coverage | [coverage/coverage.json](coverage/coverage.json) | Kết quả coverage nguyên bản |
| Gas | [gas/gas-report.md](gas/gas-report.md) | Chi phí gas trung bình của các hàm |
| Latency | [latency/README.md](latency/README.md) | Cách đo 30-50 mẫu, dữ liệu gốc và bảng phân vị |
| Latency | [latency/analysis.md](latency/analysis.md) | Diễn giải phiên Sepolia 50 lần thử và kết luận |
| Ảnh | `screenshots/` | Nơi lưu ảnh minh chứng nếu cần |

## Môi trường đã kiểm tra

- Ngày chạy: 17/09/2026 (đo lại trên contract frozen final — xem `FREEZE_SNAPSHOT.md` và `FINAL_ARTIFACT_MANIFEST.md`)
- Slither: `0.11.6`
- Solidity: `0.8.28`
- EVM target: `paris`
- Optimizer: bật, `200` lượt
- Kết quả test: `60 passing` (50 test case `DeliveryContract_test.js` + 10 test case `BaselineEquivalence_test.js`)
- Branch coverage: `134/140 (95.71%)`

Lần đo trước (14/08/2026: 35 passing, 108/116 branch 93.1%) đo trên bản trước đợt vá dispute bond/Pausable/MAX_PLATFORM_FEE/SPLIT, giữ trong lịch sử các tệp Markdown để đối chiếu.

## Chạy lại thủ công trên Windows

Mở PowerShell tại thư mục `last-mile-smart-contract`, sau đó chạy lần lượt:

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

Phân tích hợp đồng chính và bỏ qua hợp đồng baseline:

```powershell
slither . --filter-paths "DeliveryContractBaseline.sol|node_modules|frontend|ignition|artifacts|cache" --json notebook/slither/slither-main-report.json
```

Phân tích toàn bộ hợp đồng:

```powershell
slither . --filter-paths "node_modules|frontend|ignition|artifacts|cache" --json notebook/slither/slither-full-report.json
```

Chạy kiểm thử:

```powershell
npm test
```

Đo coverage và xem bản tóm tắt:

```powershell
npm run coverage
npm run coverage:summary
```

Đo độ trễ trên Sepolia với 50 mẫu gửi giãn cách:

```powershell
Copy-Item .env.example .env
# Điền SEPOLIA_RPC_URL và SEPOLIA_PRIVATE_KEY trong .env
npm run measure:latency:sepolia
```

Script mặc định nghỉ 60 giây với jitter `+/- 15` giây giữa các mẫu, lưu tiến
độ sau từng giao dịch và tiếp tục nếu một mẫu lỗi. Kết quả mới nhất nằm trong
`notebook/latency/latency-report.md`, `latency-latest.json` và
`latency-latest.csv`. Xem toàn bộ biến cấu hình tại `notebook/latency/README.md`.
Nếu RPC ngắt giữa phiên, chạy lại cùng lệnh; script mặc định tiếp tục từ mẫu
kế tiếp thay vì đo lại các mẫu đã lưu.

Lưu ý: Slither trả mã thoát `1` khi phát hiện cảnh báo. Điều này không có nghĩa là công cụ chạy lỗi; hãy mở JSON hoặc đọc phần `analysis.md` để xem kết quả.

## Quy ước cập nhật

Mỗi lần đánh giá lại, cập nhật ngày chạy, phiên bản công cụ và kết quả trong các tệp Markdown. Có thể ghi đè các tệp JSON vì chúng là đầu ra tự động. Không lưu `node_modules/`, `artifacts/`, `cache/` hoặc `.slither-home/` vào thư mục này.
