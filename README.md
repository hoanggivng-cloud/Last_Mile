# DeliveryEscrow

Prototype escrow bằng smart contract cho **phí vận chuyển chặng cuối**, sử dụng ETH. Buyer khóa phí khi tạo đơn, Seller chỉ định Shipper, Shipper giao hàng và nhận tiền sau khi đơn được quyết toán.

## Luồng xử lý

```text
CREATED → ASSIGNED → IN_TRANSIT → DELIVERED → COMPLETED
│         │          │              │
└─────────┴──────────┴─→ CANCELLED  │
                                    ↓
                                DISPUTED → COMPLETED / CANCELLED / SPLIT
```

- **Buyer:** tạo đơn, hủy đơn chưa giao, xác nhận giao hàng, mở tranh chấp và nộp bằng chứng.
- **Seller:** chỉ định Shipper, hủy đơn khi chưa chỉ định; không nhận tiền escrow.
- **Shipper:** nhận đơn, đánh dấu đã giao, mở tranh chấp, nộp bằng chứng và rút tiền.
- **Owner:** cấu hình phí, phân xử tranh chấp và tạm dừng nhận đơn mới.

Quy tắc thời gian:

| Giai đoạn | Thời hạn | Hết hạn thì |
|---|---|---|
| `ASSIGNED` | 24 giờ để Shipper nhận đơn | Bất kỳ ai gọi `cancelOrder()`, hoàn tiền Buyer |
| `IN_TRANSIT` | 7 ngày kể từ lúc nhận hàng | Bất kỳ ai gọi `cancelOrder()`, hoàn tiền Buyer |
| `DELIVERED` | 48 giờ để Buyer xác nhận hoặc mở tranh chấp | Bất kỳ ai gọi `claimTimeout()`, trả tiền Shipper |
| `DISPUTED` | Hai bên nộp bằng chứng đến hết 72 giờ; Owner chỉ phân xử được từ giờ thứ 24 đến giờ thứ 72 | Bất kỳ ai gọi `claimDisputeTimeout()`, chia đôi escrow và hoàn cọc |

Đơn `CREATED` được Buyer hoặc Seller hủy bất kỳ lúc nào. Tranh chấp yêu cầu cọc 10% số tiền sau khi trừ phí nền tảng; người mở tranh chấp thua thì mất cọc cho bên thắng. Các khoản được ghi nhận vào `pendingWithdrawals`, người nhận tự gọi `withdraw()`.

Phí nền tảng mặc định 1%, tối đa 5%, được chốt và ghi nhận cho Owner ngay khi tạo đơn; phí không hoàn khi hủy đơn. Giá trị đơn tối thiểu là 10.000 wei để phí và cọc không bị làm tròn về 0.

Khi tạm dừng, hợp đồng chỉ chặn `createOrder()` và `assignShipper()`. Các hàm mà một bên cần để tự bảo vệ trước thời hạn đang chạy, cùng các hàm hủy, quyết toán và rút tiền, vẫn hoạt động. Owner không thể từ bỏ quyền sở hữu.

## Thành phần

Toàn bộ mã nguồn ứng dụng nằm trong [`last-mile-smart-contract/`](last-mile-smart-contract/).

| Thư mục | Nội dung |
|---|---|
| `contracts/` | Hợp đồng escrow chính và baseline dùng so sánh gas |
| `frontend/` | Demo React, TypeScript, Vite và viem; kết nối MetaMask trên Hardhat local, hoặc Sepolia (bản v1.1) khi đặt `VITE_NETWORK=sepolia` |
| `test/` | Kiểm thử Hardhat, Foundry fuzz và invariant |
| `scripts/`, `ignition/` | Triển khai, đo gas/latency và tái tạo vòng đời đơn từ dữ liệu on-chain |
| `notebook/`, `results/`, `docs/` | Hồ sơ đánh giá, dữ liệu kết quả v1.1 và hình minh họa (`docs/figures/`) |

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

Đây là prototype nghiên cứu, chưa được audit chuyên nghiệp. Escrow chỉ giữ phí vận chuyển; phân xử tranh chấp do Owner quyết định. Hệ thống chỉ lưu tham chiếu bằng chứng on-chain, chưa có lưu trữ hoặc mã hóa file off-chain và không tự xác minh việc giao hàng vật lý.

Mã nguồn hiện tại là bản v1.1, đã bổ sung hủy đơn, cửa sổ bằng chứng và quy tắc tạm dừng ở trên. Bản v1.1 đã được triển khai và xác minh mã nguồn trên Sepolia tại `0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7`; dữ liệu đánh giá v1.1 nằm trong [`last-mile-smart-contract/results/`](last-mile-smart-contract/results/README.md) (tag `deliveryescrow-paper-evaluation-r3`; see last-mile-smart-contract/README.md, section Paper reproduction map). Số liệu của bản v1 trước đó vẫn được giữ trong `notebook/`; xem [hướng dẫn phát triển](last-mile-smart-contract/README.md#phiên-bản).
