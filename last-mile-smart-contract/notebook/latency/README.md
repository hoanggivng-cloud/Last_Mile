# Đo độ trễ giao dịch Sepolia

Thư mục này chứa dữ liệu độ trễ xác nhận giao dịch của `DeliveryContract.createOrder()` trên Ethereum Sepolia.

> Thư mục này là dữ liệu của **v1**. Phép đo trên v1.1 (`0x3188…E9B7`, bản chính thức 30/30) nằm ở [`../../results/sepolia-v1.1/`](../../results/sepolia-v1.1/); bảng so sánh ở [`../COMPARISON_v1_v1.1.md`](../COMPARISON_v1_v1.1.md) §5.
>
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

### Kết quả (chạy ngày 28/08/2026, 19:00–21:45 UTC, block 11,586,740–11,587,540)

| Metric | Total latency | Submission | Confirmation |
| --- | ---: | ---: | ---: |
| n / thành công / lỗi | 30 / 30 / 0 | | |
| Mean | **13.696 s** | 1.666 s | 12.030 s |
| Median | **12.139 s** | 1.700 s | 10.694 s |
| SD (tổng thể) | **7.149 s** | 0.192 s | 7.143 s |
| Min / Max | 3.636 s / 38.152 s | 1.147 s / 2.034 s | 2.058 s / 36.678 s |
| P25 / P75 / P95 | 9.253 s / 15.543 s / **26.31 s** | 1.573 / 1.780 / 1.927 s | 7.568 / 13.735 / 24.551 s |

- SD trong `sepolia-latency-stats.json` là độ lệch chuẩn **tổng thể** (chia n); SD mẫu (chia n−1) của total latency = 7.271 s.
- Cặp tx cùng block / liền block: 0 / 0 (trên 29 cặp) — các mẫu không bị dồn vào nhịp block.
- 19/30 mẫu (63.3%) nằm trong dải 8–16 s (quanh chu kỳ block ~12 s của Sepolia).
- 1 outlier (|x − mean| > 3·SD): tx #5, 38.152 s. Không loại bỏ khỏi thống kê.
- Tổng thời gian thí nghiệm: 9,837.8 s (~2.73 giờ).

Tất cả 30 giao dịch gọi contract final `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638` (có thể đối chiếu từng tx hash trên Sepolia Etherscan, xem `../gas/gas-report.md` Phụ lục A).

Các số liệu này phản ánh **hành vi xác nhận giao dịch quan sát được trên Sepolia**, không phải độ trễ thực thi nội tại của contract, và không đại diện cho Mainnet.

### Tệp dữ liệu

| Tệp | Nội dung |
| --- | --- |
| `sepolia-latency-30.csv` / `.json` | Từng mẫu: thời điểm, tx hash, block, latency, gas, delay kế tiếp |
| `sepolia-latency-stats.json` | Thống kê tính lại độc lập từ CSV (`matchesLiveInMemoryComputation: true`) |
| `sepolia-latency-test-2.csv` / `.json` | Pilot 2 giao dịch trên contract final, tách riêng, không gộp vào n=30 |

Bộ dữ liệu này được khôi phục từ commit `c2a54101` ("Finalize DeliveryEscrow technical evaluation") sau khi bị một lần chạy lại ghi đè.

## Dữ liệu chạy lại trên contract cũ — `sepolia-30-old-contract-0xf200-20260916/` (không dùng)

Ngày 16/09/2026, script được chạy lại và gửi 30 giao dịch tới contract **cũ** (địa chỉ trùng với `ignition/deployments/chain-11155111/`, nhiều khả năng do không đặt `CONTRACT_ADDRESS`) `0xf20030705792600068ecc46F6f951c37FEDc030d` (11,074 byte bytecode, khác bản final 12,506 byte). Kết quả (mean 12.046 s, median 10.718 s) **không** đo contract được công bố và **không** thuộc kết quả của đề án. Dữ liệu được giữ nguyên chỉ để minh bạch.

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
