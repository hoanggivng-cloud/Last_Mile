# Kết quả kiểm thử Hardhat

## Tổng quan

- Ngày chạy: 17/09/2026 (đo lại trên contract frozen final)
- Lệnh: `npm test`
- Kết quả: `60 passing` (50 test case `test/DeliveryContract_test.js` + 10 test case `test/BaselineEquivalence_test.js`)
- Số ca thất bại: `0`

Lưu ý lịch sử: lần đo 14/08/2026 (`35 passing`) đo trên bản trước khi vá dispute bond/Pausable/MAX_PLATFORM_FEE/SPLIT và trước khi thêm bộ test `BaselineEquivalence_test.js`. Danh sách bên dưới đã cập nhật đầy đủ theo bản frozen final hiện tại.

## Phạm vi đã kiểm tra

| Nhóm | Ca kiểm thử |
| --- | --- |
| Khởi tạo | Deploy hợp đồng và kiểm tra địa chỉ |
| Tạo đơn | Tạo đơn, khóa ETH, từ chối giá trị bằng 0 và buyer trùng seller, chốt phí tại thời điểm tạo, revert seller = zero address |
| Phân công | Seller gán shipper, từ chối người gọi không phải seller, địa chỉ shipper không hợp lệ |
| Giao hàng | Happy path đến `COMPLETED`, kiểm tra proof rỗng |
| Timeout | Claim sau 49 giờ, từ chối trước 48 giờ, kiểm tra `canClaimTimeout`, đúng/sau mốc 48h |
| Tranh chấp | Tạo tranh chấp (buyer hoặc shipper), coc tranh chấp đúng/sai mức, nộp bằng chứng, admin xử lý thắng/thua, timeout sau 73 giờ, chia SPLIT |
| Thanh toán | Rút tiền sau khi hoàn thành, chống rút/quyết toán lặp |
| Quyền hạn | Từ chối ETH gửi trực tiếp, từ chối non-owner xử lý tranh chấp, sai buyer/shipper từng bước |
| Coverage bổ sung | Các hàm view/admin còn thiếu và các `orderId` không tồn tại |
| Giá trị biên | Phí 0%/5%, chính xác 48h/72h và sau deadline 1 giây |
| Chống lặp | Rút tiền, quyết toán và chuyển trạng thái kết thúc hai lần (kể cả từ SPLIT) |
| Pausable (cơ chế thoát hiểm) | Chỉ owner pause/unpause, chặn hành động rủi ro mới khi pause, cho phép rút tiền/claim/resolve khi pause |
| Fuzzing bảo toàn quỹ | Bất biến số dư trên nhiều chu kỳ dispute ngẫu nhiên (`resolveDispute`, `claimDisputeTimeout`) |
| Tương đương baseline (`BaselineEquivalence_test.js`) | 10 kịch bản EQ01–EQ10 đối chiếu contract optimized với baseline chưa tối ưu |

## Danh sách ca kiểm thử — `test/DeliveryContract_test.js` (50)

1. TC01 - Deploy thành công, contract có địa chỉ hợp lệ.
2. TC02 - Tạo đơn, khóa ETH và sinh `orderId = 1`.
3. TC03 - Revert khi giá trị thanh toán bằng 0.
4. TC04 - Revert khi buyer trùng seller.
5. TC05 - Gán shipper và chuyển sang `ASSIGNED`.
6. TC06 - Revert khi người gán không phải seller.
7. TC07 - Happy path từ tạo đơn đến hoàn thành (`CREATED -> COMPLETED`).
8. TC08 - Shipper rút tiền sau khi hoàn thành.
9. TC09 - Revert khi proof hash rỗng.
10. TC10 - Claim timeout sau 49 giờ, trạng thái = `COMPLETED`.
11. TC11 - Revert khi claim trước 48 giờ.
12. TC12 - `canClaimTimeout` đổi từ false sang true sau 48h.
13. TC13 - Buyer mở tranh chấp thành công với coc đúng, trạng thái = `DISPUTED`.
14. TC13b - Shipper cũng có thể mở tranh chấp (không còn độc quyền buyer).
15. TC13c - Revert khi người ngoài cuộc mở tranh chấp hoặc gửi sai mức coc.
16. TC14 - Buyer và shipper nộp bằng chứng riêng.
17. TC15 - `resolveDispute(favorBuyer=true)`: buyer thắng, được hoàn tiền + hoàn coc.
18. TC15b - Buyer mở tranh chấp nhưng thua -> mất coc vào tay shipper.
19. TC15c - Shipper mở tranh chấp và thắng -> được hoàn coc cùng amount.
20. TC15d - Shipper mở tranh chấp nhưng thua -> mất coc vào tay buyer.
21. TC16 - Claim dispute timeout sau 73 giờ -> `SPLIT`, chia đôi amount, hoàn coc cho người mở.
22. TC17 - Revert khi gửi ETH trực tiếp.
23. TC18 - Non-owner không thể xử lý tranh chấp.
24. TC19 - `getOrderStatus` trả về đúng trạng thái.
25. TC20 - `canClaimDisputeTimeout` false tại deadline và true sau deadline.
26. TC21 - Phí 0% không làm giảm số tiền đơn hàng.
27. TC22 - Phí tối đa = `MAX_PLATFORM_FEE`, vượt phí và non-owner bị từ chối.
28. TC22b - Phí được chốt tại `createOrder`, không đổi khi `platformFeeRate` thay đổi sau đó.
29. TC23 - Xác nhận giao hàng đúng tại mốc 48 giờ.
30. TC24 - Timeout bị từ chối tại 48 giờ và thành công sau 1 giây.
31. TC25 - Dispute được phép tại 48 giờ và bị từ chối sau đó.
32. TC26 - Dispute timeout bị từ chối tại 72 giờ và thành công sau 1 giây.
33. TC27 - Rút tiền lần hai bị từ chối, không trả lặp.
34. TC28 - `resolveDispute` lần hai bị từ chối và không cộng tiền lặp.
35. TC29 - Không thể chuyển tiếp từ trạng thái `COMPLETED`.
36. TC29b - Không thể chuyển tiếp từ trạng thái `SPLIT` (terminal).
37. TC30 - Evidence sai trạng thái, trái phép hoặc rỗng bị từ chối.
38. TC31 - Delivery timeout không chạy sau khi đơn đã dispute.
39. TC32 - Các hàm có `orderExists` từ chối mã đơn không tồn tại.
40. TC33 - Địa chỉ shipper không hợp lệ và assign lặp bị từ chối.
41. TC34 - Sai buyer hoặc shipper bị từ chối tại từng bước.
42. TC33b - Revert nếu `sellerAddr` là zero address.
43. TC38b - Khi pause: chặn cả `acceptAssignment` và `markDelivered`.
44. TC23b - `confirmDelivery` revert nếu gọi sau khi hết hạn 48h.
45. TC35 - Dispute có lý do rỗng bị từ chối.
46. TC36 - Chỉ owner mới được `pause`/`unpause`.
47. TC37 - Khi pause: chặn các hành động tạo rủi ro mới (`createOrder`, `assignShipper`, `acceptAssignment`, `markDelivered`, `raiseDispute`, `submitEvidence`).
48. TC38 - Khi pause: `withdraw`/`claimTimeout`/`claimDisputeTimeout`/`resolveDispute` vẫn hoạt động (lối thoát hiểm).
49. TC39 - Fuzz `resolveDispute`: tổng `pendingWithdrawals` + phí luôn bằng tổng ETH đã nạp.
50. TC40 - Fuzz `claimDisputeTimeout`: `buyerShare + shipperShare + bond hoàn` luôn = `amount + bond` gốc.

## Danh sách ca kiểm thử — `test/BaselineEquivalence_test.js` (10, TASK 1: tương đương chức năng với baseline)

51. EQ01 - Happy path: create -> assign -> accept -> deliver -> confirm -> withdraw cho kết quả giống hệt nhau giữa contract optimized và baseline.
52. EQ02 - Confirmation timeout: `claimTimeout` cho kết quả giống hệt nhau.
53. EQ03 - Dispute resolve `favorBuyer=true`: buyer thắng, cả amount + bond, giống hệt nhau.
54. EQ04 - Dispute resolve `favorBuyer=false`: shipper thắng, buyer mất coc, giống hệt nhau.
55. EQ05 - Dispute timeout: `claimDisputeTimeout` chia đôi + hoàn coc, giống hệt nhau.
56. EQ06 - Bond accounting: shipper mở tranh chấp và thua -> mất coc vào tay buyer, giống hệt nhau.
57. EQ07 - Platform fee 0%/1%/5%: công thức phí giống hệt nhau.
58. EQ08 - Withdraw hai lần: cả hai contract cùng cho phép lần 1, cùng từ chối lần 2.
59. EQ09 - Unauthorized calls: cùng revert trên cả 5 điểm ủy quyền chính.
60. EQ10 - Pause: cùng chặn `createOrder`/`assignShipper`/`raiseDispute`, cùng cho phép `withdraw`/`claimTimeout` khi pause.

Một khác biệt hành vi không chặn (non-blocking) đã ghi nhận trong EQ09: `raiseDispute` kiểm tra vai trò người gọi trước trạng thái (baseline) so với kiểm tra trạng thái trước vai trò người gọi (bản optimized, qua modifier `inStatus`) — đã chứng minh không ảnh hưởng đến trạng thái cuối hay số dư trong bộ test tương đương.
