const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

const DEFAULT_BATCHES = [50, 100, 200, 500];
const DEAD_SELLER = "0x000000000000000000000000000000000000dEaD";

function readList(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  return raw
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((x) => Number.isFinite(x) && x > 0);
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

function stats(values) {
  if (values.length === 0) {
    return { min: 0, max: 0, avg: 0, p50: 0, p95: 0 };
  }

  const sum = values.reduce((acc, x) => acc + x, 0);
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    avg: sum / values.length,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
  };
}

function csvEscape(value) {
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

async function deployIfNeeded(contractAddress) {
  if (contractAddress) {
    return ethers.getContractAt("DeliveryContract", contractAddress);
  }

  const factory = await ethers.getContractFactory("DeliveryContract");
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  return contract;
}

async function measureLatency(contract, signer, sampleCount, confirmations, amount) {
  const rows = [];

  for (let i = 1; i <= sampleCount; i++) {
    const start = Date.now();
    const tx = await contract
      .connect(signer)
      .createOrder(DEAD_SELLER, `latency-${hre.network.name}-${Date.now()}-${i}`, {
        value: amount,
      });
    const receipt = await tx.wait(confirmations);
    const seconds = (Date.now() - start) / 1000;

    rows.push({
      sample: i,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
      confirmations,
      latencySeconds: Number(seconds.toFixed(3)),
      gasUsed: receipt.gasUsed.toString(),
    });

    console.log(
      `latency sample ${i}/${sampleCount}: ${seconds.toFixed(3)}s (${tx.hash})`
    );
  }

  const latencyStats = stats(rows.map((row) => row.latencySeconds));
  return { rows, stats: latencyStats };
}

async function measureThroughput(contract, signers, batches, confirmations, amount) {
  const rows = [];
  const seller = signers[1] ?? signers[0];
  const buyers = signers.length > 2 ? signers.slice(2) : [signers[0]];

  for (const batchSize of batches) {
    const managedBuyers = buyers.map((buyer) => new ethers.NonceManager(buyer));
    const start = Date.now();
    const txPromises = [];

    for (let i = 0; i < batchSize; i++) {
      const buyer = managedBuyers[i % managedBuyers.length];
      txPromises.push(
        contract
          .connect(buyer)
          .createOrder(seller.address, `throughput-${batchSize}-${Date.now()}-${i}`, {
            value: amount,
          })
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
      durationSeconds: Number(seconds.toFixed(3)),
      achievedTps: Number(achievedTps.toFixed(3)),
      avgGasUsed: Number(gasStats.avg.toFixed(0)),
      p95GasUsed: Number(gasStats.p95.toFixed(0)),
    };

    rows.push(row);
    console.log(
      `throughput batch ${batchSize}: ${successful}/${batchSize} included, ${row.achievedTps} tx/s`
    );
  }

  return rows;
}

async function main() {
  const mode = process.env.PERF_MODE || "both";
  const confirmations = Number(process.env.PERF_CONFIRMATIONS || "1");
  const sampleCount = Number(process.env.PERF_LATENCY_SAMPLES || "5");
  const batches = readList("PERF_BATCHES", DEFAULT_BATCHES);
  const amount = ethers.parseEther(process.env.PERF_AMOUNT_ETH || "0.001");
  const contractAddress = process.env.PERF_CONTRACT_ADDRESS;

  const network = await ethers.provider.getNetwork();
  const signers = await ethers.getSigners();
  const contract = await deployIfNeeded(contractAddress);
  const resolvedAddress = await contract.getAddress();

  console.log("=== Performance Measurement ===");
  console.log("Network:", hre.network.name);
  console.log("Chain ID:", network.chainId.toString());
  console.log("Contract:", resolvedAddress);
  console.log("Mode:", mode);
  console.log("Confirmations:", confirmations);

  const result = {
    meta: {
      network: hre.network.name,
      chainId: network.chainId.toString(),
      contract: "DeliveryContract",
      contractAddress: resolvedAddress,
      solc: "0.8.28",
      optimizer: { enabled: true, runs: 200, viaIR: true },
      confirmations,
      amountEth: ethers.formatEther(amount),
      measuredAt: new Date().toISOString(),
    },
    latency: null,
    throughput: null,
  };

  if (mode === "latency" || mode === "both") {
    result.latency = await measureLatency(
      contract,
      signers[0],
      sampleCount,
      confirmations,
      amount
    );
  }

  if (mode === "throughput" || mode === "both") {
    result.throughput = await measureThroughput(
      contract,
      signers,
      batches,
      confirmations,
      amount
    );
  }

  const outDir = path.join(__dirname, "..", "performance-data");
  fs.mkdirSync(outDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `${hre.network.name}-${stamp}`;
  const jsonPath = path.join(outDir, `${baseName}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2));

  if (result.latency) {
    writeCsv(path.join(outDir, `${baseName}-latency.csv`), result.latency.rows);
  }
  if (result.throughput) {
    writeCsv(path.join(outDir, `${baseName}-throughput.csv`), result.throughput);
  }

  console.log("\nWrote:", jsonPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
