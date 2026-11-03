// ═══════════════════════════════════════════════════════════════
//  Do transaction-confirmation latency cua createOrder() tren Sepolia
//  - THIET KE CHO NGHIEN CUU, thay the phep do cu (5 tx lien tiep, 5 block
//    lien tiep, trung binh 10.42s chi phan anh nhip block, khong phai
//    latency doc lap).
//
//  Phuong phap:
//    - n giao dich createOrder() (mac dinh 30), GUI TUAN TU (cho receipt
//      xong moi gui tx tiep theo - bat buoc vi cung mot buyer wallet =
//      cung mot chuoi nonce; gui song song se tao phu thuoc nhan tao giua
//      cac mau va pha vo tinh doc lap thong ke).
//    - Giua hai tx: nghi ngau nhien (phan phoi deu lien tuc) trong khoang
//      [MIN_DELAY_SEC, MAX_DELAY_SEC] giay (mac dinh 60-600s = 1-10 phut).
//    - Moi tx ghi 3 moc thoi gian: t0 (truoc khi gui) -> t1 (RPC tra ve tx
//      hash) -> t2 (nhan receipt voi N confirmation). Bao cao:
//        totalLatencySeconds        = t2 - t0   (metric chinh, dinh nghia
//                                      "broadcast -> inclusion + receipt")
//        submissionLatencySeconds   = t1 - t0   (round-trip client<->RPC)
//        confirmationLatencySeconds = t2 - t1   (cho mempool + vao block)
//    - Luu CSV + JSON NGAY sau moi tx (khong mat du lieu neu script dung
//      giua chung).
//
//  Chay (Sepolia that, TON PHI SEPOLIA ETH THAT):
//    npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
//
//  Test nhanh, khong ton nhieu phi (2 tx, delay 5-10s):
//    NUM_TX=2 MIN_DELAY_SEC=5 MAX_DELAY_SEC=10 \
//      npx hardhat run scripts/measure-sepolia-latency.js --network sepolia
//
//  Dry-run AN TOAN tren mang local (khong ton phi that, chi kiem tra logic):
//    NUM_TX=3 MIN_DELAY_SEC=1 MAX_DELAY_SEC=2 \
//      npx hardhat run scripts/measure-sepolia-latency.js
// ═══════════════════════════════════════════════════════════════

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

// ---------- Cau hinh tu .env / bien moi truong ----------
const NUM_TX = Number(process.env.NUM_TX || 30);
const MIN_DELAY_SEC = Number(process.env.MIN_DELAY_SEC || 60);
const MAX_DELAY_SEC = Number(process.env.MAX_DELAY_SEC || 600);
const ORDER_VALUE_ETH = process.env.ORDER_VALUE_ETH || "0.00002";
const SELLER_ADDRESS =
  process.env.SELLER_ADDRESS || "0x000000000000000000000000000000000000dead";
const CONFIRMATIONS = Number(process.env.CONFIRMATIONS || 1);
const TX_TIMEOUT_MS = Number(process.env.TX_TIMEOUT_MS || 300_000);
const MAX_RPC_RETRIES = 3;
// He so du phong khi uoc tinh balance toi thieu can co (gia gas co the dao
// dong trong suot ~vai gio thi nghiem). Chi dung de CANH BAO/CHAN som,
// khong anh huong den gas thuc te tra cho tung tx (do EIP-1559 tu dieu tiet).
const BALANCE_SAFETY_MULTIPLIER = Number(process.env.BALANCE_SAFETY_MULTIPLIER || 2);
// FEE_FROM_RPC=1: dat maxFeePerGas/maxPriorityFeePerGas theo getFeeData() cua RPC cho moi tx. Mac dinh
// (khong dat) giu hanh vi cu - Hardhat tu tinh phi, co the roi ve priority fee 1 gwei khi base fee chi vai
// chuc wei, lam "gas * maxFee" vuot so du vi it ETH du phi thuc tra rat nho.
const FEE_FROM_RPC = process.env.FEE_FROM_RPC === "1";

async function feeOverrides() {
  if (!FEE_FROM_RPC) return {};
  const fee = await ethers.provider.getFeeData();
  return { maxFeePerGas: fee.maxFeePerGas, maxPriorityFeePerGas: fee.maxPriorityFeePerGas };
}

if (!Number.isFinite(NUM_TX) || NUM_TX < 1) {
  throw new Error("NUM_TX phai la so nguyen duong");
}
if (!Number.isFinite(MIN_DELAY_SEC) || !Number.isFinite(MAX_DELAY_SEC) || MIN_DELAY_SEC < 0 || MAX_DELAY_SEC < MIN_DELAY_SEC) {
  throw new Error("MIN_DELAY_SEC/MAX_DELAY_SEC khong hop le (can 0 <= MIN <= MAX)");
}

const CSV_NUMBER_FIELDS = new Set([
  "txNumber",
  "nonce",
  "blockNumber",
  "effectiveGasPrice",
  "confirmationsRequested",
  "latencySeconds",
  "submissionLatencySeconds",
  "confirmationLatencySeconds",
  "delayBeforeNextTx",
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Giong pattern trong scripts/measure-performance.js: PHAI clearTimeout khi
// promise chinh thang, neu khong timer con lai (vd 300s) se giu Node process
// song them nhieu phut sau khi tx da xong tu lau, lam tri hoan output/exit.
async function withTimeout(promise, timeoutMs, label) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}

function round(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Number(value.toFixed(digits));
}

// Noi suy tuyen tinh - cung phuong phap voi scripts/measure-performance.js
// de nhat quan trong toan bo repo.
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

function computeStats(values) {
  const xs = values.filter(Number.isFinite);
  if (xs.length === 0) {
    return { n: 0, mean: null, median: null, sd: null, min: null, max: null, p25: null, p75: null, p95: null, iqr: null };
  }
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const p25 = percentile(xs, 25);
  const p75 = percentile(xs, 75);
  return {
    n,
    mean: round(mean),
    median: round(percentile(xs, 50)),
    sd: round(Math.sqrt(variance)),
    min: round(Math.min(...xs)),
    max: round(Math.max(...xs)),
    p25: round(p25),
    p75: round(p75),
    p95: round(percentile(xs, 95)),
    iqr: round(p75 - p25),
  };
}

function randomDelaySeconds() {
  return MIN_DELAY_SEC + Math.random() * (MAX_DELAY_SEC - MIN_DELAY_SEC);
}

function csvEscape(value) {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeCsv(filePath, rows) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(","), ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(","))];
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`);
}

// Doc lai CSV tu dia (khong dung du lieu con trong bo nho) de recompute thong
// ke doc lap - dung lam buoc kiem chung "khong tin vao cung mot lan tinh".
function readCsv(filePath) {
  const text = fs.readFileSync(filePath, "utf8").trim();
  if (!text) return [];
  const lines = text.split("\n");
  const headers = lines[0].split(",");
  return lines.slice(1).map((line) => {
    // csvEscape() chi quote khi can (dau phay/ngoac kep/xuong dong) nen parser
    // don gian nay xu ly dung ca truong khong quote lan co quote.
    const values = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === ",") { values.push(cur); cur = ""; }
      else cur += ch;
    }
    values.push(cur);
    const row = {};
    headers.forEach((h, idx) => (row[h] = values[idx]));
    return row;
  });
}

function hydrateCsvRow(rawRow) {
  return Object.fromEntries(
    Object.entries(rawRow).map(([key, value]) => {
      if (value === "") return [key, null];
      if (CSV_NUMBER_FIELDS.has(key)) return [key, Number(value)];
      return [key, value];
    })
  );
}

// Chi resume tu day success lien tuc TX 1..N. Cac dong failed o cuoi file
// (vi du TX 14 bi RPC timeout) bi loai bo, de TX do duoc thu lai dung so thu tu.
function loadResumeRows(filePath, targetSamples) {
  const printResumeCheck = (successfulCount) => {
    console.log("\n=== RESUME CHECK ===");
    console.log("\nCSV:");
    console.log(filePath);
    console.log("\nSuccessful samples found:");
    console.log(successfulCount);
    console.log("\nNext transaction:");
    console.log(
      successfulCount < targetSamples
        ? `${successfulCount + 1}/${targetSamples}`
        : `none (${targetSamples}/${targetSamples} complete)`
    );
  };

  if (!fs.existsSync(filePath)) {
    printResumeCheck(0);
    return [];
  }

  // Parse tren toan bo noi dung thay vi split(",") hoac split theo tung
  // dong. Cach nay ho tro field duoc quote, dau phay, dau quote escaped
  // ("") va ca ky tu xuong dong nam ben trong field duoc quote.
  const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const records = [];
  let record = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];

    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"') {
      inQuotes = true;
    } else if (character === ",") {
      record.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      record.push(field);
      field = "";
      if (record.some((value) => value !== "")) records.push(record);
      record = [];
      if (character === "\r" && text[index + 1] === "\n") index++;
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    throw new Error("CSV resume co quoted field chua duoc dong");
  }
  if (field !== "" || record.length > 0) {
    record.push(field);
    if (record.some((value) => value !== "")) records.push(record);
  }

  if (records.length === 0) {
    printResumeCheck(0);
    return [];
  }

  const headers = records.shift().map((header) => header.trim());
  const txNumberColumn = headers.indexOf("txNumber");
  const statusColumn = headers.indexOf("status");
  if (txNumberColumn === -1 || statusColumn === -1) {
    throw new Error("CSV resume thieu cot txNumber hoac status");
  }

  const parsedRows = records.map((values) => {
      const rawRow = {};
      headers.forEach((header, index) => {
        rawRow[header] = values[index] ?? "";
      });
      return hydrateCsvRow(rawRow);
    });

  // Khong tu dong gui lai mot TX da co hash nhung chua xac dinh duoc receipt.
  // Can doi chieu hash do truoc de tranh duplicate transaction logic.
  const unresolvedSentRow = parsedRows.find(
    (row) =>
      (row.status === "pending" || row.status === "incomplete") &&
      typeof row.txHash === "string" &&
      row.txHash.length > 0
  );
  if (unresolvedSentRow) {
    throw new Error(
      `TX ${unresolvedSentRow.txNumber} da co hash ${unresolvedSentRow.txHash} nhung chua hoan tat receipt; ` +
        "khong resume tu dong de tranh duplicate transaction"
    );
  }

  const successfulRows = parsedRows
    .filter((row) => row.status === "success")
    .filter(
      (row) =>
        Number.isInteger(row.txNumber) &&
        row.txNumber >= 1 &&
        row.txNumber <= targetSamples
    )
    .sort((left, right) => left.txNumber - right.txNumber);

  // Chi lay day success lien tuc 1..N. Failed sample bi bo qua; duplicate
  // success cung txNumber cung bi bo qua. Neu co success sau mot khoang
  // trong, dung tai khoang trong de resume dung transaction con thieu.
  const resumeRows = [];
  let expectedTxNumber = 1;
  for (const row of successfulRows) {
    if (row.txNumber < expectedTxNumber) continue;
    if (row.txNumber > expectedTxNumber) break;
    resumeRows.push(row);
    expectedTxNumber++;
  }

  printResumeCheck(resumeRows.length);
  return resumeRows;
}

function errorText(error) {
  return String(error?.shortMessage || error?.reason || error?.message || error);
}

function isTransientRpcError(error) {
  const details = [];
  let current = error;
  for (let depth = 0; current && depth < 6; depth++) {
    details.push(current.name, current.code, current.shortMessage, current.reason, current.message);
    current = current.cause;
  }
  const message = details.filter(Boolean).join(" ").toLowerCase();
  return [
    "connecttimeouterror",
    "connect timeout",
    "timeout",
    "timed out",
    "network error",
    "network_error",
    "rpc unavailable",
    "service unavailable",
    "server_error",
    "econnreset",
    "econnrefused",
    "etimedout",
    "enetunreach",
    "socket hang up",
    "bad gateway",
    "gateway timeout",
    "502",
    "503",
    "504",
  ].some((pattern) => message.includes(pattern));
}

async function retryTransientRpc(operation, label) {
  for (let attempt = 1; attempt <= MAX_RPC_RETRIES + 1; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (!isTransientRpcError(error) || attempt > MAX_RPC_RETRIES) throw error;
      console.log(`${label} attempt ${attempt} failed: ${errorText(error)}`);
      console.log(`Retrying (${attempt}/${MAX_RPC_RETRIES})...`);
    }
  }
  throw new Error(`${label} failed without result`);
}

function findDeployedAddress(chainId) {
  const filePath = path.join(
    __dirname, "..", "ignition", "deployments", `chain-${chainId}`, "deployed_addresses.json"
  );
  if (!fs.existsSync(filePath)) return null;
  const addresses = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const entry = Object.entries(addresses).find(([key]) => key.endsWith("#DeliveryContract"));
  return entry ? entry[1] : null;
}

// ---------- Output D: kiem tra chat luong mau ----------
function assessSampleQuality(rows) {
  const ok = rows.filter((r) => r.status === "success");
  const blockNumbers = ok.map((r) => r.blockNumber).filter((b) => b !== null);

  // Khoang cach block giua 2 tx LIEN TIEP trong thi nghiem (khong phai giua
  // 2 block lien tiep cua chain).
  const blockGaps = [];
  for (let i = 1; i < blockNumbers.length; i++) {
    blockGaps.push(blockNumbers[i] - blockNumbers[i - 1]);
  }
  const consecutiveBlockCount = blockGaps.filter((g) => g === 1).length;
  const sameBlockCount = blockGaps.filter((g) => g === 0).length;

  const latencies = ok.map((r) => r.latencySeconds).filter(Number.isFinite);
  const stats = computeStats(latencies);

  // Outlier: quy uoc |x - median| > 3 * MAD-tuong-duong (dung SD don gian,
  // ghi ro trong bao cao day la quy uoc, khong phai kiem dinh thong ke chinh
  // thuc).
  const outliers = stats.sd
    ? ok
        .filter((r) => Number.isFinite(r.latencySeconds) && Math.abs(r.latencySeconds - stats.mean) > 3 * stats.sd)
        .map((r) => ({ txNumber: r.txNumber, latencySeconds: r.latencySeconds }))
    : [];

  // Latency co "tap trung quanh block interval Sepolia" khong: dem so mau
  // roi vao [8s, 16s] (bao quanh ~12s block time danh nghia cua Sepolia).
  const nearBlockInterval = latencies.filter((v) => v >= 8 && v <= 16).length;

  // Do phan tan theo thoi gian: tong thoi gian thuc te trai qua tu tx dau
  // den tx cuoi, so voi ky vong ly thuyet.
  const broadcastTimes = ok.map((r) => new Date(r.submittedAt).getTime()).sort((a, b) => a - b);
  const actualSpanSeconds =
    broadcastTimes.length >= 2 ? (broadcastTimes[broadcastTimes.length - 1] - broadcastTimes[0]) / 1000 : 0;
  const expectedSpanMidpointSeconds = (rows.length - 1) * ((MIN_DELAY_SEC + MAX_DELAY_SEC) / 2);

  return {
    successfulSamples: ok.length,
    totalSamples: rows.length,
    blockNumbersObserved: blockNumbers,
    blockGapsBetweenConsecutiveTx: blockGaps,
    txPairsInConsecutiveBlocks: consecutiveBlockCount,
    txPairsInSameBlock: sameBlockCount,
    outliers,
    samplesNearSepoliaBlockInterval_8to16s: nearBlockInterval,
    samplesNearSepoliaBlockIntervalPct: ok.length ? round((nearBlockInterval / ok.length) * 100, 1) : null,
    actualExperimentSpanSeconds: round(actualSpanSeconds),
    expectedExperimentSpanMidpointSeconds: round(expectedSpanMidpointSeconds),
    interpretationNote:
      "txPairsInConsecutiveBlocks/txPairsInSameBlock cao (gan bang tong so cap) se cho thay mau van bi don vao nhip block, " +
      "giong loi thi nghiem cu. samplesNearSepoliaBlockIntervalPct cao (VD >80%) la dau hieu ket qua bi chi phoi boi block interval " +
      "thay vi phan anh bien dong that cua mang.",
  };
}

async function main() {
  const network = await ethers.provider.getNetwork();
  const [buyer] = await ethers.getSigners();

  // Xac dinh trang thai resume truoc khi tinh chi phi con lai. Buoc nay chi
  // doc CSV; khong ghi lai hay "chuan hoa" du lieu experiment hien co.
  // LATENCY_OUT_DIR cho phep ghi ra thu muc khac (vd results/sepolia-v1.1) ma khong dung vao du lieu v1.
  const outDir = process.env.LATENCY_OUT_DIR
    ? path.resolve(process.env.LATENCY_OUT_DIR)
    : path.join(__dirname, "..", "notebook", "latency", "sepolia-30-controlled");
  fs.mkdirSync(outDir, { recursive: true });
  const suffix = NUM_TX === 30 ? "30" : `test-${NUM_TX}`;
  const csvPath = path.join(outDir, `sepolia-latency-${suffix}.csv`);
  const jsonPath = path.join(outDir, `sepolia-latency-${suffix}.json`);
  const statsPath = path.join(outDir, "sepolia-latency-stats.json");
  const rows = loadResumeRows(csvPath, NUM_TX);
  const existingSuccessfulSamples = rows.length;
  const startTxNumber = existingSuccessfulSamples + 1;
  const remainingSamples = NUM_TX - existingSuccessfulSamples;

  const configuredAddress = process.env.LATENCY_CONTRACT_ADDRESS || process.env.CONTRACT_ADDRESS;
  const contractAddress = configuredAddress || findDeployedAddress(network.chainId.toString());
  if (!contractAddress) {
    throw new Error(
      "Khong tim thay dia chi contract. Set CONTRACT_ADDRESS hoac deploy qua Ignition truoc (chain-" +
        network.chainId +
        "/deployed_addresses.json)."
    );
  }
  if (!ethers.isAddress(contractAddress)) {
    throw new Error(`CONTRACT_ADDRESS khong hop le: ${contractAddress}`);
  }

  // ---------- Preflight: mang, contract, balance (Buoc 7 muc 1-4) ----------
  console.log("=== Preflight checks ===");
  console.log("Network:", hre.network.name, `(chainId ${network.chainId})`);
  if (hre.network.name === "sepolia" && network.chainId !== 11155111n) {
    throw new Error(`Network 'sepolia' nhung chainId thuc te la ${network.chainId}, khong phai 11155111`);
  }

  const code = await ethers.provider.getCode(contractAddress);
  if (code === "0x") {
    throw new Error(`Khong co bytecode tai ${contractAddress} tren ${hre.network.name}`);
  }
  const bytecodeHash = ethers.keccak256(code);
  console.log("Contract:", contractAddress);
  console.log("Bytecode keccak256 (van tay de doi chieu voi source):", bytecodeHash);

  const abi = [
    "function createOrder(address sellerAddr, string metadataURI) payable returns (uint256 orderId)",
    "function totalOrders() view returns (uint256)",
  ];
  const contract = new ethers.Contract(contractAddress, abi, buyer);

  const totalOrdersBefore = await contract.totalOrders();
  console.log("totalOrders() hien tai:", totalOrdersBefore.toString(), "(xac nhan contract con song)");

  const buyerBalance = await ethers.provider.getBalance(buyer.address);
  console.log("Buyer:", buyer.address);
  console.log("Buyer balance:", ethers.formatEther(buyerBalance), "ETH");

  const orderValueWei = ethers.parseEther(ORDER_VALUE_ETH);
  if (orderValueWei <= 0n) throw new Error("ORDER_VALUE_ETH phai > 0");

  const estimatedGas = await contract.createOrder.estimateGas(SELLER_ADDRESS, "preflight-estimate", {
    value: orderValueWei,
  });
  const feeData = await ethers.provider.getFeeData();
  const planningGasPrice = (feeData.maxFeePerGas || feeData.gasPrice) * BigInt(BALANCE_SAFETY_MULTIPLIER);
  const estimatedCostPerTx = orderValueWei + estimatedGas * planningGasPrice;
  const estimatedTotalCost = estimatedCostPerTx * BigInt(remainingSamples);

  console.log("Uoc tinh gas / tx (estimateGas that):", estimatedGas.toString());
  console.log(
    "Uoc tinh chi phi toi thieu can co cho",
    remainingSamples,
    "tx con lai (gia gas x" + BALANCE_SAFETY_MULTIPLIER + " du phong):",
    ethers.formatEther(estimatedTotalCost),
    "ETH"
  );

  if (buyerBalance < estimatedTotalCost) {
    throw new Error(
      `Balance khong du: co ${ethers.formatEther(buyerBalance)} ETH, can toi thieu uoc tinh ${ethers.formatEther(
        estimatedTotalCost
      )} ETH. Nap them Sepolia ETH truoc khi chay lai.`
    );
  }
  console.log("Balance check: DU (co du phong x" + BALANCE_SAFETY_MULTIPLIER + ")");

  // ---------- Output metadata ----------
  let originalStartedAtIso = null;
  if (fs.existsSync(jsonPath)) {
    try {
      originalStartedAtIso = JSON.parse(fs.readFileSync(jsonPath, "utf8"))?.meta?.startedAtIso || null;
    } catch (error) {
      throw new Error(`Khong doc duoc JSON resume ${jsonPath}: ${errorText(error)}`);
    }
  }
  const meta = {
    experiment: "createOrder() transaction-confirmation latency, Sepolia",
    startedAtIso: originalStartedAtIso || new Date().toISOString(),
    network: hre.network.name,
    chainId: network.chainId.toString(),
    contractAddress,
    contractBytecodeKeccak256: bytecodeHash,
    buyerAddress: buyer.address,
    sellerAddress: SELLER_ADDRESS,
    orderValueEth: ORDER_VALUE_ETH,
    feeMode: FEE_FROM_RPC ? "rpc getFeeData() maxFeePerGas/maxPriorityFeePerGas per tx" : "hardhat default",
    confirmationsRequested: CONFIRMATIONS,
    requestedSamples: NUM_TX,
    minDelaySec: MIN_DELAY_SEC,
    maxDelaySec: MAX_DELAY_SEC,
    delayDistribution: "continuous uniform, Math.random() (khong phai CSPRNG - khong can thiet cho jitter thoi gian)",
    rpcProviderHost: (() => {
      try {
        return new URL(hre.network.config.url).hostname;
      } catch {
        return null;
      }
    })(),
    ethersVersion: ethers.version,
    hardhatVersion: require("hardhat/package.json").version,
    nodeVersion: process.version,
    latencyDefinition: {
      totalLatencySeconds: "t2 - t0: tu ngay truoc khi goi sendTransaction den khi nhan receipt (N confirmation)",
      submissionLatencySeconds: "t1 - t0: RPC tra ve tx hash (vao mempool)",
      confirmationLatencySeconds: "t2 - t1: cho mempool + vao block + client phat hien receipt",
    },
  };

  for (const row of rows) {
    if (String(row.chainId) !== network.chainId.toString()) {
      throw new Error(`CSV resume thuoc chainId ${row.chainId}, khong phai ${network.chainId}`);
    }
    if (String(row.contractAddress).toLowerCase() !== contractAddress.toLowerCase()) {
      throw new Error(`CSV resume thuoc contract ${row.contractAddress}, khong phai ${contractAddress}`);
    }
    if (String(row.buyer).toLowerCase() !== buyer.address.toLowerCase()) {
      throw new Error(`CSV resume thuoc buyer ${row.buyer}, khong phai ${buyer.address}`);
    }
    if (String(row.seller).toLowerCase() !== SELLER_ADDRESS.toLowerCase()) {
      throw new Error(`CSV resume thuoc seller ${row.seller}, khong phai ${SELLER_ADDRESS}`);
    }
    if (String(row.value) !== ORDER_VALUE_ETH) {
      throw new Error(`CSV resume dung value ${row.value} ETH, khong phai ${ORDER_VALUE_ETH} ETH`);
    }
  }

  const persist = () => {
    writeCsv(csvPath, rows);
    fs.writeFileSync(jsonPath, JSON.stringify({ meta, rows }, null, 2));
  };

  console.log("\n==============================");
  console.log("LATENCY EXPERIMENT STATUS");
  console.log("==============================");
  console.log("\nNetwork:");
  console.log(`${hre.network.name} (chainId ${network.chainId})`);
  console.log("\nContract:");
  console.log(contractAddress);
  console.log("\nTarget samples:");
  console.log(NUM_TX);
  console.log("\nExisting samples:");
  console.log(`${existingSuccessfulSamples}/${NUM_TX}`);
  console.log("\nResume point:");
  console.log(startTxNumber <= NUM_TX ? `TX ${startTxNumber}` : "Already complete");

  if (existingSuccessfulSamples > 0) {
    console.log("\n=== RESUME MODE ===");
    console.log(`Existing successful samples: ${existingSuccessfulSamples}/${NUM_TX}`);
    if (startTxNumber <= NUM_TX) {
      console.log(`Continue from TX ${startTxNumber}/${NUM_TX}`);
    }
  }

  for (let i = startTxNumber; i <= NUM_TX; i++) {
    console.log(`\n--- TX ${i}/${NUM_TX} ---`);
    const metadataId = `sepolia-latency-${suffix}-seq${i}-${Date.now()}`;

    // Ten field khop chinh xac yeu cau TASK 4: txNumber, txHash, nonce,
    // contractAddress, buyer, seller, value, submittedAt, receiptAt,
    // latencySeconds, blockNumber, blockTimestamp, gasUsed, effectiveGasPrice,
    // status, delayBeforeNextTx (+ them mot so field phu de doi chieu/tai hien).
    const row = {
      txNumber: i,
      chainId: network.chainId.toString(),
      contractAddress,
      buyer: buyer.address,
      seller: SELLER_ADDRESS,
      value: ORDER_VALUE_ETH,
      metadataId,
      nonce: null,
      status: "failed",
      txHash: null,
      submittedAt: null,
      rpcAckAt: null,
      receiptAt: null,
      blockNumber: null,
      blockTimestamp: null,
      gasUsed: null,
      effectiveGasPrice: null,
      confirmationsRequested: CONFIRMATIONS,
      latencySeconds: null,
      submissionLatencySeconds: null,
      confirmationLatencySeconds: null,
      delayBeforeNextTx: null,
      errorMessage: null,
    };

    let t0Ns;
    let t1Ns;
    let tx = null;
    let receipt = null;

    try {
      for (let attempt = 1; attempt <= MAX_RPC_RETRIES + 1; attempt++) {
        try {
          // Neu da co hash, lan retry chi cho lai receipt cua cung transaction;
          // tuyet doi khong goi createOrder() lan nua.
          if (!tx) {
            t0Ns = process.hrtime.bigint();
            row.submittedAt = new Date().toISOString();

            if (row.nonce === null) {
              row.nonce = await ethers.provider.getTransactionCount(buyer.address, "pending");
            }

            tx = await contract.createOrder(SELLER_ADDRESS, metadataId, {
              value: orderValueWei,
              nonce: row.nonce,
              ...(await feeOverrides()),
            });

            t1Ns = process.hrtime.bigint();
            row.txHash = tx.hash;
            row.rpcAckAt = new Date().toISOString();
            row.submissionLatencySeconds = round(Number(t1Ns - t0Ns) / 1e9);
          }

          receipt = await withTimeout(tx.wait(CONFIRMATIONS), TX_TIMEOUT_MS, `tx ${i} confirmation`);
          console.log(`Attempt ${attempt} successful`);
          break;
        } catch (error) {
          const message = errorText(error);
          if (!isTransientRpcError(error) || attempt > MAX_RPC_RETRIES) throw error;

          console.log(`Attempt ${attempt} failed: ${message}`);
          console.log(`Retrying (${attempt}/${MAX_RPC_RETRIES})...`);

          // Chua nhan hash: cho phep gui lai cung TX number va nonce. Da nhan
          // hash: giu nguyen tx de lan lap sau chi goi tx.wait() lai.
          if (!row.txHash) tx = null;
        }
      }

      if (!receipt) throw new Error(`Khong nhan duoc receipt cho TX ${i}`);

      const t2Ns = process.hrtime.bigint();
      row.receiptAt = new Date().toISOString();
      row.blockNumber = receipt.blockNumber;
      row.gasUsed = receipt.gasUsed.toString();
      row.effectiveGasPrice = round(Number(ethers.formatUnits(receipt.gasPrice ?? 0n, "gwei")), 6);
      row.status = receipt.status === 1 ? "success" : "reverted";

      row.latencySeconds = round(Number(t2Ns - t0Ns) / 1e9);
      row.confirmationLatencySeconds = round(Number(t2Ns - t1Ns) / 1e9);

      if (row.status !== "success") {
        throw new Error(`TX ${i} reverted in block ${receipt.blockNumber}`);
      }

      const block = await retryTransientRpc(
        () => ethers.provider.getBlock(receipt.blockNumber),
        `tx ${i} getBlock`
      );
      row.blockTimestamp = block ? new Date(Number(block.timestamp) * 1000).toISOString() : null;

      const onChainCount = await retryTransientRpc(() => contract.totalOrders(), `tx ${i} totalOrders`);
      row.onChainOrderId = onChainCount.toString();

      console.log("\nStatus:");
      console.log(row.status.toUpperCase());
      console.log("\nHash:");
      console.log(row.txHash);
      console.log("\nBlock:");
      console.log(row.blockNumber);
      console.log("\nGas:");
      console.log(row.gasUsed);
      console.log("\nLatency:");
      console.log(`${row.latencySeconds} seconds`);
      console.log("\nProgress:");
      console.log(`${i}/${NUM_TX} completed`);
    } catch (error) {
      // Neu chua nhan duoc hash thi chua co bang chung transaction da duoc
      // gui: khong tao row failed va dung de lan sau van resume dung TX nay.
      if (!row.txHash) {
        console.error(`TX ${i}/${NUM_TX} stopped before transaction hash: ${errorText(error)}`);
        throw error;
      }

      row.errorMessage = errorText(error);
      if (row.status === "failed") row.status = receipt ? "incomplete" : "pending";
      rows.push(row);
      persist();
      console.error(`TX ${i}/${NUM_TX} stopped with status=${row.status}: ${row.errorMessage}`);
      throw error;
    }

    rows.push(row);
    persist(); // luu CSV+JSON ngay sau tung transaction

    if (i < NUM_TX) {
      const delaySec = randomDelaySeconds();
      rows[rows.length - 1].delayBeforeNextTx = round(delaySec);
      persist();
      console.log(`  nghi ${delaySec.toFixed(1)}s truoc tx tiep theo...\n`);
      await sleep(delaySec * 1000);
    }
  }

  // ---------- Thong ke cuoi (Output C) ----------
  const successRows = rows.filter((r) => r.status === "success");
  const totalStats = computeStats(successRows.map((r) => r.latencySeconds));
  const submissionStats = computeStats(successRows.map((r) => r.submissionLatencySeconds));
  const confirmationStats = computeStats(successRows.map((r) => r.confirmationLatencySeconds));

  const quality = assessSampleQuality(rows);

  meta.completedAtIso = new Date().toISOString();
  meta.successfulSamples = successRows.length;
  meta.failedSamples = rows.length - successRows.length;
  meta.totalLatencyStatsSeconds = totalStats;
  meta.submissionLatencyStatsSeconds = submissionStats;
  meta.confirmationLatencyStatsSeconds = confirmationStats;
  meta.sampleQuality = quality;
  persist();

  // ---------- Recompute doc lap tu CSV vua ghi (khong dung so da tinh tren) ----------
  const csvRows = readCsv(csvPath);
  const csvSuccess = csvRows.filter((r) => r.status === "success");
  const csvLatencies = csvSuccess.map((r) => Number(r.latencySeconds)).filter(Number.isFinite);
  const recomputedStats = computeStats(csvLatencies);
  const statsMatchLiveComputation = JSON.stringify(recomputedStats) === JSON.stringify(totalStats);

  fs.writeFileSync(
    statsPath,
    JSON.stringify(
      {
        recomputedFrom: csvPath,
        recomputedAtIso: new Date().toISOString(),
        n: csvRows.length,
        successfulSamples: csvSuccess.length,
        failedSamples: csvRows.length - csvSuccess.length,
        latencySecondsStats: recomputedStats,
        submissionLatencySecondsStats: submissionStats,
        confirmationLatencySecondsStats: confirmationStats,
        matchesLiveInMemoryComputation: statsMatchLiveComputation,
        sampleQuality: quality,
      },
      null,
      2
    )
  );
  const projectDir = path.join(__dirname, "..");
  const displayPath = (filePath) => path.relative(projectDir, filePath).replace(/\\/g, "/");

  console.log("\n==============================");
  console.log("FINAL LATENCY RESULT");
  console.log("==============================");
  console.log("\nSuccessful samples:");
  console.log(`${successRows.length}/${NUM_TX}`);
  console.log("\nFailed samples:");
  console.log(rows.length - successRows.length);
  console.log("\nTotal latency:\n");
  console.log(`n = ${totalStats.n}`);
  console.log(`mean = ${totalStats.mean}`);
  console.log(`median = ${totalStats.median}`);
  console.log(`std = ${totalStats.sd}`);
  console.log(`min = ${totalStats.min}`);
  console.log(`max = ${totalStats.max}`);
  console.log(`p25 = ${totalStats.p25}`);
  console.log(`p75 = ${totalStats.p75}`);
  console.log(`p95 = ${totalStats.p95}`);
  console.log("\nSample quality:\n");
  console.log(
    `Consecutive block pairs: ${quality.txPairsInConsecutiveBlocks}/${quality.blockGapsBetweenConsecutiveTx.length}`
  );
  console.log(`Same block transactions: ${quality.txPairsInSameBlock}/${quality.blockGapsBetweenConsecutiveTx.length}`);
  console.log(`Outliers: ${quality.outliers.length}`);
  console.log("\nOutput files:\n");
  console.log("CSV:");
  console.log(displayPath(csvPath));
  console.log("\nJSON:");
  console.log(displayPath(jsonPath));
  console.log("\nStats:");
  console.log(displayPath(statsPath));
}

if (require.main === module) {
  main().catch((error) => {
    console.error("FATAL:", error);
    process.exitCode = 1;
  });
}

module.exports = { main, computeStats, percentile, assessSampleQuality, randomDelaySeconds };
