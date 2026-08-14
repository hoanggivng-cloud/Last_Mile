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

// Run the full lifecycle against one contract, recording gasUsed per function.
async function measure(contractName, signers) {
  const [owner, buyer, seller, shipper, other] = signers;
  const factory = await ethers.getContractFactory(contractName);
  const c = await factory.deploy();
  await c.waitForDeployment();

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
  g.raiseDispute = await gasOf(
    c.connect(buyer).raiseDispute(3n, "Package damaged")
  );
  g.submitEvidence = await gasOf(
    c.connect(buyer).submitEvidence(3n, "ipfs://buyer-evidence")
  );
  await c.connect(shipper).submitEvidence(3n, "ipfs://shipper-evidence");
  g.resolveDispute = await gasOf(c.connect(owner).resolveDispute(3n, false));

  // --- claimDisputeTimeout path (order 4)
  await c.connect(buyer).createOrder(seller.address, META, { value: AMOUNT });
  await c.connect(seller).assignShipper(4n, shipper.address);
  await c.connect(shipper).acceptAssignment(4n);
  await c.connect(shipper).markDelivered(4n, PROOF);
  await c.connect(buyer).raiseDispute(4n, "Wrong item");
  await increaseTime(73 * HOUR);
  g.claimDisputeTimeout = await gasOf(c.connect(other).claimDisputeTimeout(4n));

  return g;
}

async function main() {
  const signers = await ethers.getSigners();

  console.log("Measuring OPTIMIZED  (DeliveryContract)...");
  const optimized = await measure("DeliveryContract", signers);

  console.log("Measuring BASELINE   (DeliveryContractBaseline)...");
  const baseline = await measure("DeliveryContractBaseline", signers);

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
  console.log("\nWrote", outPath);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
