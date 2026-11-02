// Measures REAL per-function gas for both the optimized contract and the
// unoptimized baseline, by running the identical order lifecycle against each.
// Output: gas-data.json  (consumed by plot_gas.py)
//
//   npx hardhat run scripts/measure-gas.js
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

const AMOUNT = ethers.parseEther("1");
const PROOF = "ipfs://QmProof123";
const META = "ipfs://QmMetadata456";
const HOUR = 3600;

async function gasOf(txPromise) {
  const receipt = await (await txPromise).wait();
  return Number(receipt.gasUsed);
}

async function increaseTime(seconds) {
  await ethers.provider.send("evm_increaseTime", [seconds]);
  await ethers.provider.send("evm_mine", []);
}

// DeliveryContract.raiseDispute() la payable va yeu cau dat coc dung
// disputeBond(orderId) (10% gia tri don). DeliveryContractBaseline khong co
// khai niem coc (ham disputeBond khong ton tai) -> tra ve 0 de goi voi
// { value: 0 }, van hop le vi 0 luon duoc chap nhan bat ke ham co payable
// hay khong.
async function disputeBondOf(contract, orderId) {
  try {
    return await contract.disputeBond(orderId);
  } catch (error) {
    return 0n;
  }
}

// Run the full lifecycle against one contract, recording gasUsed per function.
async function measure(contractName, signers) {
  const [owner, buyer, seller, shipper, other] = signers;
  const factory = await ethers.getContractFactory(contractName);
  const c = await factory.deploy();
  await c.waitForDeployment();
  const deployReceipt = await c.deploymentTransaction().wait();
  const deploymentGas = Number(deployReceipt.gasUsed);

  const g = {};

  // --- Happy path: createOrder -> ... -> confirmDelivery -> withdraw (order 1)
  g.createOrder = await gasOf(
    c.connect(buyer).createOrder(seller.address, META, { value: AMOUNT })
  );
  g.assignShipper = await gasOf(
    c.connect(seller).assignShipper(1n, shipper.address)
  );
  g.acceptAssignment = await gasOf(c.connect(shipper).acceptAssignment(1n));
  g.markDelivered = await gasOf(c.connect(shipper).markDelivered(1n, PROOF));
  g.confirmDelivery = await gasOf(c.connect(buyer).confirmDelivery(1n));
  g.withdraw = await gasOf(c.connect(shipper).withdraw());

  // --- claimTimeout path (order 2)
  await c.connect(buyer).createOrder(seller.address, META, { value: AMOUNT });
  await c.connect(seller).assignShipper(2n, shipper.address);
  await c.connect(shipper).acceptAssignment(2n);
  await c.connect(shipper).markDelivered(2n, PROOF);
  await increaseTime(49 * HOUR);
  g.claimTimeout = await gasOf(c.connect(other).claimTimeout(2n));

  // --- dispute -> evidence -> resolveDispute path (order 3)
  await c.connect(buyer).createOrder(seller.address, META, { value: AMOUNT });
  await c.connect(seller).assignShipper(3n, shipper.address);
  await c.connect(shipper).acceptAssignment(3n);
  await c.connect(shipper).markDelivered(3n, PROOF);
  const bond3 = await disputeBondOf(c, 3n);
  g.raiseDispute = await gasOf(
    c.connect(buyer).raiseDispute(3n, "Package damaged", { value: bond3 })
  );
  g.submitEvidence = await gasOf(
    c.connect(buyer).submitEvidence(3n, "ipfs://buyer-evidence")
  );
  await c.connect(shipper).submitEvidence(3n, "ipfs://shipper-evidence");
  await increaseTime(24 * HOUR); // v1.1: EVIDENCE_WINDOW truoc khi phan xu
  g.resolveDispute = await gasOf(c.connect(owner).resolveDispute(3n, false));

  // --- claimDisputeTimeout path (order 4)
  await c.connect(buyer).createOrder(seller.address, META, { value: AMOUNT });
  await c.connect(seller).assignShipper(4n, shipper.address);
  await c.connect(shipper).acceptAssignment(4n);
  await c.connect(shipper).markDelivered(4n, PROOF);
  const bond4 = await disputeBondOf(c, 4n);
  await c.connect(buyer).raiseDispute(4n, "Wrong item", { value: bond4 });
  await increaseTime(73 * HOUR);
  g.claimDisputeTimeout = await gasOf(c.connect(other).claimDisputeTimeout(4n));

  return { gas: g, deploymentGas };
}

async function main() {
  const signers = await ethers.getSigners();

  console.log("Measuring OPTIMIZED  (DeliveryContract)...");
  const optimizedResult = await measure("DeliveryContract", signers);
  const optimized = optimizedResult.gas;

  console.log("Measuring BASELINE   (DeliveryContractBaseline)...");
  const baselineResult = await measure("DeliveryContractBaseline", signers);
  const baseline = baselineResult.gas;

  const deploymentGas = { optimized: optimizedResult.deploymentGas, baseline: baselineResult.deploymentGas };

  // Stable, lifecycle order for the chart
  const ORDER = [
    "createOrder",
    "assignShipper",
    "acceptAssignment",
    "markDelivered",
    "confirmDelivery",
    "claimTimeout",
    "raiseDispute",
    "submitEvidence",
    "resolveDispute",
    "claimDisputeTimeout",
    "withdraw",
  ];

  const rows = ORDER.map((fn) => ({
    function: fn,
    baseline: baseline[fn],
    optimized: optimized[fn],
    saved: baseline[fn] - optimized[fn],
    savedPct: +(((baseline[fn] - optimized[fn]) / baseline[fn]) * 100).toFixed(2),
  }));

  const out = {
    meta: {
      contract: "DeliveryContract",
      solc: "0.8.28",
      optimized: { optimizer: true, runs: 200, viaIR: true },
      baseline: "DeliveryContractBaseline.sol (naive: full-struct write-back, memory params)",
      note: "Both compiled with the same solc settings; only the source patterns differ.",
    },
    rows,
  };

  const outPath = path.join(__dirname, "..", "gas-data.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));

  // gas-final.{json,csv}: dinh dang dung theo TASK 3 (Function | Baseline gas |
  // Optimized gas | Difference | Change %). Change% = (Optimized-Baseline)/Baseline*100,
  // am = giam gas. Tach rieng deploymentGas (khong nam trong bang chinh).
  const finalRows = ORDER.map((fn) => ({
    function: fn,
    baselineGas: baseline[fn],
    optimizedGas: optimized[fn],
    difference: optimized[fn] - baseline[fn],
    changePct: +(((optimized[fn] - baseline[fn]) / baseline[fn]) * 100).toFixed(2),
  }));

  const finalOut = {
    meta: out.meta,
    deploymentGas: { optimized: deploymentGas.optimized, baseline: deploymentGas.baseline },
    rows: finalRows,
  };
  fs.writeFileSync(path.join(__dirname, "..", "gas-final.json"), JSON.stringify(finalOut, null, 2));

  const csvHeader = "function,baselineGas,optimizedGas,difference,changePct";
  const csvLines = finalRows.map(
    (r) => `${r.function},${r.baselineGas},${r.optimizedGas},${r.difference},${r.changePct}`
  );
  fs.writeFileSync(path.join(__dirname, "..", "gas-final.csv"), [csvHeader, ...csvLines].join("\n") + "\n");

  console.log("\nfunction              baseline   optimized     saved   saved%");
  for (const r of rows) {
    console.log(
      r.function.padEnd(20),
      String(r.baseline).padStart(8),
      String(r.optimized).padStart(10),
      String(r.saved).padStart(8),
      String(r.savedPct).padStart(7)
    );
  }
  console.log("\nDeployment gas - optimized:", deploymentGas.optimized, " baseline:", deploymentGas.baseline);
  console.log("\nWrote", outPath);
  console.log("Wrote", path.join(__dirname, "..", "gas-final.json"));
  console.log("Wrote", path.join(__dirname, "..", "gas-final.csv"));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
