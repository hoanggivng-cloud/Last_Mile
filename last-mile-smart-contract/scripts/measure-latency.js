const hre = require("hardhat");

async function main() {
  const CONTRACT_ADDRESS = "0x091B61B191082B9E24E7BBD440AE99E1121FFFA4";

  const [deployer] = await hre.ethers.getSigners();

  console.log("=== Sepolia Latency Measurement ===");
  console.log("Network:", hre.network.name);
  console.log("Tester:", deployer.address);
  console.log("Contract:", CONTRACT_ADDRESS);

  const contract = await hre.ethers.getContractAt(
    "DeliveryContract",
    CONTRACT_ADDRESS
  );

  const N = 5; // Có thể đổi thành 10 nếu ví còn đủ SepoliaETH
  const amount = hre.ethers.parseEther("0.001");

  let totalLatency = 0;

  for (let i = 1; i <= N; i++) {
    console.log(`\nTransaction ${i}/${N}...`);

    const start = Date.now();

   const sellerAddress = "0x000000000000000000000000000000000000dEaD";

    const tx = await contract.createOrder(
    sellerAddress,
    `latency-test-${Date.now()}`,
    {
        value: amount,
    }
    );

    console.log("Tx hash:", tx.hash);

    const receipt = await tx.wait(1);

    const end = Date.now();
    const latency = (end - start) / 1000;

    totalLatency += latency;

    console.log("Block:", receipt.blockNumber);
    console.log("Latency:", latency.toFixed(2), "seconds");
  }

  const avgLatency = totalLatency / N;

  console.log("\n=== Result ===");
  console.log("Number of transactions:", N);
  console.log("Average latency:", avgLatency.toFixed(2), "seconds");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});