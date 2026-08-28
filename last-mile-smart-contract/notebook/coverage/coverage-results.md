# Kết quả coverage

## Tổng quan

- Ngày chạy: 28/08/2026 (sau đợt vá lỗ hổng dispute/fee/pausable)
- Công cụ: `solidity-coverage 0.8.17`
- Lệnh: `npm run coverage`
- Kết quả test trong lần đo: `47 passing` (35 test case gốc + 12 test case mới cho coc tranh chap, Pausable, chia rủi ro timeout, và fuzzing bảo toàn quỹ)
- Hợp đồng baseline đã được loại bằng `.solcover.js`

| Chỉ số | Đã phủ | Tổng | Tỷ lệ |
| --- | ---: | ---: | ---: |
| Statements | 100% | 100% | 100% |
| Branches | - | - | 92.86% |
| Functions | 100% | 100% | 100% |
| Lines | 100% | 100% | 100% |

## Kết luận

Sau khi hợp đồng được vá (dispute bond, Pausable, MAX_PLATFORM_FEE, trạng thái SPLIT), branch coverage đạt `92.86%`, vẫn vượt yêu cầu tối thiểu `80%`. Không còn hàm hoặc dòng thực thi nào chưa được phủ. Các nhánh chưa phủ còn lại là các đường lỗi hiếm khi kích hoạt trong thực tế (ví dụ reentrancy guard tự bảo vệ, hoặc chuyển ETH cấp thấp thất bại tới một địa chỉ từ chối nhận ETH).

Lưu ý: số liệu `54.31%` từng được trích dẫn trong đợt phản biện là số liệu của một phiên bản hợp đồng cũ hơn; báo cáo này đo trên phiên bản đã vá lỗi hiện tại.

Kết quả máy đọc được lưu tại `coverage.json`. Báo cáo HTML có thể tạo lại trong thư mục gốc `coverage/` bằng lệnh:

```powershell
npm run coverage
```
