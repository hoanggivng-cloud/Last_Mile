// ═══════════════════════════════════════════════════════════════
//  Doi chieu ket qua measure-sepolia-latency.js voi du lieu on-chain:
//    1. Moi su kien OrderCreated cua buyer tren contract phai co dung mot dong trong CSV
//       (tx gui trong luc gian doan ma khong vao CSV -> liet ke la "excluded").
//    2. Nonce cua vi buyer: moi nonce tu sau tx deploy den nonce hien tai phai thuoc mot
//       tx createOrder trong CSV hoac duoc giai thich.
//    3. Khong co txHash trung lap trong CSV.
//    4. Khoang cach thuc te giua hai tx lien tiep (submittedAt[n+1] - receiptAt[n]) nam
//       trong [MIN_DELAY_SEC, MAX_DELAY_SEC] (+ dung sai overhead), danh dau diem resume.
//
//  Chay (chi doc, khong gui tx):
//    LATENCY_OUT_DIR=results/sepolia-v1.1 FROM_BLOCK=12053971 DEPLOY_NONCE=128 \
//      npx hardhat run scripts/audit-sepolia-latency.js --network sepolia
//  Ghi ket qua: <LATENCY_OUT_DIR>/sepolia-latency-audit.json
// ═══════════════════════════════════════════════════════════════

const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

const OUT_DIR = path.resolve(process.env.LATENCY_OUT_DIR || "results/sepolia-v1.1");
const FROM_BLOCK = Number(process.env.FROM_BLOCK);
const DEPLOY_NONCE = process.env.DEPLOY_NONCE !== undefined ? Number(process.env.DEPLOY_NONCE) : null;
const LOG_CHUNK = Number(process.env.LOG_CHUNK || 2000);
// Overhead giua receipt cua tx truoc va luc gui tx sau (ghi file, doc nonce) - khong thuoc delay ngau nhien.
const GAP_TOLERANCE_SEC = Number(process.env.GAP_TOLERANCE_SEC || 5);

async function withRetry(fn, label, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries) throw new Error(`${label}: ${e.code || e.message}`);
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

async function main() {
  if (!Number.isFinite(FROM_BLOCK)) throw new Error("Can FROM_BLOCK (block deploy contract)");
  const { meta, rows } = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "sepolia-latency-30.json"), "utf8"));
  const provider = ethers.provider;
  const contract = meta.contractAddress;
  const buyer = meta.buyerAddress;

  // 1) OrderCreated cua buyer tren contract.
  const iface = new ethers.Interface([
    "event OrderCreated(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amount, uint256 createdAt)",
  ]);
  const topic0 = iface.getEvent("OrderCreated").topicHash;
  const buyerTopic = ethers.zeroPadValue(buyer, 32);
  const latest = await withRetry(() => provider.getBlockNumber(), "getBlockNumber");
  const events = [];
  for (let from = FROM_BLOCK; from <= latest; from += LOG_CHUNK) {
    const to = Math.min(from + LOG_CHUNK - 1, latest);
    const logs = await withRetry(
      () => provider.getLogs({ address: contract, topics: [topic0, null, buyerTopic], fromBlock: from, toBlock: to }),
      `getLogs ${from}-${to}`,
    );
    for (const log of logs) {
      const tx = await withRetry(() => provider.getTransaction(log.transactionHash), "getTransaction");
      events.push({
        orderId: Number(iface.parseLog(log).args.orderId),
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
        nonce: tx.nonce,
      });
    }
  }

  // 2) Doi chieu hash.
  const csvHashes = rows.map((r) => r.txHash).filter(Boolean);
  const duplicateHashes = csvHashes.filter((h, i) => csvHashes.indexOf(h) !== i);
  const csvSet = new Set(csvHashes.map((h) => h.toLowerCase()));
  const eventSet = new Set(events.map((e) => e.txHash.toLowerCase()));
  const excluded = events
    .filter((e) => !csvSet.has(e.txHash.toLowerCase()))
    .map((e) => ({ ...e, reason: "OrderCreated on-chain nhung khong co dong trong CSV (gui trong luc gian doan)" }));
  const csvNotOnChain = rows
    .filter((r) => r.txHash && !eventSet.has(r.txHash.toLowerCase()))
    .map((r) => ({ txNumber: r.txNumber, txHash: r.txHash }));

  // 3) Nonce cua vi buyer.
  const latestNonce = await withRetry(() => provider.getTransactionCount(buyer, "latest"), "nonce latest");
  const pendingNonce = await withRetry(() => provider.getTransactionCount(buyer, "pending"), "nonce pending");
  const csvNonces = new Set(rows.map((r) => Number(r.nonce)));
  const eventNonces = new Set(events.map((e) => e.nonce));
  const firstNonce = DEPLOY_NONCE !== null ? DEPLOY_NONCE + 1 : Math.min(...csvNonces);
  const unexplainedNonces = [];
  for (let n = firstNonce; n < latestNonce; n++) {
    if (!csvNonces.has(n) && !eventNonces.has(n)) unexplainedNonces.push(n);
  }

  // 4) Khoang cach thuc te giua hai tx lien tiep.
  const gaps = [];
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1];
    const cur = rows[i];
    const actual = (Date.parse(cur.submittedAt) - Date.parse(prev.receiptAt)) / 1000;
    const planned = prev.delayBeforeNextTx;
    const inRange = actual >= meta.minDelaySec && actual <= meta.maxDelaySec + GAP_TOLERANCE_SEC;
    const matchesPlan = planned !== null && Math.abs(actual - planned) <= GAP_TOLERANCE_SEC;
    gaps.push({
      between: `${prev.txNumber}->${cur.txNumber}`,
      plannedDelaySec: planned,
      actualGapSec: Number(actual.toFixed(3)),
      inConfiguredRange: inRange,
      matchesPlannedDelay: matchesPlan,
    });
  }
  const gapAnomalies = gaps.filter((g) => !g.matchesPlannedDelay || !g.inConfiguredRange);

  const audit = {
    auditedAtIso: new Date().toISOString(),
    contractAddress: contract,
    buyerAddress: buyer,
    blockRange: [FROM_BLOCK, latest],
    csvRows: rows.length,
    onChainOrderCreatedByBuyer: events.length,
    duplicateHashesInCsv: duplicateHashes,
    excludedTransactions: excluded,
    csvRowsWithoutOnChainEvent: csvNotOnChain,
    nonces: { deployNonce: DEPLOY_NONCE, firstExperimentNonce: firstNonce, latestNonce, pendingNonce, unexplainedNonces },
    gapToleranceSec: GAP_TOLERANCE_SEC,
    gaps,
    gapAnomalies,
  };
  fs.writeFileSync(path.join(OUT_DIR, "sepolia-latency-audit.json"), JSON.stringify(audit, null, 2));

  console.log(`CSV rows: ${rows.length} | OrderCreated(buyer) on-chain: ${events.length}`);
  console.log(`duplicate hashes: ${duplicateHashes.length} | excluded (on-chain, not in CSV): ${excluded.length} | CSV without event: ${csvNotOnChain.length}`);
  console.log(`nonce latest ${latestNonce}, pending ${pendingNonce}, unexplained: [${unexplainedNonces.join(", ")}]`);
  console.log(`gaps outside plan/range: ${gapAnomalies.map((g) => `${g.between} planned ${g.plannedDelaySec}s actual ${g.actualGapSec}s`).join("; ") || "none"}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
