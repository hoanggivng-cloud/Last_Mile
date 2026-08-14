const hre = require("hardhat");
 
async function main() {
  const N = 100;  // tăng lên 500 nếu muốn
  const Delivery = await hre.ethers.getContractFactory("DeliveryContract");
  const contract = await Delivery.deploy();
  await contract.waitForDeployment();
 
  const [buyer] = await hre.ethers.getSigners();
  const amount = hre.ethers.parseEther("0.01");
 
  const start = Date.now();
  for (let i = 0; i < N; i++) {
    const tx = await contract.createOrder(/* tham số theo hàm của bạn */,
                                          { value: amount });
    await tx.wait();
  }
  const seconds = (Date.now() - start) / 1000;
 
  console.log(`Đã tạo ${N} đơn trong ${seconds.toFixed(2)} giây`);
  console.log(`Throughput: ${(N / seconds).toFixed(2)} đơn/giây`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
