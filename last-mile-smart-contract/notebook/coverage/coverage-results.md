# Kết quả coverage

## Tổng quan

- Ngày chạy: 17/09/2026 (đo lại trên contract frozen final — khớp số liệu `FREEZE_SNAPSHOT.md`)
- Công cụ: `solidity-coverage 0.8.17`
- Lệnh: `npm run coverage`
- Kết quả test trong lần đo: `60 passing` (50 test case `DeliveryContract_test.js` + 10 test case `BaselineEquivalence_test.js` EQ01–EQ10)
- Hợp đồng baseline đã được loại bằng `.solcover.js`

| Chỉ số | Đã phủ | Tổng | Tỷ lệ |
| --- | ---: | ---: | ---: |
| Statements | 77 | 77 | 100% |
| Branches | 134 | 140 | 95.71% |
| Functions | 26 | 26 | 100% |
| Lines | 77 | 77 | 100% |

## Kết luận

Trên contract frozen final, branch coverage đạt `95.71%` (134/140), vượt yêu cầu tối thiểu `80%`. Không còn hàm hoặc dòng thực thi nào chưa được phủ (`npm run coverage:summary` không liệt kê hàm hoặc dòng nào chưa phủ). 6 nhánh chưa phủ còn lại là các đường lỗi hiếm khi kích hoạt trong thực tế (ví dụ reentrancy guard tự bảo vệ, hoặc chuyển ETH cấp thấp thất bại tới một địa chỉ từ chối nhận ETH).

Lưu ý lịch sử: số liệu `92.86%` (47 passing, đo 28/08/2026) và `54.31%` từng được trích dẫn trong các đợt đo trước là số liệu của phiên bản hợp đồng cũ hơn hoặc trước khi bổ sung 3 test case đóng branch gap (TC33b/TC38b/TC23b) và 10 test case `BaselineEquivalence_test.js`; báo cáo này đo trên phiên bản đã khóa protocol (frozen final) hiện tại.

Kết quả máy đọc được lưu tại `coverage.json`. Báo cáo HTML có thể tạo lại trong thư mục gốc `coverage/` bằng lệnh:

```powershell
npm run coverage
```
