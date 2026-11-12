# Báo cáo phân tích Slither

> Phạm vi: phiên bản **v1** (tag `deliveryescrow-final-evaluation-v1`). Kết quả Slither của v1.1 (15 finding: 4 Medium, 10 Low, 1 Informational) nằm ở [`../../results/slither-v1.1/`](../../results/slither-v1.1/); xem đối chiếu trong [`../COMPARISON_v1_v1.1.md`](../COMPARISON_v1_v1.1.md).

## Phạm vi

- Hợp đồng chính: `contracts/DeliveryContract.sol`
- Hợp đồng baseline được loại khỏi kết quả chính vì chỉ dùng để so sánh gas.
- Báo cáo chính: `slither-main-report.json`
- Báo cáo đầy đủ: `slither-full-report.json`
- Ngày chạy: 17/09/2026 (đo lại trên contract frozen final — bản 14/08/2026 chạy trước đợt vá dispute bond/Pausable/MAX_PLATFORM_FEE nên đã lỗi thời)
- Công cụ: `slither 0.11.6`, `--compile-force-framework hardhat`

## Kết quả hợp đồng chính

| Mức độ Slither | Số lượng | Nhóm cảnh báo |
| --- | ---: | --- |
| Medium | 4 | `incorrect-equality` |
| Low | 8 | `timestamp` |
| Informational | 1 (+1 `solc-version`, xem dưới) | `low-level-calls` |
| High | 0 | Không có |

Report main (`slither-main-report.json`) có 13 cảnh báo tự động (tăng 1 so với bản 14/08/2026 — bản cũ đo trước khi thêm cơ chế dispute bond). Qua kiểm tra thủ công, chưa ghi nhận lỗ hổng nghiêm trọng cần chặn triển khai trong phạm vi các cảnh báo này.

**Số finding chạm `DeliveryContract.sol` là 14, không phải 13.** `--filter-paths` loại một finding nếu bất kỳ element nào của nó nằm trong đường dẫn bị lọc. Finding Informational `solc-version` gộp pragma `^0.8.19` của ba file, trong đó có `DeliveryContractBaseline.sol`, nên bị loại khỏi report main dù trỏ tới `DeliveryContract.sol#2`; report full vẫn giữ nó. Khi trích dẫn tổng số finding của hợp đồng chính, dùng **14 (4 Medium, 8 Low, 2 Informational)** như trong [`rerun-20261005/TRIAGE.md`](rerun-20261005/TRIAGE.md).

## Phân tích cảnh báo

### 1. So sánh bằng tuyệt đối (`incorrect-equality`) - 4 Medium

Slither đánh dấu các phép so sánh trạng thái tại modifier `inStatus`, `canClaimTimeout`, `canClaimDisputeTimeout`, và (mới, sau vá dispute bond) so sánh `msg.value == requiredBond` trong `raiseDispute`.

Đánh giá thủ công: ba cảnh báo đầu là giá trị `enum` biểu diễn trạng thái hữu hạn của đơn hàng — so sánh bằng là cần thiết để bảo vệ máy trạng thái, không phải phép so sánh số dư có thể bị thao túng. Cảnh báo thứ tư (`msg.value == requiredBond`) là so sánh cố ý: `requiredBond` được tính xác định từ `amount * DISPUTE_BOND_BPS / 10000` ngay trong cùng hàm, không phụ thuộc số dư contract hay giá trị bên ngoài có thể trôi — so sánh bằng đúng để buộc người mở dispute nộp *chính xác* mức coc quy định, không hơn không kém. Cả bốn cảnh báo đều được xem là dương tính giả trong ngữ cảnh hiện tại.

Kết luận: chấp nhận, không cần sửa mã.

### 2. Phụ thuộc thời gian khối (`timestamp`) - 8 Low

Các cảnh báo tập trung vào thời hạn xác nhận 48 giờ và thời hạn xử lý tranh chấp 72 giờ, bao gồm `confirmDelivery`, `claimTimeout`, `raiseDispute`, `claimDisputeTimeout` và hai hàm kiểm tra timeout. Slither cũng gắn cờ một số điều kiện địa chỉ trong `assignShipper` và `submitEvidence` khi phân tích luồng điều kiện.

Đánh giá thủ công: validator có thể làm lệch timestamp trong biên độ nhỏ, nhưng không thể tạo chênh lệch đáng kể so với cửa sổ 48 hoặc 72 giờ. Hệ thống không sử dụng timestamp để sinh số ngẫu nhiên hoặc quyết định giá tức thời.

Kết luận: rủi ro thấp và chấp nhận được. Cần giữ thời hạn đủ dài nếu thay đổi thiết kế sau này.

### 3. Lệnh gọi cấp thấp (`low-level-calls`) - 1 Informational

Slither đánh dấu `.call{value: amount}("")` trong hàm `withdraw`.

Đánh giá thủ công: hợp đồng sử dụng mô hình rút tiền chủ động. Số dư chờ được đặt về `0` trước khi chuyển ETH, hàm có `nonReentrant`, và giao dịch bị hoàn tác nếu chuyển tiền thất bại. Đây là cách phù hợp để gửi ETH tới ví hoặc hợp đồng nhận tiền.

Kết luận: chấp nhận, không cần thay bằng `transfer` hoặc `send`.

### 4. Phiên bản compiler (`solc-version`) - 1 Informational (chỉ có trong report full)

Slither đánh dấu pragma `^0.8.19` vì khoảng phiên bản cho phép có các lỗi compiler đã biết. Dự án luôn biên dịch bằng `solc 0.8.28` (cố định trong `hardhat.config.js`), nên bytecode đã deploy không chịu ảnh hưởng.

Kết luận: chấp nhận cho v1. v1.1 đã cố định `pragma solidity 0.8.28` và không còn cảnh báo này.

## Kết luận chung

- Không có cảnh báo mức High.
- Bốn cảnh báo Medium không thể hiện lỗi bảo mật thực tế sau khi đối chiếu máy trạng thái và logic tính coc tranh chấp.
- Các cảnh báo thời gian có ảnh hưởng thấp vì cửa sổ tính bằng giờ/ngày.
- Luồng rút tiền đã có kiểm soát tái nhập và tuân theo checks-effects-interactions.
- Bộ 60 test hiện tại (50 test case `DeliveryContract_test.js` + 10 test case `BaselineEquivalence_test.js`) đều vượt qua, nhưng Slither và test tự động không thay thế kiểm toán độc lập trước khi triển khai với tài sản thật.
