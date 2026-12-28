# Last Mile Frontend

Giao diện demo React 19 + Vite + TypeScript cho `DeliveryContract`. Frontend kết nối MetaMask, đọc dữ liệu contract qua viem và hiển thị màn hình theo role: Buyer, Seller, Shipper, Admin.

> Frontend dùng cho demo trên **Hardhat local (chainId 31337, mặc định)** hoặc trên **Sepolia (chainId 11155111, bản v1.1)** khi đặt `VITE_NETWORK=sepolia`. Nó không tham gia các thí nghiệm gas/latency/RQ3.

## Kiến trúc

Giao diện gồm 4 không gian làm việc theo vai trò, đồng bộ từ bộ mockup DeliveryEscrow (ink navy / steel, IBM Plex), dựng bằng Tailwind CSS v4 (`@tailwindcss/vite`; design token nằm trong `src/index.css`).

| Thành phần | Vai trò |
|---|---|
| `src/hooks/useDeliveryContract.ts` | ABI v1.1 (không đổi), đọc/ghi contract qua viem. `publicClient` đọc qua HTTP JSON-RPC; `walletClient` gửi transaction qua MetaMask (EIP-1193). Theo dõi đồng hồ chain (đúng cả khi Hardhat tua thời gian), `paused()`, `pendingWithdrawals`, tự đồng bộ 15 giây/lần, rút gọn thông điệp revert. |
| `src/hooks/useRole.ts` | Suy ra vai trò từ dữ liệu on-chain và chọn tab mặc định. |
| `src/lib/orderModel.ts` | Nhãn trạng thái, hạn chót, phân bổ ký quỹ và danh sách thao tác hợp lệ theo vai trò — phản chiếu đúng các `require` của `DeliveryContract.sol`. |
| `src/lib/workspaceModel.ts` | Đơn cần xử lý theo vai trò, thời hạn rút gọn, tổng đã ghi có / đã rút; tính từ dữ liệu đơn đã đọc. |
| `src/components/Workspace.tsx`, `src/components/OrderListItem.tsx` | Khung dùng chung: thanh đầu không gian làm việc, tab, bố cục danh sách – chi tiết, dòng đơn trong danh sách. |
| `src/components/OrderPanels.tsx` | Các khối của hồ sơ đơn: thao tác, tiến trình, sổ cái ký quỹ, thời hạn, đối chiếu tranh chấp, lịch sử. |
| `src/screens/BuyerWorkspace.tsx` | Người mua: danh sách đơn (tìm kiếm, nhóm Cần xử lý, lọc 8 trạng thái) và hồ sơ đơn: thao tác, tiến trình, sổ cái ký quỹ, lịch sử; hộp thoại tạo đơn có xem trước phí nền tảng. |
| `src/screens/SellerDispatchDesk.tsx` | Người bán: bốn hàng đợi theo giai đoạn (dạng cột từ 1280px), bảng cho nhóm Tranh chấp / Đã kết thúc / Tất cả, phân công Shipper và chọn lại ví đã từng phân công (đọc từ đơn on-chain). |
| `src/screens/ShipperMobile.tsx` | Người giao hàng (ưu tiên điện thoại; từ 768px hiện danh sách cạnh chi tiết): Nhiệm vụ, Tranh chấp, Lịch sử, Thu nhập & rút tiền. |
| `src/screens/OwnerDisputeWorkstation.tsx` | Quản trị viên: hàng đợi tranh chấp, mốc 24 giờ / 72 giờ, đối chiếu hai bên, số tiền theo từng phán quyết; không chọn sẵn bên thắng. |

## Phân quyền

| Vai trò | Điều kiện mở tab |
|---|---|
| Người mua | Mọi ví đã kết nối. |
| Người bán | Ví là `seller` của ít nhất một đơn. |
| Người giao hàng | Ví là `shipper` của ít nhất một đơn. |
| Quản trị viên | Ví trùng `owner()`. |

Tab không đủ điều kiện bị khóa (kèm lý do). Một ví có thể giữ nhiều vai trò và chuyển tab trên thanh điều hướng.

## Luồng nghiệp vụ trên giao diện

| Trạng thái | Người mua | Người bán | Người giao hàng | Quản trị viên |
|---|---|---|---|---|
| Chờ phân công | Hủy đơn | Phân công Shipper, hủy đơn | — | — |
| Chờ nhận việc | Hủy sau 24h | Hủy sau 24h | Nhận việc | — |
| Đang giao hàng | Hủy sau 7 ngày | Hủy sau 7 ngày | Báo cáo đã giao (`proofHash`) | — |
| Chờ xác nhận | Xác nhận, mở tranh chấp (≤48h); tất toán quá hạn (>48h) | Tất toán quá hạn (>48h) | Mở tranh chấp (≤48h); tất toán quá hạn (>48h) | — |
| Đang tranh chấp | Nộp bằng chứng (≤72h); tất toán 50/50 (>72h) | Tất toán 50/50 (>72h) | Nộp bằng chứng (≤72h); tất toán 50/50 (>72h) | Phán quyết trong cửa sổ [mở + 24h, mở + 72h]; tất toán 50/50 (>72h) |

Mở tranh chấp tự đọc `disputeBond(orderId)` và gửi kèm cọc. Số dư `pendingWithdrawals` rút được ở thanh đầu không gian làm việc (Người mua, Người giao hàng, Quản trị viên) hoặc tab Thu nhập (Người giao hàng).

Giao diện **không** có `pause`/`unpause`, `setPlatformFeeRate`, `transferOwnership` (owner gọi qua Hardhat console/script nếu cần).

`metadataURI`, `proofHash`, `evidenceHash` được nhập dạng chuỗi. Frontend **không** upload hay mã hóa file lên IPFS; tham chiếu bằng chứng là do bên gửi tự khai.

## Ngôn ngữ giao diện (VI/EN)

- Bộ chuyển VI/EN nằm ở góc trên bên phải màn hình kết nối và trên thanh đầu trang, cạnh ví. Lựa chọn được lưu trong `localStorage` (`deliveryescrow.lang`) và gán vào `<html lang>`.
- Chuỗi giao diện viết theo cặp `L('tiếng Việt', 'English')` (`src/lib/i18n.ts`). Thuật ngữ chuẩn nằm trong `term`: Người mua/Buyer, Người bán/Seller, Người giao hàng/Shipper, Quản trị viên/Owner, Phí dịch vụ giao hàng/Delivery Service Fee, Phí nền tảng/Platform Fee, Ký quỹ ròng/Net Escrow, Tiền bảo chứng tranh chấp/Dispute Bond, Số dư có thể rút/Withdrawable Balance, Quyết toán/Settlement, Tham chiếu chứng cứ/Evidence Reference.
- Ngày giờ: VI `20/12/2026 08:15`, EN `20 Dec 2026, 08:15`. Dữ liệu người dùng nhập (mô tả đơn, lý do tranh chấp) hiển thị nguyên văn, không dịch.
- Màn hình kết nối tách lỗi theo nguồn: VÍ (chưa cài MetaMask, từ chối kết nối), MẠNG (sai chain), HỢP ĐỒNG (không đọc được hợp đồng; kèm hướng dẫn và chi tiết lỗi trong mục "Thông tin kỹ thuật").

## Yêu cầu

- Node.js, npm.
- Chế độ local: Hardhat node đang chạy tại `127.0.0.1:8545` (chainId `31337`) và đã deploy `DeliveryContract`. Chế độ Sepolia (`VITE_NETWORK=sepolia`) không cần node local.
- MetaMask đã thêm mạng Hardhat local và import tài khoản test.

## Chạy demo

Tại thư mục `last-mile-smart-contract`:

```bash
npx hardhat node
# terminal khác:
npx hardhat ignition deploy ignition/modules/DeliveryContract.js --network localNode --deployment-id local-dev
```

`--deployment-id local-dev` ghi bản ghi deploy vào `ignition/deployments/local-dev/` thay vì ghi đè hồ sơ `chain-31337` đang được git theo dõi; không commit thư mục này.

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

## Trạng thái dữ liệu và số tiền

- `dataStatus` trong `useDeliveryContract.ts`: `loading` (đang đọc lần đầu), `ready`, `stale` (từng đọc được, hiện mất kết nối), `unavailable` (chưa lần nào đọc được). Khi `loading`/`unavailable`, giao diện hiện `DataStatePanel` thay cho không gian làm việc và dấu "—" thay cho số tiền; không hiện số 0 hay danh sách rỗng. Khi `stale`, dữ liệu cũ vẫn hiện kèm giờ đọc và mọi thao tác ghi bị khóa.
- `formatEth` định dạng trực tiếp từ `bigint` wei, không làm tròn: `0 ETH`, `0.01000 ETH`, `0.000001 ETH`; khoản dưới 1 gwei hiện theo wei.

## Hạn chế đã biết

- Toàn bộ order được tải bằng `getOrder(1..N)` mỗi lần làm mới — phù hợp demo, không phù hợp dữ liệu lớn.
- Nhật ký đơn dựng từ các mốc thời gian lưu trong `Order` (tạo, phân công, nhận việc, giao, mở tranh chấp); thời điểm tất toán và nộp bằng chứng không được lưu on-chain nên không hiển thị giờ.
- Hạn chót trên giao diện tính theo timestamp của block mới nhất; giao dịch sát hạn vẫn có thể bị contract từ chối nếu block kế tiếp vượt hạn.
