const { expect } = require("chai");
const hre = require("hardhat");
const { ethers } = hre;
const expectTx = expect;

// ═══════════════════════════════════════════════════════════════
//  V1 REPRODUCTION SUITE
//
//  Chay tren contracts/legacy/DeliveryContract_v1.sol (ma nguon tag
//  deliveryescrow-final-evaluation-v1, chi doi ten contract). Moi test
//  PASS khi va chi khi loi cua v1 VAN TON TAI - tuc la day la bang chung
//  tai hien loi, khong phai test hanh vi mong muon. Ban va tuong ung duoc
//  kiem tra trong test/DeliveryContract_v11_test.js.
//    #12      pause khoa raiseDispute nhung claimTimeout van chay
//    MIR-019  owner phan xu ngay lap tuc / khi chung cu bi pause chan
//    #11      CREATED / ASSIGNED / IN_TRANSIT khong co loi thoat
//    #13      coc tranh chap lam tron ve 0 voi don nho
// ═══════════════════════════════════════════════════════════════

describe("V1_REPRODUCTION (legacy DeliveryContractV1)", function () {
  let contract;
  let owner, buyer, seller, shipper, other;

  const AMOUNT = ethers.parseEther("1");
  const NET = ethers.parseEther("0.99");
  const PROOF = "ipfs://QmProof123";
  const META = "ipfs://QmMetadata456";
  const HOUR = 3600;
  const Status = { CREATED: 0n, ASSIGNED: 1n, IN_TRANSIT: 2n, DELIVERED: 3n, COMPLETED: 5n, DISPUTED: 6n, CANCELLED: 7n };

  beforeEach(async function () {
    [owner, buyer, seller, shipper, other] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("DeliveryContractV1");
    contract = await factory.deploy();
    await contract.waitForDeployment();
  });

  async function createOrder(value = AMOUNT) {
    await contract.connect(buyer).createOrder(seller.address, META, { value });
    return contract.totalOrders();
  }

  async function getToDelivered() {
    const id = await createOrder();
    await contract.connect(seller).assignShipper(id, shipper.address);
    await contract.connect(shipper).acceptAssignment(id);
    await contract.connect(shipper).markDelivered(id, PROOF);
    return id;
  }

  async function raiseDispute(id, signer = buyer) {
    const bond = await contract.disputeBond(id);
    return contract.connect(signer).raiseDispute(id, "Hang bi hong", { value: bond });
  }

  async function increaseTime(seconds) {
    await ethers.provider.send("evm_increaseTime", [seconds]);
    await ethers.provider.send("evm_mine", []);
  }

  async function contractBalance() {
    return ethers.provider.getBalance(await contract.getAddress());
  }

  it("R01 - #12: khi pause, buyer bi chan raiseDispute; het 48h nguoi ngoai claimTimeout, shipper nhan tien", async function () {
    const id = await getToDelivered();
    await contract.connect(owner).pause();

    const bond = await contract.disputeBond(id);
    await expectTx(
      contract.connect(buyer).raiseDispute(id, "Hang bi hong", { value: bond }),
    ).to.be.revertedWithCustomError(contract, "EnforcedPause");

    await increaseTime(49 * HOUR);
    await contract.connect(other).claimTimeout(id); // van chay khi pause
    expect(await contract.getOrderStatus(id)).to.equal(Status.COMPLETED);
    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(NET);
    expect(await contract.pendingWithdrawals(buyer.address)).to.equal(0n);
  });

  it("R02 - MIR-019: owner phan xu ngay block ke tiep sau raiseDispute, chua ai nop chung cu", async function () {
    const id = await getToDelivered();
    await raiseDispute(id, buyer);

    await contract.connect(owner).resolveDispute(id, false);
    const o = await contract.getOrder(id);
    expect(o.status).to.equal(Status.COMPLETED);
    expect(o.buyerEvidenceHash).to.equal("");
    expect(o.shipperEvidenceHash).to.equal("");
  });

  it("R03 - MIR-019: khi pause, submitEvidence bi chan nhung resolveDispute van chay", async function () {
    const id = await getToDelivered();
    await raiseDispute(id, buyer);
    await contract.connect(owner).pause();

    await expectTx(
      contract.connect(buyer).submitEvidence(id, "ipfs://buyer-evidence"),
    ).to.be.revertedWithCustomError(contract, "EnforcedPause");
    await contract.connect(owner).resolveDispute(id, false);
    expect(await contract.getOrderStatus(id)).to.equal(Status.COMPLETED);
  });

  it("R04 - #11: v1 khong co ham cancelOrder trong ABI", async function () {
    expect(contract.interface.getFunction("cancelOrder")).to.equal(null);
  });

  it("R05 - #11: don CREATED / ASSIGNED / IN_TRANSIT van ket sau 1 nam, moi loi thoat deu revert", async function () {
    const created = await createOrder();
    const assigned = await createOrder();
    await contract.connect(seller).assignShipper(assigned, shipper.address);
    const transit = await createOrder();
    await contract.connect(seller).assignShipper(transit, shipper.address);
    await contract.connect(shipper).acceptAssignment(transit);

    await increaseTime(365 * 24 * HOUR);

    for (const [id, status] of [
      [created, Status.CREATED],
      [assigned, Status.ASSIGNED],
      [transit, Status.IN_TRANSIT],
    ]) {
      const bond = await contract.disputeBond(id);
      await expectTx(contract.connect(other).claimTimeout(id)).to.be.revertedWith("Order: sai trang thai");
      await expectTx(contract.connect(other).claimDisputeTimeout(id)).to.be.revertedWith("Order: sai trang thai");
      await expectTx(
        contract.connect(buyer).raiseDispute(id, "khong giao", { value: bond }),
      ).to.be.revertedWith("Order: sai trang thai");
      await expectTx(contract.connect(owner).resolveDispute(id, true)).to.be.revertedWith("Order: sai trang thai");
      expect(await contract.getOrderStatus(id)).to.equal(status);
    }

    // Toan bo amount cua 3 don van khoa trong contract, buyer khong co khoan nao de rut.
    expect(await contract.pendingWithdrawals(buyer.address)).to.equal(0n);
    const fees = await contract.pendingWithdrawals(owner.address);
    expect(await contractBalance()).to.equal(NET * 3n + fees);
  });

  it("R06 - #13: don 9 wei co coc tranh chap = 0, mo tranh chap mien phi", async function () {
    const id = await createOrder(9n);
    const o = await contract.getOrder(id);
    expect(o.platformFee).to.equal(0n);
    expect(await contract.disputeBond(id)).to.equal(0n);

    await contract.connect(seller).assignShipper(id, shipper.address);
    await contract.connect(shipper).acceptAssignment(id);
    await contract.connect(shipper).markDelivered(id, PROOF);
    await contract.connect(buyer).raiseDispute(id, "spam", { value: 0n });
    expect(await contract.getOrderStatus(id)).to.equal(Status.DISPUTED);
  });
});
