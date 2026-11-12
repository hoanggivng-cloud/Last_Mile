# Bao cao do tre giao dich

> **Du lieu tham do cu (15/08/2026) tren contract cu `0xf200...`, khong dung lam ket qua.** Ket qua chinh thuc cua v1: `sepolia-30-controlled/`. Xem `README.md` trong thu muc nay.

## Cau hinh

| Thuoc tinh | Gia tri |
| --- | --- |
| Mang | sepolia |
| Chain ID | 11155111 |
| Contract | `0xf20030705792600068ecc46F6f951c37FEDc030d` |
| Buyer | `0xd0f8B50505fb22092725a17706cA2B208e0b7F31` |
| Seller benchmark | `0x000000000000000000000000000000000000dEaD` |
| So mau yeu cau | 50 |
| So mau da xu ly | 50 |
| So mau thanh cong | 49 |
| So mau loi | 1 |
| Ty le thanh cong | 98% |
| Khoang nghi | 60000 ms, jitter +/- 15000 ms |
| Confirmations | 1 |
| Gia tri moi giao dich | 0.000001 ETH |

## Thong ke do tre

Don vi la giay. Do tre duoc tinh tu luc bat dau gui `createOrder` den khi nhan receipt du 1 confirmation. Phan vi dung noi suy tuyen tinh va chi tinh tren cac mau thanh cong.

| Chi so | Ket qua (giay) |
| --- | ---: |
| Min | 3.636 |
| Average | 11.932 |
| Median (P50) | 11.33 |
| P75 | 14.472 |
| P90 | 18.932 |
| P95 | 24.689 |
| P99 | 27.421 |
| Max | 29.134 |
| Standard deviation | 5.843 |

## Tep du lieu

- JSON: `latency-latest.json`
- CSV tung mau: `latency-latest.csv`
- Trang thai phien do: `complete`
- Cap nhat luc: 2026-08-15T18:42:03.781Z

Luu y: `createOrder` giu ETH trong escrow. Hay dung testnet, gia tri rat nho va vi rieng cho benchmark.
