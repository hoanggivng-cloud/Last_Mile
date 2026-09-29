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

Đo bằng `npm run measure:gas` (một lần gọi mỗi hàm, cùng lifecycle, cùng tham số) trên **cùng một bộ tính năng** ở cả hai hợp đồng — xem `contracts/DeliveryContractBaseline.sol` và biểu đồ `docs/images/gas-per-function.png`.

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

Bảng dưới đây công bố toàn bộ 30 giao dịch của phép đo có kiểm soát trên Ethereum Sepolia (`chainId = 11155111`). Tất cả giao dịch đều gọi `createOrder` tới contract `0xf20030705792600068ecc46F6f951c37FEDc030d`, yêu cầu 1 confirmation và đều có trạng thái `success`. Transaction hash được giữ nguyên đầy đủ (`0x` + 64 ký tự hex) và liên kết trực tiếp tới Sepolia Etherscan; không dùng dạng rút gọn.

- Dữ liệu máy đọc: [`sepolia-latency-30.csv`](../latency/sepolia-30-controlled/sepolia-latency-30.csv) và [`sepolia-latency-30.json`](../latency/sepolia-30-controlled/sepolia-latency-30.json).
- Thống kê tái lập: [`sepolia-latency-stats.json`](../latency/sepolia-30-controlled/sepolia-latency-stats.json).
- Kiểm tra toàn vẹn tại thời điểm cập nhật: 30/30 giao dịch thành công, 30 hash duy nhất, không có hash sai định dạng.
- Độ trễ toàn phần: trung bình `12.046 s`, trung vị `10.718 s`, nhỏ nhất `2.054 s`, lớn nhất `33.894 s`.
- Cảnh báo provenance: bộ dữ liệu hiện tại được tạo lại ngày 16/09/2026 sau mốc “freeze” ban đầu và dùng địa chỉ cũ `0xf200...030d`, không phải địa chỉ triển khai final `0x81578...A638` ghi trong notebook tổng hợp. Bảng này công bố trung thực artifact đang có trong kho mã nguồn nhưng **không nên được gọi là bộ số liệu frozen-final** cho đến khi chọn lại run có thẩm quyền và khóa dữ liệu. Xem [`FINAL_ARTIFACT_MANIFEST.md` §7](../FINAL_ARTIFACT_MANIFEST.md).

| STT | Transaction hash (đầy đủ) | Trạng thái | Block | Gửi lúc (UTC) | Receipt lúc (UTC) | Gas used | Effective gas price (Gwei) | Tổng độ trễ (s) | Order ID |
| ---: | --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| 1 | [0x3a52fb9cee9671e54d6d559890da87b5b6002998939abb1974ccc804d9fb88f7](https://sepolia.etherscan.io/tx/0x3a52fb9cee9671e54d6d559890da87b5b6002998939abb1974ccc804d9fb88f7) | success | 11717005 | 2026-09-16T13:20:32.979Z | 2026-09-16T13:20:45.016Z | 267028 | 1.203395 | 12.037 | 52 |
| 2 | [0x09de3a95d14b7ed5320b9dbba9b4888a13793fa2d817eb4d72c959c72697a68c](https://sepolia.etherscan.io/tx/0x09de3a95d14b7ed5320b9dbba9b4888a13793fa2d817eb4d72c959c72697a68c) | success | 11717053 | 2026-09-16T13:30:26.621Z | 2026-09-16T13:30:33.956Z | 267028 | 1.096266 | 7.335 | 53 |
| 3 | [0x41fb8980e913d3c1f4044211a5dfb302913446b59b64153504c2d63cdfc5c449](https://sepolia.etherscan.io/tx/0x41fb8980e913d3c1f4044211a5dfb302913446b59b64153504c2d63cdfc5c449) | success | 11717090 | 2026-09-16T13:38:13.642Z | 2026-09-16T13:38:21.463Z | 267028 | 1.005994 | 7.821 | 54 |
| 4 | [0x3311ce5e0424631853a1ce6e40014a69551ed46c40c1e73e9a237fbcb46fcdfe](https://sepolia.etherscan.io/tx/0x3311ce5e0424631853a1ce6e40014a69551ed46c40c1e73e9a237fbcb46fcdfe) | success | 11717118 | 2026-09-16T13:44:11.551Z | 2026-09-16T13:44:21.139Z | 267028 | 1.318772 | 9.588 | 55 |
| 5 | [0x7011b063b5b12cbf31c76a40c4283e4029b29506a4f08c16620d50fa5b980066](https://sepolia.etherscan.io/tx/0x7011b063b5b12cbf31c76a40c4283e4029b29506a4f08c16620d50fa5b980066) | success | 11717129 | 2026-09-16T13:46:22.648Z | 2026-09-16T13:46:33.339Z | 267028 | 1.255424 | 10.691 | 56 |
| 6 | [0x36572783f2f19dcc448b6adea822d4c9f2476926b5183e16fe581a37efa07e70](https://sepolia.etherscan.io/tx/0x36572783f2f19dcc448b6adea822d4c9f2476926b5183e16fe581a37efa07e70) | success | 11717153 | 2026-09-16T13:51:27.776Z | 2026-09-16T13:51:33.600Z | 267028 | 1.120591 | 5.824 | 57 |
| 7 | [0xcd650b391e71091b3f24b15d63f1e26bfb3c1b2c391723a536f310f145187766](https://sepolia.etherscan.io/tx/0xcd650b391e71091b3f24b15d63f1e26bfb3c1b2c391723a536f310f145187766) | success | 11717168 | 2026-09-16T13:54:22.869Z | 2026-09-16T13:54:46.530Z | 267028 | 1.157169 | 23.662 | 58 |
| 8 | [0x947b2fa37902920c4f8f28844e8a79be798c8d8f0fe0af9765223efb065ebff8](https://sepolia.etherscan.io/tx/0x947b2fa37902920c4f8f28844e8a79be798c8d8f0fe0af9765223efb065ebff8) | success | 11717188 | 2026-09-16T13:58:54.778Z | 2026-09-16T13:59:10.424Z | 267028 | 1.102876 | 15.646 | 59 |
| 9 | [0xb366e6514bbc36a3b0e4dc54da801bc0bf66352ccb4872db5e533519234985b1](https://sepolia.etherscan.io/tx/0xb366e6514bbc36a3b0e4dc54da801bc0bf66352ccb4872db5e533519234985b1) | success | 11717217 | 2026-09-16T14:04:59.064Z | 2026-09-16T14:05:32.958Z | 267028 | 1.0789 | 33.894 | 60 |
| 10 | [0x7f4afae35db632242574493b875cfb5c63d354ab30fbf9fcfbfc31271c1e2555](https://sepolia.etherscan.io/tx/0x7f4afae35db632242574493b875cfb5c63d354ab30fbf9fcfbfc31271c1e2555) | success | 11717239 | 2026-09-16T14:10:02.621Z | 2026-09-16T14:10:09.419Z | 267040 | 1.11856 | 6.798 | 61 |
| 11 | [0xca76f79e02f28315b9a478be18b8177597ae39a87fb00c444c41fc556ce1f1b2](https://sepolia.etherscan.io/tx/0xca76f79e02f28315b9a478be18b8177597ae39a87fb00c444c41fc556ce1f1b2) | success | 11717512 | 2026-09-16T15:08:01.331Z | 2026-09-16T15:08:10.439Z | 267040 | 0.985057 | 9.108 | 64 |
| 12 | [0x519e8af68039cb5d30fdfc342399c996dbaca241241f7f1461b3d556610dfb8b](https://sepolia.etherscan.io/tx/0x519e8af68039cb5d30fdfc342399c996dbaca241241f7f1461b3d556610dfb8b) | success | 11717550 | 2026-09-16T15:15:51.578Z | 2026-09-16T15:15:57.479Z | 267040 | 1.166039 | 5.901 | 65 |
| 13 | [0xcee02de216355d69bfd4044239b94245b0f1fe07add521e82ce18b1457c1fa5d](https://sepolia.etherscan.io/tx/0xcee02de216355d69bfd4044239b94245b0f1fe07add521e82ce18b1457c1fa5d) | success | 11717562 | 2026-09-16T15:18:35.060Z | 2026-09-16T15:18:45.846Z | 267040 | 1.104147 | 10.786 | 66 |
| 14 | [0x5d05ae7849a153af0a4da947a5d52899117320082980a3594a406832a78cf512](https://sepolia.etherscan.io/tx/0x5d05ae7849a153af0a4da947a5d52899117320082980a3594a406832a78cf512) | success | 11717580 | 2026-09-16T15:22:05.552Z | 2026-09-16T15:22:21.129Z | 267040 | 1.027361 | 15.577 | 67 |
| 15 | [0xb9304acec238b74de355741cc12aa79c0b9af130690b40a6abaaeb17f8ffe627](https://sepolia.etherscan.io/tx/0xb9304acec238b74de355741cc12aa79c0b9af130690b40a6abaaeb17f8ffe627) | success | 11717628 | 2026-09-16T15:32:07.683Z | 2026-09-16T15:32:21.927Z | 267040 | 1.054955 | 14.244 | 68 |
| 16 | [0xa9cad91325a29c8e1604c20e6b8d8bcfa918e37febb1a453df0bcf106eb33430](https://sepolia.etherscan.io/tx/0xa9cad91325a29c8e1604c20e6b8d8bcfa918e37febb1a453df0bcf106eb33430) | success | 11717668 | 2026-09-16T15:40:28.371Z | 2026-09-16T15:40:32.825Z | 267040 | 1.065357 | 4.454 | 69 |
| 17 | [0xbe24ff7d3fcc7a3a0888ed4a6f0c44681769c1e0c565010f1e3a709321b23325](https://sepolia.etherscan.io/tx/0xbe24ff7d3fcc7a3a0888ed4a6f0c44681769c1e0c565010f1e3a709321b23325) | success | 11717691 | 2026-09-16T15:45:23.131Z | 2026-09-16T15:45:33.050Z | 267040 | 1.202769 | 9.919 | 70 |
| 18 | [0xd62d302595115323d6e6412201c731d33b000baacf617fa93399e7b0795b1bcd](https://sepolia.etherscan.io/tx/0xd62d302595115323d6e6412201c731d33b000baacf617fa93399e7b0795b1bcd) | success | 11717724 | 2026-09-16T15:52:00.370Z | 2026-09-16T15:52:09.250Z | 267040 | 1.123319 | 8.881 | 71 |
| 19 | [0x08a1f19a33fd578d481ff9ed541fa281b1f5492eaf44115db1acdde1d5a1fd0b](https://sepolia.etherscan.io/tx/0x08a1f19a33fd578d481ff9ed541fa281b1f5492eaf44115db1acdde1d5a1fd0b) | success | 11717749 | 2026-09-16T15:57:05.147Z | 2026-09-16T15:57:21.423Z | 267040 | 1.092097 | 16.276 | 72 |
| 20 | [0xc076a16e021a3e487b489923c366a7edacdd249612f08c3253d69c205daa3c08](https://sepolia.etherscan.io/tx/0xc076a16e021a3e487b489923c366a7edacdd249612f08c3253d69c205daa3c08) | success | 11717778 | 2026-09-16T16:02:59.697Z | 2026-09-16T16:03:10.440Z | 267040 | 1.060135 | 10.744 | 73 |
| 21 | [0xf49c4612feda0532c591c4e3ed3713867d941fac981cf9d826d528bee819afaa](https://sepolia.etherscan.io/tx/0xf49c4612feda0532c591c4e3ed3713867d941fac981cf9d826d528bee819afaa) | success | 11717808 | 2026-09-16T16:08:55.180Z | 2026-09-16T16:09:09.134Z | 267040 | 1.048661 | 13.954 | 74 |
| 22 | [0x4d57047917183c91552be0b0559e8ba8dbe6c02d696d7b620e4f54cb6a33ea78](https://sepolia.etherscan.io/tx/0x4d57047917183c91552be0b0559e8ba8dbe6c02d696d7b620e4f54cb6a33ea78) | success | 11717852 | 2026-09-16T16:18:04.311Z | 2026-09-16T16:18:09.340Z | 267040 | 1.185929 | 5.029 | 75 |
| 23 | [0x1997aa7d082e5bc942d81fe412e810fc5f962c225588717843530c7f2cb8f468](https://sepolia.etherscan.io/tx/0x1997aa7d082e5bc942d81fe412e810fc5f962c225588717843530c7f2cb8f468) | success | 11717897 | 2026-09-16T16:27:33.254Z | 2026-09-16T16:27:45.070Z | 267040 | 1.120535 | 11.815 | 76 |
| 24 | [0x432b68a42b5b8907d983a4bf597f258c55e6bb35c2692e0d3015081bfa8bfb9c](https://sepolia.etherscan.io/tx/0x432b68a42b5b8907d983a4bf597f258c55e6bb35c2692e0d3015081bfa8bfb9c) | success | 11717935 | 2026-09-16T16:35:22.282Z | 2026-09-16T16:35:33.662Z | 267040 | 1.1225 | 11.379 | 77 |
| 25 | [0xc82906b03924eb2a3e16e46d10c58df31b184b60f37319fb4b8904eb03900d53](https://sepolia.etherscan.io/tx/0xc82906b03924eb2a3e16e46d10c58df31b184b60f37319fb4b8904eb03900d53) | success | 11717970 | 2026-09-16T16:43:03.916Z | 2026-09-16T16:43:09.655Z | 267040 | 1.13415 | 5.739 | 78 |
| 26 | [0x8ddfdebf01adfff5afafb87dd9bd9b663d87e20ce0c6a15f66b327526babb225](https://sepolia.etherscan.io/tx/0x8ddfdebf01adfff5afafb87dd9bd9b663d87e20ce0c6a15f66b327526babb225) | success | 11717983 | 2026-09-16T16:45:43.495Z | 2026-09-16T16:45:45.548Z | 267040 | 1.124742 | 2.054 | 79 |
| 27 | [0x12540253c80b8ae5b9fcb038100ef8e4003ce6548b3b1c8291a16d4b47c038fe](https://sepolia.etherscan.io/tx/0x12540253c80b8ae5b9fcb038100ef8e4003ce6548b3b1c8291a16d4b47c038fe) | success | 11718000 | 2026-09-16T16:49:27.792Z | 2026-09-16T16:49:34.235Z | 267040 | 1.030366 | 6.443 | 80 |
| 28 | [0xa5089e56ebf03e43d613457119ec411964bd459df06cf8e3a6465545a184ca46](https://sepolia.etherscan.io/tx/0xa5089e56ebf03e43d613457119ec411964bd459df06cf8e3a6465545a184ca46) | success | 11718029 | 2026-09-16T16:55:20.896Z | 2026-09-16T16:55:33.070Z | 267040 | 1.121357 | 12.174 | 81 |
| 29 | [0xc024edd9427d2c06f819992bece85494152c6d8db02b4b8254f893d5f50dba6c](https://sepolia.etherscan.io/tx/0xc024edd9427d2c06f819992bece85494152c6d8db02b4b8254f893d5f50dba6c) | success | 11718069 | 2026-09-16T17:03:43.150Z | 2026-09-16T17:04:10.314Z | 267040 | 1.104871 | 27.164 | 82 |
| 30 | [0xd49af5a2119a0d346841b8ffe8ef85026b707c5c0b429c89dbc7b324ed533fe4](https://sepolia.etherscan.io/tx/0xd49af5a2119a0d346841b8ffe8ef85026b707c5c0b429c89dbc7b324ed533fe4) | success | 11718106 | 2026-09-16T17:11:06.949Z | 2026-09-16T17:11:33.392Z | 267040 | 1.107443 | 26.443 | 83 |

> Lưu ý phạm vi: phụ lục này là dữ liệu giao dịch `createOrder` trên testnet dùng cho phép đo độ trễ và khả năng kiểm chứng on-chain. Nó không thay thế bảng gas theo từng hàm ở phần đầu, vốn được thu bằng Hardhat trong môi trường local có kiểm soát.
