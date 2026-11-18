# Last Mile Frontend

Giao diện demo React 19 + Vite + TypeScript cho `DeliveryContract`. Frontend kết nối MetaMask, đọc dữ liệu contract qua viem và hiển thị màn hình theo role: Buyer, Seller, Shipper, Admin.

> Frontend dùng cho demo trên **Hardhat local (chainId 31337, mặc định)** hoặc trên **Sepolia (chainId 11155111, bản v1.1)** khi đặt `VITE_NETWORK=sepolia`. Nó không tham gia các thí nghiệm gas/latency/RQ3.

## Kiến trúc

| Thành phần | Vai trò |
|---|---|
| `src/hooks/useDeliveryContract.ts` | ABI (đã cập nhật theo v1.1), state form, mọi lệnh đọc/ghi contract, chọn mạng theo `VITE_NETWORK`. `publicClient` đọc qua HTTP JSON-RPC (`127.0.0.1:8545` khi chạy local, RPC Sepolia khi `VITE_NETWORK=sepolia`); `walletClient` gửi transaction qua MetaMask (EIP-1193). |
| `src/hooks/useRole.ts` | Suy ra role từ dữ liệu on-chain: mọi ví đã kết nối thấy màn Buyer; màn Seller/Shipper hiện khi ví có đơn tương ứng; màn Admin hiện khi ví là `owner()`. |
| `src/screens/*` | `ConnectScreen`, `BuyerScreen`, `SellerScreen`, `ShipperScreen`, `AdminScreen`. |

## Chức năng

- **Buyer**: tạo order, xác nhận nhận hàng, mở tranh chấp (tự đọc `disputeBond` và gửi kèm cọc), nộp bằng chứng, claim timeout 48h, xem lịch sử order.
- **Seller**: xem đơn của mình, gán shipper.
- **Shipper**: nhận đơn, đánh dấu đã giao (`proofHash`), nộp bằng chứng, rút tiền. Shipper mở tranh chấp qua form ở màn Buyer (hiển thị cho mọi ví).
- **Admin (owner)**: xem tất cả order và danh sách tranh chấp, tra cứu chi tiết order, phân xử tranh chấp, claim dispute timeout, rút phí.

Chưa có trên giao diện: nút `cancelOrder` (hook đã có hàm `cancelOrder()`), `pause`/`unpause`, `setPlatformFeeRate` (owner gọi qua Hardhat console/script nếu cần).

`metadataURI`, `proofHash`, `evidenceHash` được nhập dạng chuỗi (mặc định `ipfs://…-demo`). Frontend **không** upload hay mã hóa file lên IPFS.

## Yêu cầu

- Node.js, npm.
- Chế độ local: Hardhat node đang chạy tại `127.0.0.1:8545` (chainId `31337`) và đã deploy `DeliveryContract`. Chế độ Sepolia (`VITE_NETWORK=sepolia`) không cần node local.
- MetaMask đã thêm mạng Hardhat local và import tài khoản test.

## Chạy demo

Tại thư mục `last-mile-smart-contract`:

```bash
npx hardhat node
# terminal khác:
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network localNode
```

Trên node mới, địa chỉ deploy đầu tiên là `0x5FbDB2315678afecb367f032d93F642f64180aa3`, trùng với `LOCAL_CONTRACT_ADDRESS` trong frontend.

Sau đó:

```bash
cd frontend
npm install
npm run dev
```

Các lệnh khác:

```bash
npm run lint
npm run build
npm run preview
```

## Cấu hình

Chain được chọn bằng biến môi trường `VITE_NETWORK` (`sepolia` để dùng Sepolia, mặc định Hardhat local); RPC Sepolia lấy từ `VITE_SEPOLIA_RPC_URL`, mặc định `https://ethereum-sepolia-rpc.publicnode.com`. Địa chỉ contract là hằng số trong code:

```text
src/hooks/useDeliveryContract.ts   -> localChain (31337), sepoliaChain (11155111), LOCAL_CONTRACT_ADDRESS, SEPOLIA_V11_CONTRACT_ADDRESS
```

Nếu deploy ra địa chỉ khác, sửa hằng số địa chỉ tương ứng trong file trên.

## Hạn chế đã biết

- Thông báo sau `claimDisputeTimeout` ghi "hoàn tiền cho buyer", nhưng contract thực tế **chia đôi** `amount` (trạng thái `SPLIT`).
- Sau mỗi lệnh ghi, hook tự tải lại order theo ô "Order ID" của Admin (mặc định `1`); nếu order đó chưa tồn tại, dòng trạng thái có thể hiện lỗi thoáng qua trước khi hiện thông báo thành công.
- Toàn bộ order được tải bằng `getOrder(1..N)` mỗi lần làm mới — phù hợp demo, không phù hợp dữ liệu lớn.
