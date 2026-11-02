// Do gas cancelOrder (v1.1) tai 3 trang thai, baseline vs optimized.
// Chay: npx hardhat run scripts/measure-cancel-gas.js --config hardhat.measure.config.js
// Ket qua da luu: results/gas-v1.1/cancelOrder-gas.txt
const { ethers } = require("hardhat");
async function main() {
  const [owner, buyer, seller, shipper, other] = await ethers.getSigners();
  const out = {};
  for (const name of ["DeliveryContract", "DeliveryContractBaseline"]) {
    const c = await (await ethers.getContractFactory(name)).deploy();
    const g = {};
    await c.connect(buyer).createOrder(seller.address, "ipfs://QmMetadata456", { value: ethers.parseEther("1") });
    g.CREATED = (await (await c.connect(buyer).cancelOrder(1n)).wait()).gasUsed;
    await c.connect(buyer).createOrder(seller.address, "ipfs://QmMetadata456", { value: ethers.parseEther("1") });
    await c.connect(seller).assignShipper(2n, shipper.address);
    await ethers.provider.send("evm_increaseTime", [25 * 3600]);
    g.ASSIGNED = (await (await c.connect(other).cancelOrder(2n)).wait()).gasUsed;
    await c.connect(buyer).createOrder(seller.address, "ipfs://QmMetadata456", { value: ethers.parseEther("1") });
    await c.connect(seller).assignShipper(3n, shipper.address);
    await c.connect(shipper).acceptAssignment(3n);
    await ethers.provider.send("evm_increaseTime", [8 * 24 * 3600]);
    g.IN_TRANSIT = (await (await c.connect(other).cancelOrder(3n)).wait()).gasUsed;
    out[name] = g;
  }
  for (const k of ["CREATED", "ASSIGNED", "IN_TRANSIT"]) {
    const b = out.DeliveryContractBaseline[k], o = out.DeliveryContract[k];
    console.log(k.padEnd(11), "baseline", b, "optimized", o, "saved%", (Number(b - o) * 100 / Number(b)).toFixed(2));
  }
}
main();
