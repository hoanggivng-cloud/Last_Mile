const hre = require("hardhat");

async function main() {
  const [sender] = await hre.ethers.getSigners();
  const provider = hre.ethers.provider;

  console.log("Network:", hre.network.name);
  console.log("Sender :", sender.address);

  const before = await provider.getBalance(sender.address);
  console.log("Balance before:", hre.ethers.formatEther(before), "ETH");

  const tx = await sender.sendTransaction({
    to: sender.address,
    value: 1n,
  });

  console.log("Tx hash:", tx.hash);
  const receipt = await tx.wait();

  const after = await provider.getBalance(sender.address);
  console.log("Gas used:", receipt?.gasUsed?.toString() ?? "N/A");
  console.log("Balance after:", hre.ethers.formatEther(after), "ETH");
  console.log("Transaction sent successfully");
}

main().catch((error) => {
  console.error("send-op-tx failed:", error);
  process.exitCode = 1;
});
