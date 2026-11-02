# Hướng dẫn phát triển DeliveryEscrow

[Tổng quan dự án](../README.md) · [Frontend](frontend/README.md) · [Hồ sơ đánh giá](notebook/README.md)

Chạy các lệnh dưới đây tại thư mục `last-mile-smart-contract/`.

## Cài đặt và kiểm thử

Yêu cầu Node.js 22.12+ và npm. Foundry chỉ cần khi chạy bộ fuzz/invariant.

```sh
npm ci
npm run compile
npm test
```

| Lệnh | Mục đích |
|---|---|
| `npm run test:contract` | Chỉ chạy test hợp đồng chính |
| `npm run coverage` | Đo độ phủ Solidity |
| `npm run coverage:summary` | Tóm tắt báo cáo coverage |
| `npm run measure:gas` | So sánh gas baseline và bản tối ưu, ghi `gas-final.json/csv` |
| `npx hardhat run scripts/rq3-reconstruct.js` | Tái tạo vòng đời đơn và kiểm tra toàn vẹn bằng chứng trên mạng local |

Coverage thay đổi artifacts biên dịch; chạy `npm run compile` lại trước khi triển khai. Baseline vượt giới hạn kích thước EIP-170, chỉ dùng để kiểm thử và đo gas local.

Bộ Foundry dùng cấu hình trong [`foundry.toml`](foundry.toml):

```sh
forge test --match-contract DeliveryContractFuzzTest -vv
forge test --match-contract DeliveryContractInvariantTest -vv
```

## Chạy demo local

Terminal 1:

```sh
npx hardhat node
```

Terminal 2:

```sh
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network localNode
cd frontend
npm ci
npm run dev
```

Thêm mạng MetaMask với RPC `http://127.0.0.1:8545`, chain ID `31337`, ký hiệu `ETH`; import tài khoản thử nghiệm do node cung cấp. Dùng các ví khác nhau cho Buyer, Seller và Shipper; ví triển khai là Owner.

Frontend cố định địa chỉ `0x5FbDB2315678afecb367f032d93F642f64180aa3`, tương ứng lần triển khai đầu tiên từ tài khoản mặc định trên node mới. Nếu địa chỉ triển khai khác, cập nhật `contractAddress` trong [`frontend/src/hooks/useDeliveryContract.ts`](frontend/src/hooks/useDeliveryContract.ts). Xem [README frontend](frontend/README.md) để biết chức năng và giới hạn giao diện.

## Triển khai Sepolia

Tạo `.env` với hai biến sau; không commit khóa ví:

```dotenv
SEPOLIA_RPC_URL=YOUR_RPC_URL
SEPOLIA_PRIVATE_KEY=YOUR_TEST_WALLET_PRIVATE_KEY
```

Biên dịch rồi triển khai với deployment ID riêng:

```sh
npm run compile
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network sepolia --deployment-id sepolia-new
```

Theo [hồ sơ triển khai đã lưu](notebook/FREEZE_SNAPSHOT.md), bản Sepolia final là `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638`, chain ID `11155111`; bản ghi nằm tại [`ignition/deployments/final-sepolia-20260829/`](ignition/deployments/final-sepolia-20260829/). Thư mục `chain-11155111` chứa bản cũ. Frontend hiện chỉ cấu hình mạng local.

## Kết quả đánh giá đã lưu

Đây là số liệu từ hồ sơ trong repository, không phải kết quả chạy mới.

| Hạng mục | Kết quả | Nguồn |
|---|---|---|
| Hardhat | 60 test đạt: 50 hợp đồng chính, 10 tương đương baseline | [Test report](notebook/tests/test-results.md) |
| Coverage hợp đồng chính | Statements/Functions/Lines 100%; Branches 95.71% | [Coverage report](notebook/coverage/coverage-results.md) |
| Slither, lần chạy 05/10/2026 | 14 finding liên quan hợp đồng chính: 4 Medium, 8 Low, 2 Informational; 0 High/Critical | [Phân loại finding](notebook/slither/rerun-20261005/TRIAGE.md) |
| Gas | 9/11 hàm ghi trạng thái giảm 18.9%–43.2%; `createOrder` +0.32%, `withdraw` không đổi | [Gas report](notebook/gas/gas-report.md) |
| Sepolia latency | 30/30 giao dịch thành công; mean 13.696 giây, P95 26.31 giây | [Dữ liệu chính thức](notebook/latency/sepolia-30-controlled/) |
| RQ3 | Tái tạo vòng đời và kiểm tra toàn vẹn bằng chứng đạt | [Artifacts RQ3](notebook/rq3/) |

Latency là thời gian từ gửi giao dịch đến nhận receipt trên Sepolia, không phải thời gian thực thi riêng của contract. Hướng dẫn đo lại và danh sách artifacts nằm trong [`notebook/`](notebook/README.md).
