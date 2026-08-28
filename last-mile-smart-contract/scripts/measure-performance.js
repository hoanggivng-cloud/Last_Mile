const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

const DEFAULT_BATCHES = [50, 100, 200, 500];
const DEFAULT_LATENCY_SAMPLES = 50;
const DEFAULT_LATENCY_INTERVAL_MS = 60_000;
const DEFAULT_LATENCY_JITTER_MS = 15_000;
const DEFAULT_TX_TIMEOUT_MS = 300_000;
const MIN_RECOMMENDED_LATENCY_SAMPLES = 30;
const FALLBACK_SELLER = "0x000000000000000000000000000000000000dead";
let backgroundRpcErrorCount = 0;

function readList(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  return raw
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((x) => Number.isFinite(x) && x > 0);
}

function readInteger(name, fallback, minimum = 0) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value < minimum) {
    throw new Error(`${name} must be an integer >= ${minimum}`);
  }
  return value;
}

function readBoolean(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  if (["1", "true", "yes"].includes(raw.toLowerCase())) return true;
  if (["0", "false", "no"].includes(raw.toLowerCase())) return false;
  throw new Error(`${name} must be true or false`);
}

function round(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Number(value.toFixed(digits));
}

// Linear interpolation keeps percentile results stable for sample sizes 30-50.
function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  const weight = position - lower;
  return sorted[lower] + (sorted[upper] - sorted[lower]) * weight;
}

function stats(values) {
  const numeric = values.filter(Number.isFinite);
  if (numeric.length === 0) {
    return {
      count: 0,
      min: null,
      max: null,
      avg: null,
      median: null,
      p50: null,
      p75: null,
      p90: null,
      p95: null,
      p99: null,
      standardDeviation: null,
    };
  }

  const sum = numeric.reduce((acc, x) => acc + x, 0);
  const avg = sum / numeric.length;
  const variance =
    numeric.reduce((acc, x) => acc + (x - avg) ** 2, 0) / numeric.length;

  return {
    count: numeric.length,
    min: round(Math.min(...numeric)),
    max: round(Math.max(...numeric)),
    avg: round(avg),
    median: round(percentile(numeric, 50)),
    p50: round(percentile(numeric, 50)),
    p75: round(percentile(numeric, 75)),
    p90: round(percentile(numeric, 90)),
    p95: round(percentile(numeric, 95)),
    p99: round(percentile(numeric, 99)),
    standardDeviation: round(Math.sqrt(variance)),
  };
}

function csvEscape(value) {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return s.includes(",") || s.includes('"') || s.includes("\n")
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

function writeCsv(filePath, rows) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")),
  ];
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`);
}

function getErrorMessage(error) {
  return String(
    error?.shortMessage || error?.reason || error?.message || error || "Unknown error"
  ).replace(/\s+/g, " ");
}

function isTransientNetworkError(error) {
  const details = [];
  let current = error;
  for (let depth = 0; current && depth < 4; depth++) {
    details.push(current.name, current.code, current.message, current.shortMessage);
    current = current.cause;
  }
  const text = details.filter(Boolean).join(" ");
  return /ConnectTimeout|UND_ERR_CONNECT_TIMEOUT|HeadersTimeout|UND_ERR_HEADERS_TIMEOUT|ETIMEDOUT|ECONNRESET|ECONNREFUSED|socket hang up|fetch failed/i.test(
    text
  );
}

function installTransientNetworkErrorHandlers() {
  const handle = (kind, error) => {
    if (isTransientNetworkError(error)) {
      backgroundRpcErrorCount++;
      console.warn(
        `WARNING: transient background RPC error (${kind}); continuing with the next sample: ${getErrorMessage(error)}`
      );
      return;
    }

    console.error(`FATAL ${kind}:`, error);
    process.exit(1);
  };

  process.on("unhandledRejection", (error) => handle("unhandledRejection", error));
  process.on("uncaughtException", (error) => handle("uncaughtException", error));
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function retryTransient(operation, label, attempts = 3, delayMs = 5_000) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientNetworkError(error) || attempt === attempts) throw error;
      console.warn(
        `WARNING: ${label} failed (${attempt}/${attempts}); retrying in ${delayMs / 1000}s: ${getErrorMessage(error)}`
      );
      await sleep(delayMs);
    }
  }
  throw lastError;
}

async function withTimeout(promise, timeoutMs, label) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error(`${label} timed out after ${timeoutMs} ms`)),
      timeoutMs
    );
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}

function getWaitMilliseconds(intervalMs, jitterMs) {
  if (intervalMs === 0) return 0;
  const jitter =
    jitterMs === 0 ? 0 : Math.round((Math.random() * 2 - 1) * jitterMs);
  return Math.max(0, intervalMs + jitter);
}

function isLocalNetwork(chainId) {
  return [1337n, 31337n].includes(chainId);
}

function findSavedContractAddress(chainId) {
  const filePath = path.join(
    __dirname,
    "..",
    "ignition",
    "deployments",
    `chain-${chainId.toString()}`,
    "deployed_addresses.json"
  );
  if (!fs.existsSync(filePath)) return null;

  const addresses = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const entry = Object.entries(addresses).find(([key]) =>
    key.endsWith("#DeliveryContract")
  );
  return entry ? entry[1] : null;
}

async function deployOrConnect(configuredAddress, chainId) {
  const savedAddress = findSavedContractAddress(chainId);
  const candidate = configuredAddress || savedAddress;
  const source = configuredAddress ? "PERF_CONTRACT_ADDRESS" : "Ignition deployment";

  if (candidate) {
    if (!ethers.isAddress(candidate)) {
      throw new Error(`${source} is not a valid Ethereum address: ${candidate}`);
    }

    const address = ethers.getAddress(candidate);
    const code = await retryTransient(
      () => ethers.provider.getCode(address),
      "contract bytecode lookup"
    );
    if (code !== "0x") {
      const contract = await ethers.getContractAt("DeliveryContract", address);
      try {
        await retryTransient(() => contract.totalOrders(), "contract compatibility check");
      } catch (error) {
        throw new Error(
          `Contract at ${address} is not compatible with DeliveryContract: ${getErrorMessage(error)}`
        );
      }
      return {
        contract,
        source,
      };
    }

    if (configuredAddress || !isLocalNetwork(chainId)) {
      throw new Error(`No contract bytecode found at ${address} on ${hre.network.name}`);
    }
  }

  if (!isLocalNetwork(chainId)) {
    throw new Error(
      "No deployed DeliveryContract found. Set PERF_CONTRACT_ADDRESS or deploy with Ignition first."
    );
  }

  const factory = await ethers.getContractFactory("DeliveryContract");
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  return { contract, source: "deployed for this local measurement" };
}

async function resolveSellerAddress(signers, configuredAddress) {
  const buyerAddress = ethers.getAddress(await signers[0].getAddress());
  let sellerAddress = configuredAddress;

  if (!sellerAddress && signers.length > 1) {
    sellerAddress = await signers[1].getAddress();
  }
  sellerAddress ||= FALLBACK_SELLER;

  if (!ethers.isAddress(sellerAddress)) {
    throw new Error(`PERF_SELLER_ADDRESS is invalid: ${sellerAddress}`);
  }

  sellerAddress = ethers.getAddress(sellerAddress);
  if (sellerAddress === ethers.ZeroAddress || sellerAddress === buyerAddress) {
    throw new Error("PERF_SELLER_ADDRESS must be non-zero and different from the buyer");
  }
  return sellerAddress;
}

function buildLatencyResult(rows, config) {
  const successfulRows = rows.filter((row) => row.status === "success");
  const failedRows = rows.filter((row) => row.status === "failed");

  return {
    definition:
      "End-to-end seconds from submitting createOrder to receiving a successful receipt",
    percentileMethod: "linear interpolation",
    requestedSamples: config.sampleCount,
    completedSamples: rows.length,
    successfulSamples: successfulRows.length,
    failedSamples: failedRows.length,
    successRatePercent:
      rows.length === 0 ? 0 : round((successfulRows.length / rows.length) * 100, 2),
    intervalMs: config.intervalMs,
    jitterMs: config.jitterMs,
    txTimeoutMs: config.txTimeoutMs,
    statsSeconds: stats(successfulRows.map((row) => row.latencySeconds)),
    rows,
  };
}

async function measureLatency(
  contract,
  signer,
  sellerAddress,
  config,
  onProgress,
  initialRows = []
) {
  const rows = initialRows.map((row) => {
    const { metadataError = null, error = null, ...rest } = row;
    return { ...rest, metadataError, error };
  });

  for (let i = rows.length + 1; i <= config.sampleCount; i++) {
    const startedAt = new Date();
    const startedNs = process.hrtime.bigint();
    const waitAfterMs =
      i < config.sampleCount
        ? getWaitMilliseconds(config.intervalMs, config.jitterMs)
        : 0;
    let tx = null;

    const row = {
      sample: i,
      status: "failed",
      startedAt: startedAt.toISOString(),
      submittedAt: null,
      confirmedAt: null,
      txHash: null,
      blockNumber: null,
      blockTimestamp: null,
      confirmations: config.confirmations,
      latencySeconds: null,
      submissionSeconds: null,
      gasUsed: null,
      waitAfterMs,
      metadataError: null,
      error: null,
    };

    try {
      tx = await withTimeout(
        contract
          .connect(signer)
          .createOrder(
            sellerAddress,
            `latency-${hre.network.name}-${startedAt.getTime()}-${i}`,
            { value: config.amount }
          ),
        config.txTimeoutMs,
        `sample ${i} submission`
      );

      const submittedAt = new Date();
      row.submittedAt = submittedAt.toISOString();
      row.txHash = tx.hash;
      row.submissionSeconds = round(
        Number(process.hrtime.bigint() - startedNs) / 1_000_000_000
      );

      const receipt = await retryTransient(
        () =>
          withTimeout(
            tx.wait(config.confirmations),
            config.txTimeoutMs,
            `sample ${i} confirmation`
          ),
        `sample ${i} receipt wait`
      );
      const confirmedAt = new Date();
      let block = null;
      try {
        block = await retryTransient(
          () => ethers.provider.getBlock(receipt.blockNumber),
          `sample ${i} block metadata`
        );
      } catch (error) {
        row.metadataError = getErrorMessage(error);
        console.warn(
          `WARNING: sample ${i} receipt succeeded but block metadata was unavailable: ${row.metadataError}`
        );
      }

      row.status = "success";
      row.confirmedAt = confirmedAt.toISOString();
      row.blockNumber = receipt.blockNumber;
      row.blockTimestamp = block
        ? new Date(Number(block.timestamp) * 1000).toISOString()
        : null;
      row.latencySeconds = round(
        Number(process.hrtime.bigint() - startedNs) / 1_000_000_000
      );
      row.gasUsed = receipt.gasUsed.toString();

      console.log(
        `latency sample ${i}/${config.sampleCount}: ${row.latencySeconds.toFixed(3)}s (${tx.hash})`
      );
    } catch (error) {
      row.error = getErrorMessage(error);
      console.error(`latency sample ${i}/${config.sampleCount}: FAILED - ${row.error}`);
    }

    rows.push(row);
    const currentResult = buildLatencyResult(rows, config);
    await onProgress(currentResult);

    if (waitAfterMs > 0) {
      console.log(`waiting ${(waitAfterMs / 1000).toFixed(1)}s before next sample...`);
      await sleep(waitAfterMs);
    }
  }

  return buildLatencyResult(rows, config);
}

async function measureThroughput(
  contract,
  signers,
  sellerAddress,
  batches,
  confirmations,
  amount
) {
  const rows = [];
  const buyers = [];

  for (const signer of signers) {
    const address = ethers.getAddress(await signer.getAddress());
    if (address !== sellerAddress) buyers.push(signer);
  }
  if (buyers.length === 0) {
    throw new Error("Throughput measurement requires at least one buyer signer");
  }

  for (const batchSize of batches) {
    const managedBuyers = buyers.map((buyer) => new ethers.NonceManager(buyer));
    const start = Date.now();
    const txPromises = [];

    for (let i = 0; i < batchSize; i++) {
      const buyer = managedBuyers[i % managedBuyers.length];
      txPromises.push(
        contract
          .connect(buyer)
          .createOrder(
            sellerAddress,
            `throughput-${batchSize}-${Date.now()}-${i}`,
            { value: amount }
          )
      );
    }

    const submitted = await Promise.allSettled(txPromises);
    const txResponses = submitted
      .filter((result) => result.status === "fulfilled")
      .map((result) => result.value);

    const receipts = await Promise.allSettled(
      txResponses.map((tx) => tx.wait(confirmations))
    );

    const seconds = (Date.now() - start) / 1000;
    const included = receipts.filter((result) => result.status === "fulfilled");
    const failedSubmissions = submitted.length - txResponses.length;
    const failedReceipts = receipts.length - included.length;
    const successful = included.length;
    const achievedTps = successful / seconds;
    const gasValues = included.map((result) => Number(result.value.gasUsed));
    const gasStats = stats(gasValues);

    const row = {
      offeredLoad: batchSize,
      submitted: txResponses.length,
      included: successful,
      failedSubmissions,
      failedReceipts,
      durationSeconds: round(seconds),
      achievedTps: round(achievedTps),
      avgGasUsed: gasStats.avg === null ? null : Math.round(gasStats.avg),
      p95GasUsed: gasStats.p95 === null ? null : Math.round(gasStats.p95),
    };

    rows.push(row);
    console.log(
      `throughput batch ${batchSize}: ${successful}/${batchSize} included, ${row.achievedTps} tx/s`
    );
  }

  return rows;
}

function markdownValue(value) {
  return value === null || value === undefined ? "N/A" : String(value);
}

function buildLatencyMarkdown(result, jsonFileName, csvFileName) {
  const { meta, latency } = result;
  const s = latency.statsSeconds;
  return `# Bao cao do tre giao dich

## Cau hinh

| Thuoc tinh | Gia tri |
| --- | --- |
| Mang | ${meta.network} |
| Chain ID | ${meta.chainId} |
| Contract | \`${meta.contractAddress}\` |
| Buyer | \`${meta.buyerAddress}\` |
| Seller benchmark | \`${meta.sellerAddress}\` |
| So mau yeu cau | ${latency.requestedSamples} |
| So mau da xu ly | ${latency.completedSamples} |
| So mau thanh cong | ${latency.successfulSamples} |
| So mau loi | ${latency.failedSamples} |
| Ty le thanh cong | ${latency.successRatePercent}% |
| Khoang nghi | ${latency.intervalMs} ms, jitter +/- ${latency.jitterMs} ms |
| Confirmations | ${meta.confirmations} |
| Gia tri moi giao dich | ${meta.amountEth} ETH |

## Thong ke do tre

Don vi la giay. Do tre duoc tinh tu luc bat dau gui \`createOrder\` den khi nhan receipt du ${meta.confirmations} confirmation. Phan vi dung noi suy tuyen tinh va chi tinh tren cac mau thanh cong.

| Chi so | Ket qua (giay) |
| --- | ---: |
| Min | ${markdownValue(s.min)} |
| Average | ${markdownValue(s.avg)} |
| Median (P50) | ${markdownValue(s.median)} |
| P75 | ${markdownValue(s.p75)} |
| P90 | ${markdownValue(s.p90)} |
| P95 | ${markdownValue(s.p95)} |
| P99 | ${markdownValue(s.p99)} |
| Max | ${markdownValue(s.max)} |
| Standard deviation | ${markdownValue(s.standardDeviation)} |

## Tep du lieu

- JSON: \`${jsonFileName}\`
- CSV tung mau: \`${csvFileName}\`
- Trang thai phien do: \`${meta.measurementStatus}\`
- Cap nhat luc: ${meta.updatedAt}

Luu y: \`createOrder\` giu ETH trong escrow. Hay dung testnet, gia tri rat nho va vi rieng cho benchmark.
`;
}

function resolveOutputDirectory() {
  const configured = process.env.PERF_OUTPUT_DIR;
  if (!configured) return path.join(__dirname, "..", "notebook", "latency");
  return path.isAbsolute(configured)
    ? configured
    : path.join(__dirname, "..", configured);
}

function loadResumableResult(filePath, expected) {
  if (!fs.existsSync(filePath)) return null;

  try {
    const candidate = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const latency = candidate.latency;
    const meta = candidate.meta;
    const matches =
      meta?.measurementStatus === "in_progress" &&
      meta.network === expected.network &&
      meta.chainId === expected.chainId &&
      meta.contractAddress?.toLowerCase() === expected.contractAddress.toLowerCase() &&
      meta.buyerAddress?.toLowerCase() === expected.buyerAddress.toLowerCase() &&
      meta.sellerAddress?.toLowerCase() === expected.sellerAddress.toLowerCase() &&
      meta.confirmations === expected.confirmations &&
      meta.amountEth === expected.amountEth &&
      latency?.requestedSamples === expected.sampleCount &&
      latency.intervalMs === expected.intervalMs &&
      latency.jitterMs === expected.jitterMs &&
      Array.isArray(latency.rows) &&
      latency.rows.length > 0 &&
      latency.rows.length < expected.sampleCount;

    return matches ? candidate : null;
  } catch (error) {
    console.warn(`WARNING: cannot read resumable result: ${getErrorMessage(error)}`);
    return null;
  }
}

async function main() {
  installTransientNetworkErrorHandlers();
  const mode = (process.env.PERF_MODE || "latency").toLowerCase();
  if (!["latency", "throughput", "both"].includes(mode)) {
    throw new Error("PERF_MODE must be latency, throughput, or both");
  }

  const confirmations = readInteger("PERF_CONFIRMATIONS", 1, 1);
  const sampleCount = readInteger(
    "PERF_LATENCY_SAMPLES",
    DEFAULT_LATENCY_SAMPLES,
    1
  );
  const intervalMs = readInteger(
    "PERF_LATENCY_INTERVAL_MS",
    DEFAULT_LATENCY_INTERVAL_MS,
    0
  );
  const jitterMs = readInteger(
    "PERF_LATENCY_JITTER_MS",
    DEFAULT_LATENCY_JITTER_MS,
    0
  );
  const txTimeoutMs = readInteger(
    "PERF_TX_TIMEOUT_MS",
    DEFAULT_TX_TIMEOUT_MS,
    1
  );
  const resumeEnabled = readBoolean("PERF_RESUME", true);
  if (jitterMs > intervalMs && intervalMs > 0) {
    throw new Error("PERF_LATENCY_JITTER_MS must not exceed PERF_LATENCY_INTERVAL_MS");
  }

  const batches = readList("PERF_BATCHES", DEFAULT_BATCHES);
  const amount = ethers.parseEther(process.env.PERF_AMOUNT_ETH || "0.000001");
  if (amount <= 0n) throw new Error("PERF_AMOUNT_ETH must be greater than zero");

  const network = await retryTransient(
    () => ethers.provider.getNetwork(),
    "network detection"
  );
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error(`No signer configured for network ${hre.network.name}`);
  }

  const { contract, source: contractSource } = await deployOrConnect(
    process.env.PERF_CONTRACT_ADDRESS,
    network.chainId
  );
  const resolvedAddress = await contract.getAddress();
  const buyerAddress = ethers.getAddress(await signers[0].getAddress());
  const sellerAddress = await resolveSellerAddress(
    signers,
    process.env.PERF_SELLER_ADDRESS
  );

  if (
    (mode === "latency" || mode === "both") &&
    sampleCount < MIN_RECOMMENDED_LATENCY_SAMPLES
  ) {
    console.warn(
      `WARNING: ${sampleCount} samples is below the recommended minimum of ${MIN_RECOMMENDED_LATENCY_SAMPLES}.`
    );
  }

  console.log("=== Performance Measurement ===");
  console.log("Network:", hre.network.name);
  console.log("Chain ID:", network.chainId.toString());
  console.log("Contract:", resolvedAddress, `(${contractSource})`);
  console.log("Buyer:", buyerAddress);
  console.log("Seller benchmark:", sellerAddress);
  console.log("Mode:", mode);
  console.log("Confirmations:", confirmations);
  if (mode === "latency" || mode === "both") {
    console.log("Latency samples:", sampleCount);
    console.log("Interval:", `${intervalMs} ms (+/- ${jitterMs} ms)`);
  }

  const outDir = resolveOutputDirectory();
  fs.mkdirSync(outDir, { recursive: true });
  const latestJsonPath = path.join(outDir, "latency-latest.json");
  const latestCsvPath = path.join(outDir, "latency-latest.csv");
  const reportPath = path.join(outDir, "latency-report.md");
  const amountEth = ethers.formatEther(amount);
  const resumable =
    resumeEnabled && (mode === "latency" || mode === "both")
      ? loadResumableResult(latestJsonPath, {
          network: hre.network.name,
          chainId: network.chainId.toString(),
          contractAddress: resolvedAddress,
          buyerAddress,
          sellerAddress,
          confirmations,
          amountEth,
          sampleCount,
          intervalMs,
          jitterMs,
        })
      : null;

  const startedAt = resumable ? new Date(resumable.meta.startedAt) : new Date();
  const result = resumable || {
    meta: {
      network: hre.network.name,
      chainId: network.chainId.toString(),
      contract: "DeliveryContract",
      contractAddress: resolvedAddress,
      contractSource,
      buyerAddress,
      sellerAddress,
      solc: "0.8.28",
      optimizer: { enabled: true, runs: 200, viaIR: true, evmVersion: "paris" },
      confirmations,
      amountEth,
      mode,
      measurementStatus: "in_progress",
      startedAt: startedAt.toISOString(),
      updatedAt: startedAt.toISOString(),
      completedAt: null,
    },
    latency: null,
    throughput: null,
  };

  if (resumable) {
    backgroundRpcErrorCount = Number(result.meta.backgroundRpcErrors || 0);
    result.meta.measurementStatus = "in_progress";
    result.meta.resumedAt = new Date().toISOString();
    result.meta.resumeCount = Number(result.meta.resumeCount || 0) + 1;
    console.log(
      `Resuming saved latency run at sample ${result.latency.rows.length + 1}/${sampleCount}`
    );
  }

  const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
  const baseName = `${hre.network.name}-${stamp}`;
  const jsonPath = path.join(outDir, `${baseName}.json`);
  const latencyCsvPath = path.join(outDir, `${baseName}-latency.csv`);
  const throughputCsvPath = path.join(outDir, `${baseName}-throughput.csv`);

  const persist = () => {
    result.meta.updatedAt = new Date().toISOString();
    result.meta.backgroundRpcErrors = backgroundRpcErrorCount;
    const serialized = JSON.stringify(result, null, 2);
    fs.writeFileSync(jsonPath, serialized);
    if (result.latency) {
      fs.writeFileSync(latestJsonPath, serialized);
      writeCsv(latencyCsvPath, result.latency.rows);
      writeCsv(latestCsvPath, result.latency.rows);
      fs.writeFileSync(
        reportPath,
        buildLatencyMarkdown(
          result,
          path.basename(latestJsonPath),
          path.basename(latestCsvPath)
        )
      );
    }
    if (result.throughput) {
      writeCsv(throughputCsvPath, result.throughput);
    }
  };

  persist();

  if (mode === "latency" || mode === "both") {
    const latencyConfig = {
      sampleCount,
      confirmations,
      amount,
      intervalMs,
      jitterMs,
      txTimeoutMs,
    };
    result.latency = await measureLatency(
      contract,
      signers[0],
      sellerAddress,
      latencyConfig,
      async (partial) => {
        result.latency = partial;
        persist();
      },
      resumable?.latency?.rows || []
    );
  }

  if (mode === "throughput" || mode === "both") {
    result.throughput = await measureThroughput(
      contract,
      signers,
      sellerAddress,
      batches,
      confirmations,
      amount
    );
  }

  result.meta.measurementStatus = "complete";
  result.meta.completedAt = new Date().toISOString();
  persist();

  if (result.latency) {
    const s = result.latency.statsSeconds;
    console.log("\n=== Latency Summary (seconds) ===");
    console.log(
      `success: ${result.latency.successfulSamples}/${result.latency.requestedSamples} (${result.latency.successRatePercent}%)`
    );
    console.log(
      `min=${s.min} avg=${s.avg} median=${s.median} p75=${s.p75} p90=${s.p90} p95=${s.p95} p99=${s.p99} max=${s.max}`
    );
  }

  console.log("\nWrote:", jsonPath);
  if (result.latency) console.log("Report:", reportPath);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = {
  main,
  buildLatencyResult,
  getWaitMilliseconds,
  isTransientNetworkError,
  loadResumableResult,
  percentile,
  retryTransient,
  stats,
};
