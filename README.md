# DeliveryEscrow

Prototype escrow bằng smart contract cho **phí vận chuyển chặng cuối**, sử dụng ETH. Buyer khóa phí khi tạo đơn, Seller chỉ định Shipper, Shipper giao hàng và nhận tiền sau khi đơn được quyết toán.

## Luồng xử lý

```text
CREATED → ASSIGNED → IN_TRANSIT → DELIVERED → COMPLETED
                                    ↓
                                DISPUTED → COMPLETED / CANCELLED / SPLIT
```

- **Buyer:** tạo đơn, xác nhận giao hàng, mở tranh chấp và nộp bằng chứng.
- **Seller:** chỉ định Shipper, không nhận tiền escrow.
- **Shipper:** nhận đơn, đánh dấu đã giao, mở tranh chấp, nộp bằng chứng và rút tiền.
- **Owner:** cấu hình phí, phân xử tranh chấp và tạm dừng hợp đồng.

Sau khi Shipper đánh dấu đã giao, Buyer có 48 giờ để xác nhận hoặc mở tranh chấp. Hết hạn, bất kỳ ai có thể gọi `claimTimeout()` để hoàn tất đơn. Tranh chấp yêu cầu cọc 10% số tiền sau khi trừ phí nền tảng; nếu quá 72 giờ chưa được xử lý, có thể gọi `claimDisputeTimeout()` để chia đôi khoản escrow và hoàn cọc. Các khoản được ghi nhận vào `pendingWithdrawals`, người nhận tự gọi `withdraw()`.

Phí nền tảng mặc định 1%, tối đa 5%, được chốt và ghi nhận cho Owner ngay khi tạo đơn.

## Thành phần

Toàn bộ mã nguồn ứng dụng nằm trong [`last-mile-smart-contract/`](last-mile-smart-contract/).

| Thư mục | Nội dung |
|---|---|
| `contracts/` | Hợp đồng escrow chính và baseline dùng so sánh gas |
| `frontend/` | Demo React, TypeScript, Vite và viem; kết nối MetaMask trên Hardhat local |
| `test/` | Kiểm thử Hardhat, Foundry fuzz và invariant |
| `scripts/`, `ignition/` | Triển khai, đo gas/latency và tái tạo vòng đời đơn từ dữ liệu on-chain |
| `notebook/`, `docs/` | Hồ sơ đánh giá, dữ liệu và sơ đồ hệ thống |

Hợp đồng dùng Solidity 0.8.28, OpenZeppelin Contracts và Hardhat; cấu hình compiler bật optimizer 200 runs, `viaIR`, EVM `paris`.

## Bắt đầu

Yêu cầu Node.js 22.12+ và npm; MetaMask nếu chạy giao diện demo.

```sh
cd last-mile-smart-contract
npm ci
npm run compile
npm test
```

Xem [hướng dẫn chạy và triển khai](last-mile-smart-contract/README.md), [hướng dẫn frontend](last-mile-smart-contract/frontend/README.md) và [hồ sơ đánh giá](last-mile-smart-contract/notebook/README.md).

## Phạm vi

Đây là prototype nghiên cứu, chưa được audit chuyên nghiệp. Escrow chỉ giữ phí vận chuyển; phân xử tranh chấp do Owner quyết định. Hệ thống chỉ lưu tham chiếu bằng chứng on-chain, chưa có lưu trữ hoặc mã hóa file off-chain và không tự xác minh việc giao hàng vật lý. Chưa có cơ chế hủy hoặc hoàn tiền do quá hạn trước trạng thái `DELIVERED`.
