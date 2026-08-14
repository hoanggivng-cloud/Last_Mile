const { expect } = require("chai");
const hre = require("hardhat");
const { ethers } = hre;
const expectTx = expect;

describe("DeliveryContract", function () {
  let contract;
  let owner;
  let buyer;
  let seller;
  let shipper;
  let other;

  const AMOUNT = ethers.parseEther("1");
  const PROOF = "ipfs://QmProof123";
  const META = "ipfs://QmMetadata456";
  const Status = {
    CREATED: 0n,
    ASSIGNED: 1n,
    IN_TRANSIT: 2n,
    DELIVERED: 3n,
    CONFIRMED: 4n,
    COMPLETED: 5n,
    DISPUTED: 6n,
    CANCELLED: 7n,
  };

  beforeEach(async function () {
    [owner, buyer, seller, shipper, other] = await ethers.getSigners();

    const factory = await ethers.getContractFactory("DeliveryContract");
    contract = await factory.deploy();
    await contract.waitForDeployment();
  });

  async function createOrder(value = AMOUNT) {
    await contract.connect(buyer).createOrder(seller.address, META, { value });
    return 1n;
  }

  async function getToDelivered() {
    const id = await createOrder();

    await contract.connect(seller).assignShipper(id, shipper.address);
    await contract.connect(shipper).acceptAssignment(id);
    await contract.connect(shipper).markDelivered(id, PROOF);

    return id;
  }

  async function increaseTime(seconds) {
    await ethers.provider.send("evm_increaseTime", [seconds]);
    await ethers.provider.send("evm_mine", []);
  }

  it("TC01 - deploy thanh cong, contract co dia chi hop le", async function () {
    expect(await contract.getAddress()).to.match(/^0x[0-9a-fA-F]{40}$/);
  });

  it("TC02 - tao don thanh cong, ETH bi khoa va orderId = 1", async function () {
    await createOrder();
    const order = await contract.getOrder(1n);

    expect(order.buyer.toLowerCase()).to.equal(buyer.address.toLowerCase());
    expect(order.seller.toLowerCase()).to.equal(seller.address.toLowerCase());
    expect(order.status).to.equal(Status.CREATED);
    expect(order.metadataURI).to.equal(META);
    expect(order.amount).to.equal(ethers.parseEther("0.99"));
    expect(await contract.totalOrders()).to.equal(1n);
  });

  it("TC03 - revert neu value = 0", async function () {
    await expectTx(
      contract.connect(buyer).createOrder(seller.address, META, { value: 0n }),
    ).to.be.revertedWith("createOrder: phai gui ETH");
  });

  it("TC04 - revert neu buyer trung voi seller", async function () {
    await expectTx(
      contract.connect(buyer).createOrder(buyer.address, META, { value: AMOUNT }),
    ).to.be.revertedWith("createOrder: buyer != seller");
  });

  it("TC05 - assignShipper thanh cong, trang thai = ASSIGNED", async function () {
    const id = await createOrder();
    await contract.connect(seller).assignShipper(id, shipper.address);

    const order = await contract.getOrder(id);
    expect(order.status).to.equal(Status.ASSIGNED);
    expect(order.shipper.toLowerCase()).to.equal(shipper.address.toLowerCase());
  });

  it("TC06 - revert neu nguoi goi assignShipper khong phai seller", async function () {
    const id = await createOrder();

    await expectTx(
      contract.connect(other).assignShipper(id, shipper.address),
    ).to.be.revertedWith("Order: chi seller");
  });

  it("TC07 - happy path CREATED -> COMPLETED", async function () {
    const id = await createOrder();
    expect((await contract.getOrder(id)).status).to.equal(Status.CREATED);

    await contract.connect(seller).assignShipper(id, shipper.address);
    expect((await contract.getOrder(id)).status).to.equal(Status.ASSIGNED);

    await contract.connect(shipper).acceptAssignment(id);
    expect((await contract.getOrder(id)).status).to.equal(Status.IN_TRANSIT);

    await contract.connect(shipper).markDelivered(id, PROOF);
    expect((await contract.getOrder(id)).status).to.equal(Status.DELIVERED);

    await contract.connect(buyer).confirmDelivery(id);
    expect((await contract.getOrder(id)).status).to.equal(Status.COMPLETED);
  });

  it("TC08 - shipper rut tien thanh cong sau khi COMPLETED", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).confirmDelivery(id);

    const before = await ethers.provider.getBalance(shipper.address);
    const tx = await contract.connect(shipper).withdraw();
    const receipt = await tx.wait();
    const gasPaid = receipt.gasUsed * receipt.gasPrice;
    const after = await ethers.provider.getBalance(shipper.address);

    expect(after + gasPaid).to.equal(before + ethers.parseEther("0.99"));
  });

  it("TC09 - revert neu shipper nop proofHash rong", async function () {
    const id = await createOrder();
    await contract.connect(seller).assignShipper(id, shipper.address);
    await contract.connect(shipper).acceptAssignment(id);

    await expectTx(
      contract.connect(shipper).markDelivered(id, ""),
    ).to.be.revertedWith("markDelivered: proofHash trong");
  });

  it("TC10 - claimTimeout sau 49h, trang thai = COMPLETED", async function () {
    const id = await getToDelivered();
    await increaseTime(49 * 3600);
    await contract.connect(other).claimTimeout(id);

    expect((await contract.getOrder(id)).status).to.equal(Status.COMPLETED);
  });

  it("TC11 - revert claimTimeout truoc khi het 48h", async function () {
    const id = await getToDelivered();
    await increaseTime(10 * 3600);

    await expectTx(contract.connect(other).claimTimeout(id)).to.be.revertedWith(
      "claimTimeout: chua het 48h",
    );
  });

  it("TC12 - canClaimTimeout chuyen false -> true sau 48h", async function () {
    const id = await getToDelivered();

    expect(await contract.canClaimTimeout(id)).to.equal(false);
    await increaseTime(49 * 3600);
    expect(await contract.canClaimTimeout(id)).to.equal(true);
  });

  it("TC13 - raiseDispute thanh cong, trang thai = DISPUTED", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).raiseDispute(id, "Hang bi vo");

    const order = await contract.getOrder(id);
    expect(order.status).to.equal(Status.DISPUTED);
    expect(order.disputeReason).to.equal("Hang bi vo");
  });

  it("TC14 - buyer va shipper nop bang chung rieng biet", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).raiseDispute(id, "Package damaged");
    await contract.connect(buyer).submitEvidence(id, "ipfs://buyer-evidence");
    await contract.connect(shipper).submitEvidence(id, "ipfs://shipper-evidence");

    const order = await contract.getOrder(id);
    expect(order.buyerEvidenceHash).to.equal("ipfs://buyer-evidence");
    expect(order.shipperEvidenceHash).to.equal("ipfs://shipper-evidence");
  });

  it("TC15 - admin resolveDispute favorBuyer=true -> CANCELLED", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).raiseDispute(id, "Hang bi hong");
    await contract.connect(owner).resolveDispute(id, true);

    expect((await contract.getOrder(id)).status).to.equal(Status.CANCELLED);

    const before = await ethers.provider.getBalance(buyer.address);
    const tx = await contract.connect(buyer).withdraw();
    const receipt = await tx.wait();
    const gasPaid = receipt.gasUsed * receipt.gasPrice;
    const after = await ethers.provider.getBalance(buyer.address);

    expect(after + gasPaid).to.equal(before + ethers.parseEther("0.99"));
  });

  it("TC16 - claimDisputeTimeout sau 73h -> CANCELLED", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).raiseDispute(id, "Giao sai hang");
    await increaseTime(73 * 3600);
    await contract.connect(other).claimDisputeTimeout(id);

    expect((await contract.getOrder(id)).status).to.equal(Status.CANCELLED);
  });

  it("TC17 - revert neu gui ETH truc tiep vao contract", async function () {
    await expectTx(
      other.sendTransaction({
        to: await contract.getAddress(),
        value: ethers.parseEther("0.1"),
      }),
    ).to.be.revertedWith("Dung createOrder de gui ETH");
  });

  it("TC18 - non-owner khong the goi resolveDispute", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).raiseDispute(id, "test");

    await expectTx(
      contract.connect(other).resolveDispute(id, true),
    ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
  });
});
