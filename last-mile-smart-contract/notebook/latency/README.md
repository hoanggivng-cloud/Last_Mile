# Đo độ trễ giao dịch Sepolia

Thư mục này chứa dữ liệu độ trễ xác nhận giao dịch của `DeliveryContract.createOrder()` trên Ethereum Sepolia.

> Chỉ thư mục **`sepolia-30-controlled/`** là kết quả chính thức của đề án. Các tệp còn lại ở thư mục này là dữ liệu **thăm dò cũ** của `measure-performance.js`, giữ để đối chiếu, **không** dùng trong kết quả. Throughput không thuộc phạm vi đánh giá.

## Thí nghiệm chính thức — `sepolia-30-controlled/`

Script: `scripts/measure-sepolia-latency.js`.

| Thiết lập | Giá trị |
| --- | --- |
| Contract | `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` (Sepolia final) |
| Số mẫu | n = 30 giao dịch `createOrder()` |
| Cách gửi | Tuần tự (chờ receipt rồi mới gửi tx kế tiếp — cùng một ví, cùng chuỗi nonce) |
| Khoảng nghỉ | Ngẫu nhiên đều trong [60 s, 600 s] (1–10 phút) giữa hai giao dịch |
| Confirmation | 1 |

Mỗi mẫu ghi 3 mốc thời gian: `t0` (trước khi gửi) → `t1` (RPC trả tx hash) → `t2` (nhận receipt).

- `totalLatencySeconds = t2 − t0` — **metric chính** (broadcast → inclusion + receipt)
- `submissionLatencySeconds = t1 − t0` — round-trip client ↔ RPC
- `confirmationLatencySeconds = t2 − t1` — chờ mempool + vào block

### Kết quả (bộ dữ liệu hiện có, sinh ngày 16/09/2026)

| Metric | Total latency |
| --- | ---: |
| n / thành công / lỗi | 30 / 30 / 0 |
| Mean | 12.046 s |
| Median | 10.718 s |
| SD | 7.203 s |
| Min / Max | 2.054 s / 33.894 s |
| P25 / P75 / P95 | 6.932 s / 14.171 s / 26.84 s |
| Cặp tx cùng block / liền block | 0 / 0 (trên 29 cặp) |

Submission latency trung bình 1.094 s; confirmation latency trung bình 10.952 s.

Lần chạy trước (29/08/2026, đã bị ghi đè): mean 13.696 s, median 12.139 s, SD 7.149 s, min 3.636 s, max 38.152 s, P95 26.31 s. Cần chốt một bộ dữ liệu chính thức trước khi công bố (xem `../FINAL_ARTIFACT_MANIFEST.md` §7).

Các số liệu này phản ánh **hành vi xác nhận giao dịch quan sát được trên Sepolia**, không phải độ trễ thực thi nội tại của contract, và không đại diện cho Mainnet.

### Tệp dữ liệu

| Tệp | Nội dung |
| --- | --- |
| `sepolia-latency-30.csv` / `.json` | Từng mẫu: thời điểm, tx hash, block, latency, gas, delay kế tiếp |
| `sepolia-latency-stats.json` | Thống kê tính lại độc lập từ CSV (`matchesLiveInMemoryComputation: true`) |
| `sepolia-latency-test-2.csv` / `.json` | Pilot 2 giao dịch, tách riêng, không gộp vào n=30 |

### Chạy lại

Tại thư mục `last-mile-smart-contract`, điền `SEPOLIA_RPC_URL` và `SEPOLIA_PRIVATE_KEY` (ví testnet) trong `.env`. Phép đo **tốn Sepolia ETH thật**; script tự kiểm tra số dư trước khi chạy. Luôn đặt `CONTRACT_ADDRESS` tường minh — nếu không, script đọc `ignition/deployments/chain-11155111/`, nơi đang trỏ tới một địa chỉ cũ.

```bash
# pilot
CONTRACT_ADDRESS=0x81578Eb0824ba615bfA17C3d0111c2686D0BA638 NUM_TX=2 MIN_DELAY_SEC=5 MAX_DELAY_SEC=10 \
  npx hardhat run scripts/measure-sepolia-latency.js --network sepolia

# chính thức
CONTRACT_ADDRESS=0x81578Eb0824ba615bfA17C3d0111c2686D0BA638 NUM_TX=30 MIN_DELAY_SEC=60 MAX_DELAY_SEC=600 \
  npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
```

Script ghi CSV/JSON ngay sau mỗi giao dịch và tiếp tục từ các mẫu đã có trong `sepolia-30-controlled/`. **Sao lưu thư mục này trước khi chạy lại** nếu muốn giữ bộ dữ liệu hiện tại.

Biến cấu hình khác: `ORDER_VALUE_ETH`, `SELLER_ADDRESS`, `CONFIRMATIONS`, `TX_TIMEOUT_MS`, `BALANCE_SAFETY_MULTIPLIER`.

Dry-run an toàn trên mạng local (không tốn phí):

```bash
NUM_TX=3 MIN_DELAY_SEC=1 MAX_DELAY_SEC=2 npx hardhat run scripts/measure-sepolia-latency.js
```

## Dữ liệu thăm dò cũ (không dùng trong kết quả)

| Tệp | Nguồn |
| --- | --- |
| `latency-latest.csv` / `.json`, `latency-report.md` | Phiên `measure-performance.js` ngày 15/08/2026 |
| `sepolia-2026-08-15T17-00-48-406Z*.{csv,json}` | Cùng phiên trên |
| `analysis.md` | Diễn giải phiên thăm dò trên |

Phiên này dùng `measure-performance.js` (`npm run measure:latency:sepolia`, nghỉ 60 s ± 15 s) trên một địa chỉ contract cũ, trước bản frozen final. Nó được thay thế bởi thí nghiệm có kiểm soát ở trên.

## Lưu ý về ETH testnet

Contract không cho hủy order ở trạng thái `CREATED`, nên ETH của các order benchmark nằm lại trong escrow. Không chạy phép đo này trên mainnet.
