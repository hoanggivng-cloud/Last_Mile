# Kết quả kiểm thử Hardhat

## Tổng quan

- Ngày chạy: 14/08/2026
- Lệnh: `npm test`
- Kết quả: `35 passing`
- Số ca thất bại: `0`

## Phạm vi đã kiểm tra

| Nhóm | Ca kiểm thử |
| --- | --- |
| Khởi tạo | Deploy hợp đồng và kiểm tra địa chỉ |
| Tạo đơn | Tạo đơn, khóa ETH, từ chối giá trị bằng 0 và buyer trùng seller |
| Phân công | Seller gán shipper, từ chối người gọi không phải seller |
| Giao hàng | Happy path đến `COMPLETED`, kiểm tra proof rỗng |
| Timeout | Claim sau 49 giờ, từ chối trước 48 giờ, kiểm tra `canClaimTimeout` |
| Tranh chấp | Tạo tranh chấp, nộp bằng chứng, admin xử lý, timeout sau 73 giờ |
| Thanh toán | Shipper rút tiền sau khi hoàn thành |
| Quyền hạn | Từ chối ETH gửi trực tiếp và từ chối non-owner xử lý tranh chấp |
| Coverage bổ sung | Ba hàm view/admin còn thiếu và các `orderId` không tồn tại |
| Giá trị biên | Phí 0%/5%, chính xác 48h/72h và sau deadline 1 giây |
| Chống lặp | Rút tiền, quyết toán và chuyển trạng thái kết thúc hai lần |

## Danh sách ca kiểm thử

1. TC01 - Deploy thành công.
2. TC02 - Tạo đơn, khóa ETH và sinh `orderId = 1`.
3. TC03 - Revert khi giá trị thanh toán bằng 0.
4. TC04 - Revert khi buyer trùng seller.
5. TC05 - Gán shipper và chuyển sang `ASSIGNED`.
6. TC06 - Revert khi người gán không phải seller.
7. TC07 - Happy path từ tạo đơn đến hoàn thành.
8. TC08 - Shipper rút tiền sau khi hoàn thành.
9. TC09 - Revert khi proof hash rỗng.
10. TC10 - Claim timeout sau 49 giờ.
11. TC11 - Revert khi claim trước 48 giờ.
12. TC12 - `canClaimTimeout` đổi từ false sang true.
13. TC13 - Buyer tạo tranh chấp.
14. TC14 - Buyer và shipper nộp bằng chứng riêng.
15. TC15 - Admin xử lý tranh chấp có lợi cho buyer.
16. TC16 - Claim dispute timeout sau 73 giờ.
17. TC17 - Revert khi gửi ETH trực tiếp.
18. TC18 - Non-owner không thể xử lý tranh chấp.
19. TC19 - `getOrderStatus` trả về đúng trạng thái.
20. TC20 - `canClaimDisputeTimeout` tại và sau deadline.
21. TC21 - Phí 0% không làm giảm số tiền đơn hàng.
22. TC22 - Phí tối đa 5%, vượt phí và non-owner bị từ chối.
23. TC23 - Xác nhận giao hàng đúng tại mốc 48 giờ.
24. TC24 - Timeout bị từ chối tại 48 giờ và thành công sau 1 giây.
25. TC25 - Dispute được phép tại 48 giờ và bị từ chối sau đó.
26. TC26 - Dispute timeout bị từ chối tại 72 giờ và thành công sau 1 giây.
27. TC27 - Rút tiền lần hai bị từ chối.
28. TC28 - Quyết toán tranh chấp lần hai bị từ chối và không cộng tiền lặp.
29. TC29 - Không thể chuyển tiếp từ trạng thái `COMPLETED`.
30. TC30 - Evidence sai trạng thái, trái phép hoặc rỗng bị từ chối.
31. TC31 - Delivery timeout không chạy sau khi đơn đã dispute.
32. TC32 - Các hàm có `orderExists` từ chối mã đơn không tồn tại.
33. TC33 - Địa chỉ shipper không hợp lệ và assign lặp bị từ chối.
34. TC34 - Sai buyer hoặc shipper bị từ chối tại từng bước.
35. TC35 - Dispute có lý do rỗng bị từ chối.
