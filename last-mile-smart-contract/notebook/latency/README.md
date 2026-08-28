# Đo độ trễ giao dịch

Phần này đo độ trễ end-to-end của `DeliveryContract.createOrder`: từ lúc script
bắt đầu gửi giao dịch đến khi nhận receipt đủ số confirmation đã cấu hình.

## Thiết lập khuyến nghị

| Thuộc tính | Giá trị mặc định | Ý nghĩa |
| --- | ---: | --- |
| Số mẫu | 50 | Đáp ứng yêu cầu `n >= 30` |
| Khoảng nghỉ | 60.000 ms | Không gửi dồn giao dịch |
| Jitter | +/- 15.000 ms | Phân tán thời điểm gửi |
| Confirmation | 1 | So sánh nhất quán giữa các mẫu |
| Timeout mỗi bước | 300.000 ms | Một mẫu treo không giữ cả phiên vô hạn |
| Giá trị mỗi mẫu | 0.000001 ETH | Giảm lượng test ETH bị giữ trong escrow |

Với 50 mẫu, phiên đo thường kéo dài khoảng 50-60 phút. Không thao tác ví hoặc
đổi RPC giữa phiên đo.

## Cách chạy trên Sepolia

Tại thư mục `last-mile-smart-contract`:

```powershell
Copy-Item .env.example .env
```

Mở `.env`, điền hai giá trị sau bằng RPC và ví testnet của bạn:

```dotenv
SEPOLIA_RPC_URL=https://...
SEPOLIA_PRIVATE_KEY=0x...
```

Sau đó chạy:

```powershell
npm run measure:latency:sepolia
```

Script tự tìm địa chỉ `DeliveryContract` trong
`ignition/deployments/chain-11155111/deployed_addresses.json`. Chỉ đặt
`PERF_CONTRACT_ADDRESS` khi cần đo một bản triển khai khác.

## Biến cấu hình

| Biến | Mặc định | Ví dụ |
| --- | ---: | --- |
| `PERF_LATENCY_SAMPLES` | 50 | `30` hoặc `50` |
| `PERF_LATENCY_INTERVAL_MS` | 60000 | `120000` |
| `PERF_LATENCY_JITTER_MS` | 15000 | `30000` |
| `PERF_TX_TIMEOUT_MS` | 300000 | `600000` |
| `RPC_TIMEOUT_MS` | 120000 | `180000` |
| `PERF_CONFIRMATIONS` | 1 | `2` |
| `PERF_AMOUNT_ETH` | 0.000001 | `0.000002` |
| `PERF_CONTRACT_ADDRESS` | địa chỉ Ignition | `0x...` |
| `PERF_SELLER_ADDRESS` | tài khoản local thứ hai hoặc địa chỉ benchmark | `0x...` |
| `PERF_OUTPUT_DIR` | `notebook/latency` | `performance-data/smoke` |
| `PERF_RESUME` | `true` | `false` để bắt đầu phiên mới |

Ví dụ đổi thành 30 mẫu, nghỉ khoảng 90 giây:

```powershell
$env:PERF_LATENCY_SAMPLES = "30"
$env:PERF_LATENCY_INTERVAL_MS = "90000"
$env:PERF_LATENCY_JITTER_MS = "15000"
npm run measure:latency:sepolia
```

## Đầu ra

Script lưu sau từng mẫu nên dữ liệu đã hoàn thành vẫn còn nếu mạng lỗi:

- `<network>-<timestamp>.json`: dữ liệu đầy đủ của từng phiên.
- `<network>-<timestamp>-latency.csv`: từng mẫu của phiên.
- `latency-latest.json`: bản JSON mới nhất để notebook đọc tự động.
- `latency-latest.csv`: bảng mẫu mới nhất.
- `latency-report.md`: báo cáo đọc nhanh.

Mỗi dòng CSV có thời điểm bắt đầu, thời điểm RPC nhận giao dịch, thời điểm nhận
receipt, transaction hash, block, latency, gas, thời gian nghỉ kế tiếp và lỗi
nếu có. Thống kê chỉ dùng mẫu thành công, gồm min, average, median/P50, P75,
P90, P95, P99, max, độ lệch chuẩn và tỷ lệ thành công.

Nếu RPC mất kết nối và tiến trình dừng, chạy lại cùng lệnh. Mặc định
`PERF_RESUME=true`, script kiểm tra mạng, contract, buyer, seller và cấu hình;
nếu trùng khớp, phiên sẽ tiếp tục từ mẫu kế tiếp trong `latency-latest.json`.

## Lưu ý về ETH testnet

Luồng hiện tại chưa cho hủy order ở trạng thái `CREATED`. Vì phép đo chỉ gọi
`createOrder`, phần ETH của các order benchmark sẽ nằm trong escrow. Với mặc
định 50 mẫu x 0.000001 ETH, tổng giá trị gửi là 0.00005 ETH, chưa tính gas.
Không chạy phép đo này trên mainnet.
