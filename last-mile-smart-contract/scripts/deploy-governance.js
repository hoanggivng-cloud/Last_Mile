// ═══════════════════════════════════════════════════════════════
//  Trien khai lop quan tri phi tap trung cho DeliveryContract
// ═══════════════════════════════════════════════════════════════
//  Van de can giai quyet: owner() cua DeliveryContract hien la MOT dia chi
//  EOA duy nhat, vua co the setPlatformFeeRate() vua co the resolveDispute()
//  -> xung dot loi ich (nguoi dat luat va nguoi phan xu la cung mot nguoi).
//
//  Giai phap: dung OpenZeppelin `TimelockController` lam owner() cua
//  DeliveryContract thay vi mot EOA. Moi thay doi phi hay moi quyet dinh
//  tranh chap se phai:
//    1. Duoc mot trong cac PROPOSERS de xuat (schedule)
//    2. Cho du `minDelay` (vi du 24-48h) de cong dong/kiem toan vien kip
//       phat hien hanh dong bat thuong va phan ung (rut von, canh bao)
//    3. Duoc mot trong cac EXECUTORS thuc thi sau khi het delay
//
//  Trong thuc te PROPOSERS/EXECUTORS nen la cac chu ky cua mot Gnosis Safe
//  (multisig) chu khong phai EOA don le, de tranh diem that bai duy nhat o
//  buoc de xuat/thuc thi. Timelock KHONG thay the multisig - hai co che bo
//  sung cho nhau (multisig chong single-key compromise, timelock cho thoi
//  gian phan ung truoc khi hanh dong co hieu luc).
//
//  Chay: npx hardhat run scripts/deploy-governance.js --network <network>
//  Bien moi truong:
//    DELIVERY_CONTRACT_ADDRESS   dia chi DeliveryContract da trien khai
//    GOVERNANCE_MIN_DELAY_SECONDS  do tre toi thieu (mac dinh 172800 = 48h)
//    GOVERNANCE_PROPOSERS        danh sach dia chi, phan cach boi dau phay
//    GOVERNANCE_EXECUTORS        danh sach dia chi; de trong = ai cung thuc
//                                 thi duoc sau khi het delay (khuyen nghi)
// ═══════════════════════════════════════════════════════════════

const hre = require("hardhat");

function parseAddressList(raw) {
  if (!raw) return [];
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

async function main() {
  const { ethers } = hre;
  const [deployer] = await ethers.getSigners();

  const deliveryAddress = process.env.DELIVERY_CONTRACT_ADDRESS;
  if (!deliveryAddress || !ethers.isAddress(deliveryAddress)) {
    throw new Error(
      "Set DELIVERY_CONTRACT_ADDRESS toi dia chi DeliveryContract da trien khai truoc khi chay script nay.",
    );
  }

  const minDelay = BigInt(process.env.GOVERNANCE_MIN_DELAY_SECONDS || 172800); // 48h
  const proposers = parseAddressList(process.env.GOVERNANCE_PROPOSERS);
  const executors = parseAddressList(process.env.GOVERNANCE_EXECUTORS); // rong = mo cho tat ca

  if (proposers.length === 0) {
    throw new Error(
      "Set GOVERNANCE_PROPOSERS (danh sach dia chi cach nhau boi dau phay) - " +
        "day nen la cac chu ky cua mot Gnosis Safe, khong phai mot EOA don le.",
    );
  }

  console.log("=== Trien khai TimelockController ===");
  console.log("Network:", hre.network.name);
  console.log("Deployer:", deployer.address);
  console.log("DeliveryContract:", deliveryAddress);
  console.log("Min delay (giay):", minDelay.toString());
  console.log("Proposers:", proposers);
  console.log("Executors:", executors.length ? executors : ["(mo cho moi dia chi)"]);

  const TimelockController = await ethers.getContractFactory("TimelockController");
  // admin = address(0): khong giu lai quyen admin rieng cho deployer sau khi trien khai,
  // tranh mot backdoor ngoai co che proposers/executors.
  const timelock = await TimelockController.deploy(
    minDelay,
    proposers,
    executors.length ? executors : [ethers.ZeroAddress],
    ethers.ZeroAddress,
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();
  console.log("TimelockController deployed:", timelockAddress);

  const delivery = await ethers.getContractAt("DeliveryContract", deliveryAddress);
  const currentOwner = await delivery.owner();
  if (currentOwner.toLowerCase() !== deployer.address.toLowerCase()) {
    throw new Error(
      `Nguoi ky hien tai (${deployer.address}) khong phai owner() hien tai cua DeliveryContract (${currentOwner}). ` +
        "Chi owner moi transferOwnership() duoc.",
    );
  }

  console.log("Chuyen owner() cua DeliveryContract sang TimelockController...");
  const tx = await delivery.transferOwnership(timelockAddress);
  await tx.wait();
  console.log("Hoan tat. owner() moi:", await delivery.owner());

  console.log("\n=== Tu day ve sau ===");
  console.log(
    "setPlatformFeeRate / resolveDispute / pause / unpause chi thuc thi duoc qua " +
      "timelock.schedule(...) roi timelock.execute(...) sau khi cho du minDelay.",
  );
  console.log(
    "Vi du encode mot lenh setPlatformFeeRate(200) de schedule qua Gnosis Safe UI hoac ethers:",
  );
  console.log(
    "  delivery.interface.encodeFunctionData('setPlatformFeeRate', [200])",
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { main };
