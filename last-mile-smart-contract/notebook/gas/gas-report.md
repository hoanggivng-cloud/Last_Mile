# Báo cáo gas

## Tổng quan

Số liệu được ghi nhận khi chạy `npx hardhat test` ngày 17/09/2026, trên contract **frozen final** (60 passing — 50 test case `DeliveryContract_test.js` + 10 test case `BaselineEquivalence_test.js`), với optimizer bật, `runs = 200`, `viaIR = true` và EVM target `paris`. Số liệu 28/08/2026 và 14/08/2026 bên dưới là của các lần đo trước (bản đã vá lỗ hổng và bản trước khi vá), giữ lại để đối chiếu.

| Hàm | Gas trung bình (17/09/2026) | Gas trung bình (28/08/2026) | Gas trung bình (14/08/2026, bản cũ) |
| --- | ---: | ---: | ---: |
| `withdraw` | 30,994 | 30,994 | 30,928 |
| `unpause` | 27,612 | 27,612 | — |
| `pause` | 27,990 | 27,990 | — |
| `setPlatformFeeRate` | 30,984 | 28,414 | 26,429 |
| `submitEvidence` | 55,705 | 55,705 | 53,393 |
| `acceptAssignment` | 57,559 | 57,559 | 55,247 |
| `confirmDelivery` | 62,200 | 62,200 | 62,080 |
| `claimTimeout` | 61,355 | 58,505 | 64,045 |
| `resolveDispute` | 73,320 | 73,325 | 66,470 |
| `assignShipper` | 76,937 | 76,937 | 74,625 |
| `claimDisputeTimeout` | 95,510 | 95,510 | 64,127 |
| `markDelivered` | 105,769 | 105,769 | 103,502 |
| `raiseDispute` | 132,186 | 132,489 | 81,445 |
| `createOrder` | 251,375 | 250,961 | 254,307 |

Số liệu 17/09/2026 khớp với bản 28/08/2026 (cùng contract frozen final, chưa đổi business logic kể từ commit `01c12885`), chênh lệch nhỏ ở `claimTimeout`/`raiseDispute`/`setPlatformFeeRate`/`createOrder` do đây là **trung bình cộng theo lượt gọi trong bộ test** (phụ thuộc input/nhánh mỗi ca test đi qua), không phải benchmark một-lần-gọi-mỗi-hàm. Benchmark một-lần-gọi-mỗi-hàm có kiểm soát nằm ở bảng "So sánh baseline" bên dưới, dùng cho manuscript.

`raiseDispute` và `claimDisputeTimeout` tăng gas rõ rệt so với bản 14/08 vì giờ ghi thêm 2 field (`disputeInitiator`, `disputeBond`) và xử lý logic chia sẻ/tịch thu coc tranh chấp — đây là chi phí gas thật của tính năng bảo mật mới (chống dispute vô căn cứ), không phải hồi quy hiệu năng.

## So sánh baseline (chưa tối ưu) vs optimized

Đo bằng `npm run measure:gas` (một lần gọi mỗi hàm, cùng lifecycle, cùng tham số) trên **cùng một bộ tính năng** ở cả hai hợp đồng — xem `contracts/DeliveryContractBaseline.sol` và biểu đồ `docs/figures/fig4_gas.png` (tạo bởi `scripts/figures/fig4_gas.py`).

| Hàm | Baseline | Optimized | Tiết kiệm |
| --- | ---: | ---: | ---: |
| `createOrder` | 260,765 | 261,605 | -0.3% (coi như bằng nhau) |
| `assignShipper` | 116,260 | 76,937 | 33.8% |
| `acceptAssignment` | 96,867 | 57,559 | 40.6% |
| `markDelivered` | 140,572 | 105,769 | 24.8% |
| `confirmDelivery` | 99,416 | 62,200 | 37.4% |
| `claimTimeout` | 101,429 | 64,205 | 36.7% |
| `raiseDispute` | 161,019 | 130,559 | 18.9% |
| `submitEvidence` | 96,118 | 54,614 | 43.2% |
| `resolveDispute` | 91,349 | 56,253 | 38.4% |
| `claimDisputeTimeout` | 111,406 | 78,410 | 29.6% |
| `withdraw` | 30,994 | 30,994 | 0% (code giống hệt) |

## Triển khai

- Gas triển khai ghi nhận (17/09/2026, khớp bản 28/08/2026): `2,824,141` (`DeliveryContract`), tỷ lệ `4.7%` so với block gas limit trong báo cáo.
- Gas triển khai bản cũ (14/08/2026): `2,514,617` (`4.2%`).
- Bytecode `DeliveryContract.sol`: `12,506` / `24,576` bytes giới hạn EIP-170 (~51%, an toàn triển khai testnet/mainnet).
- Bytecode `DeliveryContractBaseline.sol`: vượt EIP-170 (dùng để đo gas local qua `hardhat.measure.config.js` với `allowUnlimitedContractSize: true`), **không** deploy được lên Sepolia/mainnet — đây là chủ đích của baseline, không phải lỗi.

## Lưu ý

Số liệu gas phụ thuộc compiler, cấu hình optimizer, dữ liệu đầu vào và mạng triển khai. Khi thay đổi mã hợp đồng hoặc cấu hình Hardhat, cần chạy lại `npm test` (bảng "Tổng quan") và `npm run measure:gas` (bảng "So sánh baseline") rồi cập nhật file này.

## Phụ lục A — Chi tiết 30 giao dịch đo trên Sepolia

Bảng dưới đây công bố toàn bộ 30 giao dịch của thí nghiệm latency chính thức trên Ethereum Sepolia (`chainId = 11155111`), chạy ngày 28/08/2026 (block 11,586,740–11,587,540). Tất cả giao dịch đều gọi `createOrder` tới **contract final** `0x81578Eb0824ba615bfA17C3d0111c2686D0BA638`, yêu cầu 1 confirmation và đều có trạng thái `success`. Transaction hash được giữ nguyên đầy đủ (`0x` + 64 ký tự hex) và liên kết trực tiếp tới Sepolia Etherscan.

- Dữ liệu máy đọc: [`sepolia-latency-30.csv`](../latency/sepolia-30-controlled/sepolia-latency-30.csv) và [`sepolia-latency-30.json`](../latency/sepolia-30-controlled/sepolia-latency-30.json).
- Thống kê tái lập: [`sepolia-latency-stats.json`](../latency/sepolia-30-controlled/sepolia-latency-stats.json).
- Kiểm tra toàn vẹn: 30/30 giao dịch thành công, 30 hash duy nhất, không có hash sai định dạng, cả 30 đều tới contract final.
- Độ trễ toàn phần: trung bình `13.696 s`, trung vị `12.139 s`, SD (tổng thể) `7.149 s`, nhỏ nhất `3.636 s`, lớn nhất `38.152 s`.
- Bộ dữ liệu chạy lại ngày 16/09/2026 trên contract **cũ** `0xf200…030d` (bytecode khác bản final) được tách riêng tại [`sepolia-30-old-contract-0xf200-20260916/`](../latency/sepolia-30-old-contract-0xf200-20260916/) và **không** dùng trong kết quả.

| STT | Transaction hash (đầy đủ) | Trạng thái | Block | Gửi lúc (UTC) | Receipt lúc (UTC) | Gas used | Effective gas price (Gwei) | Tổng độ trễ (s) | Order ID |
| ---: | --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| 1 | [0x6aa4565f9132d5702e95fa0c70d7d117eb3440499aeeb2cefcc057b516e00b73](https://sepolia.etherscan.io/tx/0x6aa4565f9132d5702e95fa0c70d7d117eb3440499aeeb2cefcc057b516e00b73) | success | 11586740 | 2026-08-28T19:00:52.343Z | 2026-08-28T19:01:03.010Z | 271939 | 1.118855 | 10.667 | 3 |
| 2 | [0x46f160a55be5d29e8d230b15c8c884d1858b01b05561fa841b9ca6ec961891db](https://sepolia.etherscan.io/tx/0x46f160a55be5d29e8d230b15c8c884d1858b01b05561fa841b9ca6ec961891db) | success | 11586751 | 2026-08-28T19:02:59.997Z | 2026-08-28T19:03:14.817Z | 271939 | 1.063045 | 14.82 | 4 |
| 3 | [0x93bd241d4760fbded98d7afdba52b44f2352791306aac1c6bcaf4b3f9fb9e4f0](https://sepolia.etherscan.io/tx/0x93bd241d4760fbded98d7afdba52b44f2352791306aac1c6bcaf4b3f9fb9e4f0) | success | 11586762 | 2026-08-28T19:05:04.359Z | 2026-08-28T19:05:27.245Z | 271939 | 1.088781 | 22.886 | 5 |
| 4 | [0x74c97f5acf26d22a9cb3565127e0209d956976cf7c155aecf4b03dd141db98b6](https://sepolia.etherscan.io/tx/0x74c97f5acf26d22a9cb3565127e0209d956976cf7c155aecf4b03dd141db98b6) | success | 11586781 | 2026-08-28T19:09:05.501Z | 2026-08-28T19:09:14.226Z | 271939 | 1.123782 | 8.725 | 6 |
| 5 | [0xd8a0fcd21dee0947643058a544e2f61ffbb526a31298b230c3658f8cb715f8d5](https://sepolia.etherscan.io/tx/0xd8a0fcd21dee0947643058a544e2f61ffbb526a31298b230c3658f8cb715f8d5) | success | 11586809 | 2026-08-28T19:14:35.817Z | 2026-08-28T19:15:13.969Z | 271939 | 1.123932 | 38.152 | 7 |
| 6 | [0xa16d61ce8ebe388948a9fbb5e034364863eeddbf394c94d1f147b13eaf3eaadf](https://sepolia.etherscan.io/tx/0xa16d61ce8ebe388948a9fbb5e034364863eeddbf394c94d1f147b13eaf3eaadf) | success | 11586848 | 2026-08-28T19:22:48.378Z | 2026-08-28T19:23:01.941Z | 271939 | 1.098048 | 13.563 | 8 |
| 7 | [0x2432436846a2bfebef9cbda44dc6d15a0d1e732f513a93da7b0d1acc8427d718](https://sepolia.etherscan.io/tx/0x2432436846a2bfebef9cbda44dc6d15a0d1e732f513a93da7b0d1acc8427d718) | success | 11586863 | 2026-08-28T19:25:55.225Z | 2026-08-28T19:26:01.584Z | 271939 | 1.028317 | 6.359 | 9 |
| 8 | [0x8eb8fb30f43f4c645c1d7b80b7573d40daf2b8d7cd7a48cb6178d1de7cb45995](https://sepolia.etherscan.io/tx/0x8eb8fb30f43f4c645c1d7b80b7573d40daf2b8d7cd7a48cb6178d1de7cb45995) | success | 11586910 | 2026-08-28T19:35:17.304Z | 2026-08-28T19:35:38.861Z | 271939 | 1.078633 | 21.557 | 10 |
| 9 | [0x7d07b0b4d52876e5917c3c830bf827caadab927fab3d84a24a369ebe23c3fdf7](https://sepolia.etherscan.io/tx/0x7d07b0b4d52876e5917c3c830bf827caadab927fab3d84a24a369ebe23c3fdf7) | success | 11586933 | 2026-08-28T19:40:23.170Z | 2026-08-28T19:40:26.805Z | 271939 | 1.123007 | 3.636 | 11 |
| 10 | [0x169c87df31424f9a85ff6b8c927a29aae411c143c174275bbd2654aa2eb14356](https://sepolia.etherscan.io/tx/0x169c87df31424f9a85ff6b8c927a29aae411c143c174275bbd2654aa2eb14356) | success | 11586969 | 2026-08-28T19:47:34.317Z | 2026-08-28T19:47:50.707Z | 271951 | 1.081012 | 16.39 | 12 |
| 11 | [0x8e8bd6b599f2d208239de5d575a28c2ea087b700be23a9ed73923d5c7f841c7a](https://sepolia.etherscan.io/tx/0x8e8bd6b599f2d208239de5d575a28c2ea087b700be23a9ed73923d5c7f841c7a) | success | 11586988 | 2026-08-28T19:51:37.899Z | 2026-08-28T19:51:49.775Z | 271951 | 1.014766 | 11.876 | 13 |
| 12 | [0x4ec80d559a4bedda912a8bbb7fab88ab90c94248bdacb4e17a990d77bbd6347f](https://sepolia.etherscan.io/tx/0x4ec80d559a4bedda912a8bbb7fab88ab90c94248bdacb4e17a990d77bbd6347f) | success | 11587031 | 2026-08-28T20:00:01.296Z | 2026-08-28T20:00:26.832Z | 271951 | 1.105356 | 25.537 | 14 |
| 13 | [0x499779118c1d3fdd4b778109e1d8f4ddea60ed3a439b81669d24d1e4ffb7954e](https://sepolia.etherscan.io/tx/0x499779118c1d3fdd4b778109e1d8f4ddea60ed3a439b81669d24d1e4ffb7954e) | success | 11587069 | 2026-08-28T20:07:58.871Z | 2026-08-28T20:08:25.814Z | 271951 | 1.047464 | 26.943 | 15 |
| 14 | [0x8692809ba92164970b2fbbdb4529e5c9805d2eb6bd1b4c9cf2b05b646735499f](https://sepolia.etherscan.io/tx/0x8692809ba92164970b2fbbdb4529e5c9805d2eb6bd1b4c9cf2b05b646735499f) | success | 11587110 | 2026-08-28T20:17:01.591Z | 2026-08-28T20:17:14.707Z | 271951 | 1.069247 | 13.116 | 16 |
| 15 | [0x2e21b10a2b7f0d760285b5c4fb7e3985c909072139f28fa39177813a360131e2](https://sepolia.etherscan.io/tx/0x2e21b10a2b7f0d760285b5c4fb7e3985c909072139f28fa39177813a360131e2) | success | 11587142 | 2026-08-28T20:23:41.422Z | 2026-08-28T20:23:50.519Z | 271951 | 1.004134 | 9.097 | 17 |
| 16 | [0x1eb50de36b5e1679bb12cae242d51bea39dc875e99e0449b46d3715dfba8c7be](https://sepolia.etherscan.io/tx/0x1eb50de36b5e1679bb12cae242d51bea39dc875e99e0449b46d3715dfba8c7be) | success | 11587154 | 2026-08-28T20:25:57.305Z | 2026-08-28T20:26:14.822Z | 271951 | 1.071642 | 17.517 | 18 |
| 17 | [0x8d10bb3f9d5ab8117bdf26b4a0b705e1e4dca8739b1f3ec216626eab263412e7](https://sepolia.etherscan.io/tx/0x8d10bb3f9d5ab8117bdf26b4a0b705e1e4dca8739b1f3ec216626eab263412e7) | success | 11587187 | 2026-08-28T20:32:51.997Z | 2026-08-28T20:33:02.024Z | 271951 | 1.025194 | 10.027 | 19 |
| 18 | [0x34e8f4f7cbfbed00ff4972071c23a4f707564507c08463e809e802e8d2ca8892](https://sepolia.etherscan.io/tx/0x34e8f4f7cbfbed00ff4972071c23a4f707564507c08463e809e802e8d2ca8892) | success | 11587225 | 2026-08-28T20:40:33.438Z | 2026-08-28T20:40:38.916Z | 271951 | 1.030337 | 5.478 | 20 |
| 19 | [0xe273ee924a9534bfb7b68a319264f6cf95965bc642f02629b707f4081184595f](https://sepolia.etherscan.io/tx/0xe273ee924a9534bfb7b68a319264f6cf95965bc642f02629b707f4081184595f) | success | 11587273 | 2026-08-28T20:49:58.941Z | 2026-08-28T20:50:14.409Z | 271951 | 1.088057 | 15.468 | 21 |
| 20 | [0xdf1d43ab37aed3d8396a55ee0243c1f300aec4faf4262fe30b0d8dfc332a2d08](https://sepolia.etherscan.io/tx/0xdf1d43ab37aed3d8396a55ee0243c1f300aec4faf4262fe30b0d8dfc332a2d08) | success | 11587289 | 2026-08-28T20:53:33.403Z | 2026-08-28T20:53:40.362Z | 271951 | 1.121896 | 6.959 | 22 |
| 21 | [0x7d6763497935e3be57e9694cca3a3c1a38d1f049afc0ca1dd61e3f545aba8cff](https://sepolia.etherscan.io/tx/0x7d6763497935e3be57e9694cca3a3c1a38d1f049afc0ca1dd61e3f545aba8cff) | success | 11587317 | 2026-08-28T20:59:04.834Z | 2026-08-28T20:59:14.556Z | 271951 | 1.038137 | 9.722 | 23 |
| 22 | [0x62392b94868bf57bf2172c7b75971fbbba9c250fe74e1fb4c73a423cc91d05a1](https://sepolia.etherscan.io/tx/0x62392b94868bf57bf2172c7b75971fbbba9c250fe74e1fb4c73a423cc91d05a1) | success | 11587355 | 2026-08-28T21:07:01.946Z | 2026-08-28T21:07:14.880Z | 271951 | 1.006817 | 12.934 | 24 |
| 23 | [0x58d5f84d91d0bd1991107f6cf10f5d69aec460920f70c9c0e795d0fd0ac6a196](https://sepolia.etherscan.io/tx/0x58d5f84d91d0bd1991107f6cf10f5d69aec460920f70c9c0e795d0fd0ac6a196) | success | 11587371 | 2026-08-28T21:10:28.962Z | 2026-08-28T21:10:38.724Z | 271951 | 1.0205 | 9.762 | 25 |
| 24 | [0xaf912988cf71609485924d6f8a99fd81c284955a9187f7629b00660cdc01ab38](https://sepolia.etherscan.io/tx/0xaf912988cf71609485924d6f8a99fd81c284955a9187f7629b00660cdc01ab38) | success | 11587394 | 2026-08-28T21:15:14.081Z | 2026-08-28T21:15:27.019Z | 271951 | 1.015543 | 12.939 | 26 |
| 25 | [0x85afaffd4b6e68881bd848b9490bb45bd45a50a75c11e500852f1d7c63de918d](https://sepolia.etherscan.io/tx/0x85afaffd4b6e68881bd848b9490bb45bd45a50a75c11e500852f1d7c63de918d) | success | 11587406 | 2026-08-28T21:17:34.246Z | 2026-08-28T21:17:49.815Z | 271951 | 1.070971 | 15.568 | 27 |
| 26 | [0x00bc360bdfd495489d0832d38dfc57eb761b4e2ccbfb1f2ff9f62deb68a79d78](https://sepolia.etherscan.io/tx/0x00bc360bdfd495489d0832d38dfc57eb761b4e2ccbfb1f2ff9f62deb68a79d78) | success | 11587422 | 2026-08-28T21:20:49.190Z | 2026-08-28T21:21:01.594Z | 271951 | 1.023905 | 12.403 | 28 |
| 27 | [0xb05980c3aace94cd4be36c41c9c0923caf9a28e6a648e51a185d8047a57c2bbf](https://sepolia.etherscan.io/tx/0xb05980c3aace94cd4be36c41c9c0923caf9a28e6a648e51a185d8047a57c2bbf) | success | 11587468 | 2026-08-28T21:30:04.295Z | 2026-08-28T21:30:14.569Z | 271951 | 1.121251 | 10.274 | 29 |
| 28 | [0x519b91b3e4a77a6ea3c08bbf1534532791330ac65b2fad077be1a20d4fd9a162](https://sepolia.etherscan.io/tx/0x519b91b3e4a77a6ea3c08bbf1534532791330ac65b2fad077be1a20d4fd9a162) | success | 11587488 | 2026-08-28T21:34:04.674Z | 2026-08-28T21:34:13.531Z | 271951 | 1.123275 | 8.857 | 30 |
| 29 | [0x8b7bf513879951efcb65951876eee0e57a062be0a30a19df76b22bb28146c1b8](https://sepolia.etherscan.io/tx/0x8b7bf513879951efcb65951876eee0e57a062be0a30a19df76b22bb28146c1b8) | success | 11587510 | 2026-08-28T21:38:53.836Z | 2026-08-28T21:39:02.250Z | 271951 | 1.04616 | 8.414 | 31 |
| 30 | [0x2fa0c04506f3525ffe7ccd41402d921d00c00239f69a399e499471478874461c](https://sepolia.etherscan.io/tx/0x2fa0c04506f3525ffe7ccd41402d921d00c00239f69a399e499471478874461c) | success | 11587540 | 2026-08-28T21:44:50.112Z | 2026-08-28T21:45:01.348Z | 271951 | 1.123781 | 11.236 | 32 |

> Lưu ý phạm vi: phụ lục này là dữ liệu giao dịch `createOrder` trên testnet dùng cho phép đo độ trễ và khả năng kiểm chứng on-chain. Nó không thay thế bảng gas theo từng hàm ở phần đầu, vốn được thu bằng Hardhat trong môi trường local có kiểm soát.
