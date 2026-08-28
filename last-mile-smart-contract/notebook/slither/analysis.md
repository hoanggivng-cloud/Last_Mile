# Báo cáo phân tích Slither

## Phạm vi

- Hợp đồng chính: `contracts/DeliveryContract.sol`
- Hợp đồng baseline được loại khỏi kết quả chính vì chỉ dùng để so sánh gas.
- Báo cáo chính: `slither-main-report.json`
- Báo cáo đầy đủ: `slither-full-report.json`
- Ngày chạy: 14/08/2026

## Kết quả hợp đồng chính

| Mức độ Slither | Số lượng | Nhóm cảnh báo |
| --- | ---: | --- |
| Medium | 3 | `incorrect-equality` |
| Low | 8 | `timestamp` |
| Informational | 1 | `low-level-calls` |
| High | 0 | Không có |

Tổng cộng có 12 cảnh báo tự động. Qua kiểm tra thủ công, chưa ghi nhận lỗ hổng nghiêm trọng cần chặn triển khai trong phạm vi các cảnh báo này.

## Phân tích cảnh báo

### 1. So sánh bằng tuyệt đối (`incorrect-equality`) - 3 Medium

Slither đánh dấu các phép so sánh trạng thái tại modifier `inStatus`, `canClaimTimeout` và `canClaimDisputeTimeout`.

Đánh giá thủ công: đây là các giá trị `enum` biểu diễn trạng thái hữu hạn của đơn hàng. So sánh bằng là cần thiết để bảo vệ máy trạng thái, không phải phép so sánh số dư hoặc giá trị có thể bị thao túng. Vì vậy ba cảnh báo này được xem là dương tính giả trong ngữ cảnh hiện tại.

Kết luận: chấp nhận, không cần sửa mã.

### 2. Phụ thuộc thời gian khối (`timestamp`) - 8 Low

Các cảnh báo tập trung vào thời hạn xác nhận 48 giờ và thời hạn xử lý tranh chấp 72 giờ, bao gồm `confirmDelivery`, `claimTimeout`, `raiseDispute`, `claimDisputeTimeout` và hai hàm kiểm tra timeout. Slither cũng gắn cờ một số điều kiện địa chỉ trong `assignShipper` và `submitEvidence` khi phân tích luồng điều kiện.

Đánh giá thủ công: validator có thể làm lệch timestamp trong biên độ nhỏ, nhưng không thể tạo chênh lệch đáng kể so với cửa sổ 48 hoặc 72 giờ. Hệ thống không sử dụng timestamp để sinh số ngẫu nhiên hoặc quyết định giá tức thời.

Kết luận: rủi ro thấp và chấp nhận được. Cần giữ thời hạn đủ dài nếu thay đổi thiết kế sau này.

### 3. Lệnh gọi cấp thấp (`low-level-calls`) - 1 Informational

Slither đánh dấu `.call{value: amount}("")` trong hàm `withdraw`.

Đánh giá thủ công: hợp đồng sử dụng mô hình rút tiền chủ động. Số dư chờ được đặt về `0` trước khi chuyển ETH, hàm có `nonReentrant`, và giao dịch bị hoàn tác nếu chuyển tiền thất bại. Đây là cách phù hợp để gửi ETH tới ví hoặc hợp đồng nhận tiền.

Kết luận: chấp nhận, không cần thay bằng `transfer` hoặc `send`.

## Kết luận chung

- Không có cảnh báo mức High.
- Ba cảnh báo Medium không thể hiện lỗi bảo mật thực tế sau khi đối chiếu máy trạng thái.
- Các cảnh báo thời gian có ảnh hưởng thấp vì cửa sổ tính bằng giờ/ngày.
- Luồng rút tiền đã có kiểm soát tái nhập và tuân theo checks-effects-interactions.
- Bộ 35 test hiện tại đều vượt qua, nhưng Slither và test tự động không thay thế kiểm toán độc lập trước khi triển khai với tài sản thật.
