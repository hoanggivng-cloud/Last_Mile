const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

// ═══════════════════════════════════════════════════════════════
//  DeliveryContract — Deploy Script
//  Hỗ trợ: localNode (Hardhat node / Anvil) | Hardhat Network | Sepolia (public)
//  Ganache đã ngừng phát triển từ 02/2024, không còn được hỗ trợ ở đây.
//  Chạy: npx hardhat run scripts/deploy.js --network <network>
// ═══════════════════════════════════════════════════════════════

async function main() {
  // ── 1. Thông tin network ───────────────────────────────────
  const network = hre.network.name;
  const chainId = (await hre.ethers.provider.getNetwork()).chainId;

  console.log("\n╔══════════════════════════════════════════════════╗");
  console.log("║       DeliveryContract — Deploy Script           ║");
  console.log("╚══════════════════════════════════════════════════╝");
  console.log(`\n📡 Network  : ${network}`);
  console.log(`🔗 Chain ID : ${chainId}`);

  // ── 2. Thông tin deployer ──────────────────────────────────
  const [deployer] = await hre.ethers.getSigners();
  const balanceBefore = await hre.ethers.provider.getBalance(deployer.address);

  console.log(`\n👤 Deployer : ${deployer.address}`);
  console.log(`💰 Balance  : ${hre.ethers.formatEther(balanceBefore)} ETH`);

  if (balanceBefore === 0n) {
    throw new Error("❌ Deployer có số dư bằng 0. Nạp ETH test trước khi deploy.");
  }

  // ── 3. Deploy contract ─────────────────────────────────────
  console.log("\n🚀 Đang deploy DeliveryContract...");

  const DeliveryContract = await hre.ethers.getContractFactory("DeliveryContract");
  const contract = await DeliveryContract.deploy();
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  const deployTx = contract.deploymentTransaction();

  console.log("\n✅ Deploy thành công!");
  console.log("═".repeat(52));
  console.log(`📋 Contract Address : ${contractAddress}`);
  console.log(`🔖 Tx Hash          : ${deployTx?.hash ?? "N/A"}`);
  console.log(`⛽ Gas Used         : ${deployTx?.gasLimit?.toString() ?? "N/A"}`);
  console.log("═".repeat(52));

  // ── 4. Verify contract sau deploy ─────────────────────────
  console.log("\n🔍 Kiểm tra contract sau deploy...");

  const totalOrders       = await contract.totalOrders();
  const platformFeeRate   = await contract.platformFeeRate();
  const confirmTimeout    = await contract.CONFIRMATION_TIMEOUT();
  const disputeTimeout    = await contract.DISPUTE_TIMEOUT();

  console.log(`   totalOrders          : ${totalOrders}`);
  console.log(`   platformFeeRate      : ${platformFeeRate} bp (${Number(platformFeeRate)/100}%)`);
  console.log(`   CONFIRMATION_TIMEOUT : ${Number(confirmTimeout) / 3600}h (${confirmTimeout}s)`);
  console.log(`   DISPUTE_TIMEOUT      : ${Number(disputeTimeout) / 3600}h (${disputeTimeout}s)`);

  // ── 5. Chi phí deploy ──────────────────────────────────────
  const balanceAfter  = await hre.ethers.provider.getBalance(deployer.address);
  const deployCost    = balanceBefore - balanceAfter;
  console.log(`\n💸 Chi phí deploy     : ${hre.ethers.formatEther(deployCost)} ETH`);
  console.log(`💰 Balance còn lại    : ${hre.ethers.formatEther(balanceAfter)} ETH`);

  // ── 6. Lưu thông tin ra file deployed.json ────────────────
  const deployInfo = {
    network,
    chainId: chainId.toString(),
    contractAddress,
    deployer: deployer.address,
    txHash: deployTx?.hash ?? null,
    deployCostETH: hre.ethers.formatEther(deployCost),
    deployedAt: new Date().toISOString(),
    contractParams: {
      platformFeeRate: platformFeeRate.toString(),
      CONFIRMATION_TIMEOUT: confirmTimeout.toString(),
      DISPUTE_TIMEOUT: disputeTimeout.toString(),
    },
  };

  const outPath = path.join(__dirname, "..", "deployed.json");
  fs.writeFileSync(outPath, JSON.stringify(deployInfo, null, 2));
  console.log(`\n📄 Đã lưu thông tin vào deployed.json`);

  // ── 7. Hướng dẫn bước tiếp theo ───────────────────────────
  console.log("\n📌 Bước tiếp theo:");

  if (network === "sepolia") {
    console.log(`   🔎 Xem trên Etherscan:`);
    console.log(`      https://sepolia.etherscan.io/address/${contractAddress}`);
    console.log(`   🔎 Tx deploy:`);
    console.log(`      https://sepolia.etherscan.io/tx/${deployTx?.hash}`);
    console.log(`   📝 Ghi contract address vào bài báo (Section IV-C)`);
  } else if (network === "localNode" || network === "localhost" || network === "hardhat") {
    console.log(`   ✅ Contract đang chạy local — dùng cho test`);
    console.log(`   📋 Copy địa chỉ vào frontend: VITE_CONTRACT_ADDRESS=${contractAddress}`);
  } else {
    console.log(`   📋 Contract Address: ${contractAddress}`);
  }

  console.log("\n   Chạy test: npx hardhat test");
  console.log("   Đo gas  : REPORT_GAS=true npx hardhat test\n");

  return contractAddress;
}

main().catch((error) => {
  console.error("\n❌ Deploy thất bại:", error.message);
  process.exitCode = 1;
});