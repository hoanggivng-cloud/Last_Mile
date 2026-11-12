# Phân tích kết quả độ trễ Sepolia

> **Dữ liệu thăm dò cũ — không dùng làm kết quả.** Phiên này chạy ngày 15/08/2026 trên contract cũ `0xf20030705792600068ecc46F6f951c37FEDc030d` (bytecode 11,074 byte, trước khi khóa protocol), bằng `scripts/measure-performance.js`, khoảng nghỉ 60 s ± 15 s. Kết quả chính thức của v1 là thí nghiệm n=30 trên contract final `0x8157…A638` trong [`sepolia-30-controlled/`](sepolia-30-controlled/) (mean 13.696 s, P95 26.31 s). Số liệu v1.1: [`../COMPARISON_v1_v1.1.md`](../COMPARISON_v1_v1.1.md).

## Tóm tắt phiên đo

| Thuộc tính | Kết quả |
| --- | ---: |
| Mạng | Sepolia (`11155111`) |
| Hàm được đo | `DeliveryContract.createOrder` |
| Số lần thử | 50 |
| Mẫu thành công hợp lệ | 49 |
| Mẫu lỗi | 1 (`ConnectTimeoutError`, mẫu 8) |
| Tỷ lệ thành công của phép đo | 98% |
| Lỗi RPC nền đã phục hồi | 2 |
| Số lần tiếp tục phiên | 1 |

49 mẫu thành công nằm trong phạm vi khuyến nghị 30-50 mẫu. Nếu tiêu chí bắt
buộc đúng 50 giao dịch thành công thì phiên này còn thiếu một mẫu hợp lệ; nếu
tiêu chí là 50 lần thử thì yêu cầu đã được đáp ứng.

## Thống kê độ trễ

Đơn vị là giây, tính từ lúc script bắt đầu gửi `createOrder` đến khi nhận
receipt đủ một confirmation. Phân vị chỉ tính trên 49 mẫu thành công.

| Chỉ số | Kết quả | Ý nghĩa |
| --- | ---: | --- |
| Min | 3.636 | Giao dịch nhanh nhất |
| Average | 11.932 | Trung bình cộng của 49 mẫu |
| Median / P50 | 11.330 | 50% mẫu hoàn tất không quá mức này |
| P75 | 14.472 | 75% mẫu hoàn tất không quá mức này |
| P90 | 18.932 | 90% mẫu hoàn tất không quá mức này |
| P95 | 24.689 | 95% mẫu hoàn tất không quá mức này |
| P99 | 27.421 | 99% mẫu hoàn tất không quá mức này theo nội suy |
| Max | 29.134 | Giao dịch chậm nhất |
| Độ lệch chuẩn | 5.843 | Độ trễ dao động tương đối rõ giữa các mẫu |

Average cao hơn median và có một số mẫu 25-29 giây, cho thấy phân bố lệch về
phía các giao dịch chậm. Vì vậy median và P95 mô tả trải nghiệm tốt hơn nếu
chỉ báo cáo average.

## Phân bố tích lũy

| Ngưỡng | Số mẫu | Tỷ lệ trên 49 mẫu thành công |
| --- | ---: | ---: |
| Không quá 5 giây | 4 | 8.2% |
| Không quá 10 giây | 20 | 40.8% |
| Không quá 15 giây | 39 | 79.6% |
| Không quá 20 giây | 44 | 89.8% |
| Không quá 25 giây | 46 | 93.9% |
| Trên 25 giây | 3 | 6.1% |

Thời gian gửi giao dịch lên RPC trung bình là 1.453 giây, trong khi độ trễ
end-to-end trung bình là 11.932 giây. Dữ liệu này gợi ý phần lớn thời gian nằm
ở khâu chờ giao dịch được đưa vào block và nhận confirmation, không phải ở
thao tác gửi yêu cầu ban đầu.

## Kết luận

- Trải nghiệm điển hình trên Sepolia: khoảng 11.33 giây.
- 9 trên 10 giao dịch thành công: không quá 18.932 giây.
- 95% giao dịch thành công: không quá 24.689 giây.
- 49 giao dịch có receipt đều thành công; mẫu lỗi duy nhất không có tx hash và
  là lỗi kết nối RPC, không phải revert của smart contract.
- Tỷ lệ 98% phản ánh độ tin cậy của cả RPC và quy trình đo, không nên dùng như
  SLA của contract nếu chưa có ngưỡng nghiệp vụ được phê duyệt.

Câu tóm tắt có thể dùng trong báo cáo: **Trên Sepolia, `createOrder` đạt median
11.330 giây, P95 24.689 giây và tỷ lệ đo thành công 98% (49/50 lần thử).**
