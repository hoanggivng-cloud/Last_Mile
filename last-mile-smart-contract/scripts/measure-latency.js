// ═══════════════════════════════════════════════════════════════
//  Do do tre giao dich - CHUAN XAC (thay the script cu)
// ═══════════════════════════════════════════════════════════════
//  Van de cua ban cu: gui 5 giao dich LIEN TIEP khong cho, moi giao dich
//  vao 1 block ke tiep nhau -> so voi ket qua chi phan anh nhip sinh block
//  cua mang (~2s/block sau The Merge), khong phai hieu nang thuc su cua
//  hop dong hay do tre nguoi dung thuc te trai nghiem.
//
//  Ban thay the nay CHI la mot wrapper mong, delegate toan bo logic do
//  luong (retry, timeout, resume, thong ke percentile) sang
//  scripts/measure-performance.js - noi da trien khai dung yeu cau:
//    - 30-50 mau (mac dinh 40, co the doi qua PERF_LATENCY_SAMPLES)
//    - Moi mau cach nhau 1-10 phut (khoang giua = 5.5 phut, jitter +-4.5
//      phut => bien do dung 60_000ms..600_000ms) thay vi ban ngay lien tuc
//    - Vi tong thoi gian chay ~ 40 * 5.5 phut ~ 3.7 gio, phien do se tu
//      nhien trai qua nhieu khung gio (khac tai mang, gas price khac nhau)
//    - Bao cao min/avg/median(P50)/P75/P90/P95/P99/max/SD, luu JSON+CSV+MD
//
//  Chay: npx hardhat run scripts/measure-latency.js --network <network>
//  Tuy chinh nhanh qua env var (xem thêm trong measure-performance.js):
//    PERF_LATENCY_SAMPLES=50 PERF_LATENCY_INTERVAL_MS=330000 PERF_LATENCY_JITTER_MS=270000 \
//      npx hardhat run scripts/measure-latency.js --network sepolia
// ═══════════════════════════════════════════════════════════════

process.env.PERF_MODE = process.env.PERF_MODE || "latency";
process.env.PERF_LATENCY_SAMPLES = process.env.PERF_LATENCY_SAMPLES || "40";
// Mac dinh: khoang giua hai mau = 5.5 phut, jitter +-4.5 phut => trai deu 1-10 phut.
process.env.PERF_LATENCY_INTERVAL_MS = process.env.PERF_LATENCY_INTERVAL_MS || "330000";
process.env.PERF_LATENCY_JITTER_MS = process.env.PERF_LATENCY_JITTER_MS || "270000";

const { main } = require("./measure-performance.js");

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
