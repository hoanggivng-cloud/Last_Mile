// Write the official results/sepolia-v1.1/sepolia-latency-stats.json for the paper.
//
// Recomputes every statistic from the CSV with the same functions as measure-sepolia-latency.js
// (computeStats / percentile), checks them against the stats file that script wrote at the end of
// the run, requires a clean on-chain audit (sepolia-latency-audit.json) and n = 30 successful
// samples, then overwrites sepolia-latency-stats.json with the official version, including the method.
// Run (read-only on chain data; no transactions):  node scripts/finalize-sepolia-latency-stats.js
const fs = require("fs");
const path = require("path");
const { computeStats } = require("./measure-sepolia-latency.js");

const ROOT = path.join(__dirname, "..");
const DIR = path.join(ROOT, "results", "sepolia-v1.1");
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, "/");

function readCsv(p) {
  const [head, ...lines] = fs.readFileSync(p, "utf8").trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l) => {
    // fields in this CSV never contain quoted commas except errorMessage, which is empty for successes
    const v = l.split(",");
    return Object.fromEntries(cols.map((c, i) => [c, v[i]]));
  });
}

function sampleSd(xs) {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round(Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)) * 1000) / 1000;
}

const csvPath = path.join(DIR, "sepolia-latency-30.csv");
const jsonPath = path.join(DIR, "sepolia-latency-30.json");
const statsPath = path.join(DIR, "sepolia-latency-stats.json");
const auditPath = path.join(DIR, "sepolia-latency-audit.json");

const rows = readCsv(csvPath);
const ok = rows.filter((r) => r.status === "success");
const meta = JSON.parse(fs.readFileSync(jsonPath, "utf8")).meta;
const runStats = JSON.parse(fs.readFileSync(statsPath, "utf8"));
const audit = JSON.parse(fs.readFileSync(auditPath, "utf8"));

const lat = ok.map((r) => Number(r.latencySeconds));
const sub = ok.map((r) => Number(r.submissionLatencySeconds));
const conf = ok.map((r) => Number(r.confirmationLatencySeconds));
const total = computeStats(lat);

const auditChecks = {
  csvRowsEqualOnChainEvents: audit.csvRows === audit.onChainOrderCreatedByBuyer,
  noDuplicateHashes: audit.duplicateHashesInCsv.length === 0,
  noExcludedOnChainTx: audit.excludedTransactions.length === 0,
  noCsvRowWithoutEvent: audit.csvRowsWithoutOnChainEvent.length === 0,
  noUnexplainedNonces: audit.nonces.unexplainedNonces.length === 0,
  noGapAnomalies: audit.gapAnomalies.length === 0,
};
audit.pass = Object.values(auditChecks).every(Boolean);
const problems = [];
if (!audit.pass) problems.push("audit checks: " + JSON.stringify(auditChecks));
if (rows.length !== 30 || ok.length !== 30) problems.push(`expected 30/30 successful rows, got ${ok.length}/${rows.length}`);
if (JSON.stringify(total) !== JSON.stringify(runStats.latencySecondsStats)) problems.push("recomputed stats differ from the run's own stats file");
if (problems.length) {
  console.error("NOT writing official stats:\n  " + problems.join("\n  "));
  process.exit(1);
}

const official = {
  status: "OFFICIAL - complete, uninterrupted 30-sample run; used in the paper",
  experiment: meta.experiment,
  network: meta.network, chainId: meta.chainId,
  contractAddress: meta.contractAddress, contractBytecodeKeccak256: meta.contractBytecodeKeccak256,
  buyerAddress: meta.buyerAddress, startedAtIso: meta.startedAtIso,
  finishedAtIso: ok[ok.length - 1].receiptAt,
  parameters: {
    requestedSamples: meta.requestedSamples, confirmationsRequested: meta.confirmationsRequested,
    orderValueEth: meta.orderValueEth, feeMode: meta.feeMode,
    delayBetweenTransactions: `continuous uniform on [${meta.minDelaySec}, ${meta.maxDelaySec}] s, drawn independently before each next tx`,
    rpcProviderHost: meta.rpcProviderHost, ethersVersion: meta.ethersVersion, hardhatVersion: meta.hardhatVersion,
    nodeVersion: meta.nodeVersion,
  },
  sources: { csv: rel(csvPath), json: rel(jsonPath), audit: rel(auditPath) },
  n: rows.length, successfulSamples: ok.length, failedSamples: rows.length - ok.length,
  latencySecondsStats: { ...total, sdSampleNminus1: sampleSd(lat) },
  submissionLatencySecondsStats: computeStats(sub),
  confirmationLatencySecondsStats: computeStats(conf),
  method: {
    metric: "total latency = t2 - t0: from immediately before sendTransaction(createOrder) to receipt of the transaction with 1 confirmation, measured on the client clock (seconds, 3 decimals)",
    submissionLatency: "t1 - t0: until the RPC returns the transaction hash",
    confirmationLatency: "t2 - t1: from the returned hash to the receipt",
    sampling: "30 sequential transactions from one buyer wallet; each sent only after the previous receipt, then a random pause",
    mean: "arithmetic mean",
    sd: "population standard deviation, sqrt(sum((x - mean)^2) / n) (field sd); sdSampleNminus1 uses n - 1",
    median_and_percentiles: "linear interpolation between order statistics at position p/100 * (n - 1) on the sorted sample (Hyndman-Fan type 7, as numpy.percentile default and Excel PERCENTILE.INC); median = P50",
    minMax: "smallest and largest observed value",
    rounding: "all statistics rounded to 3 decimals after computation",
    implementation: "computeStats() and percentile() in scripts/measure-sepolia-latency.js; recomputed from the CSV by scripts/finalize-sepolia-latency-stats.js and checked equal to the live computation",
  },
  audit: {
    pass: audit.pass,
    checks: auditChecks,
    nonces: audit.nonces,
    summary: "every OrderCreated(buyer) event on the contract has exactly one CSV row, buyer nonces are contiguous with none unexplained, no duplicate tx hashes, every inter-transaction gap lies within the planned delay range",
  },
  sampleQuality: runStats.sampleQuality,
  excludedData: "results/sepolia-pilot-interrupted/ (25-sample interrupted pilot with a compromised wallet; not used)",
  writtenAtIso: new Date().toISOString(),
};
fs.writeFileSync(statsPath, JSON.stringify(official, null, 2) + "\n");
console.log(JSON.stringify({ n: official.n, ...official.latencySecondsStats }, null, 2));
