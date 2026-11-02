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
    SPLIT: 8n,
  };

  beforeEach(async function () {
    [owner, buyer, seller, shipper, other] = await ethers.getSigners();

    const factory = await ethers.getContractFactory("DeliveryContract");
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

  // raiseDispute gio la payable va yeu cau coc dung bang disputeBond(id).
  // Helper nay tu dong doc bond va gui kem, giu cac test case cu gon gang.
  async function raiseDispute(id, signer, reason = "Hang bi hong") {
    const bond = await contract.disputeBond(id);
    return contract.connect(signer).raiseDispute(id, reason, { value: bond });
  }

  async function getToDisputed(reason = "Hang bi hong", signer = buyer) {
    const id = await getToDelivered();
    await raiseDispute(id, signer, reason);
    return id;
  }

  async function setNextTimestamp(timestamp) {
    await ethers.provider.send("evm_setNextBlockTimestamp", [
      Number(timestamp),
    ]);
  }

  async function increaseTime(seconds) {
    await ethers.provider.send("evm_increaseTime", [seconds]);
    await ethers.provider.send("evm_mine", []);
  }

  // v1.1: resolveDispute chi goi duoc sau EVIDENCE_WINDOW (24h) tinh tu luc mo tranh chap.
  async function passEvidenceWindow() {
    await increaseTime(24 * 3600);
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

  it("TC03 - revert neu value = 0 hoac duoi MIN_ORDER_AMOUNT", async function () {
    const min = await contract.MIN_ORDER_AMOUNT();
    for (const value of [0n, min - 1n]) {
      await expectTx(
        contract.connect(buyer).createOrder(seller.address, META, { value }),
      ).to.be.revertedWith("createOrder: duoi muc toi thieu");
    }
    await contract.connect(buyer).createOrder(seller.address, META, { value: min });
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

  it("TC13 - raiseDispute thanh cong voi coc dung, trang thai = DISPUTED", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);
    expect(bond).to.equal(ethers.parseEther("0.099")); // 10% cua 0.99

    await raiseDispute(id, buyer, "Hang bi vo");

    const order = await contract.getOrder(id);
    expect(order.status).to.equal(Status.DISPUTED);
    expect(order.disputeReason).to.equal("Hang bi vo");
    expect(order.disputeInitiator.toLowerCase()).to.equal(buyer.address.toLowerCase());
    expect(order.disputeBond).to.equal(bond);
  });

  it("TC13b - shipper cung co the mo tranh chap (khong con doc quyen buyer)", async function () {
    const id = await getToDelivered();
    await raiseDispute(id, shipper, "Buyer bao sai su that");

    const order = await contract.getOrder(id);
    expect(order.status).to.equal(Status.DISPUTED);
    expect(order.disputeInitiator.toLowerCase()).to.equal(shipper.address.toLowerCase());
  });

  it("TC13c - revert neu nguoi ngoai cuoc mo tranh chap hoac gui sai muc coc", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);

    await expectTx(
      contract.connect(other).raiseDispute(id, "khong lien quan", { value: bond }),
    ).to.be.revertedWith("raiseDispute: chi buyer/shipper");

    await expectTx(
      contract.connect(buyer).raiseDispute(id, "coc sai", { value: bond - 1n }),
    ).to.be.revertedWith("raiseDispute: sai muc coc");

    await expectTx(
      contract.connect(buyer).raiseDispute(id, "khong gui coc", { value: 0n }),
    ).to.be.revertedWith("raiseDispute: sai muc coc");
  });

  it("TC14 - buyer va shipper nop bang chung rieng biet", async function () {
    const id = await getToDelivered();
    await raiseDispute(id, buyer, "Package damaged");
    await contract.connect(buyer).submitEvidence(id, "ipfs://buyer-evidence");
    await contract.connect(shipper).submitEvidence(id, "ipfs://shipper-evidence");

    const order = await contract.getOrder(id);
    expect(order.buyerEvidenceHash).to.equal("ipfs://buyer-evidence");
    expect(order.shipperEvidenceHash).to.equal("ipfs://shipper-evidence");
  });

  it("TC15 - resolveDispute favorBuyer=true: buyer thang, duoc hoan tien + hoan coc", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);
    await raiseDispute(id, buyer, "Hang bi hong");
    await passEvidenceWindow();
    await contract.connect(owner).resolveDispute(id, true);

    expect((await contract.getOrder(id)).status).to.equal(Status.CANCELLED);
    // buyer la nguoi mo tranh chap va thang -> nhan lai amount + bond
    expect(await contract.pendingWithdrawals(buyer.address)).to.equal(
      ethers.parseEther("0.99") + bond,
    );
    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(0n);
  });

  it("TC15b - buyer mo tranh chap nhung THUA -> mat coc vao tay shipper", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);
    await raiseDispute(id, buyer, "Khieu nai vo can cu");
    await passEvidenceWindow();
    await contract.connect(owner).resolveDispute(id, false); // favor shipper

    expect((await contract.getOrder(id)).status).to.equal(Status.COMPLETED);
    // shipper thang: nhan amount + coc bi tich thu cua buyer
    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(
      ethers.parseEther("0.99") + bond,
    );
    expect(await contract.pendingWithdrawals(buyer.address)).to.equal(0n);
  });

  it("TC15c - shipper mo tranh chap va THANG -> duoc hoan coc cung amount", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);
    await raiseDispute(id, shipper, "Buyer tu choi xac nhan sai su that");
    await passEvidenceWindow();
    await contract.connect(owner).resolveDispute(id, false); // favor shipper = initiator thang

    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(
      ethers.parseEther("0.99") + bond,
    );
  });

  it("TC15d - shipper mo tranh chap nhung THUA -> mat coc vao tay buyer", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);
    await raiseDispute(id, shipper, "Tranh chap khong co can cu");
    await passEvidenceWindow();
    await contract.connect(owner).resolveDispute(id, true); // favor buyer

    expect(await contract.pendingWithdrawals(buyer.address)).to.equal(
      ethers.parseEther("0.99") + bond,
    );
  });

  it("TC16 - claimDisputeTimeout sau 73h -> SPLIT, chia doi amount, hoan coc cho nguoi mo", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);
    await raiseDispute(id, buyer, "Giao sai hang");
    await increaseTime(73 * 3600);
    await contract.connect(other).claimDisputeTimeout(id);

    expect((await contract.getOrder(id)).status).to.equal(Status.SPLIT);
    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(
      ethers.parseEther("0.495"),
    );
    // buyer nhan phan con lai (co the hon 1 wei do lam tron) CONG voi coc duoc hoan (khong ai co loi)
    expect(await contract.pendingWithdrawals(buyer.address)).to.equal(
      ethers.parseEther("0.495") + bond,
    );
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
    await raiseDispute(id, buyer, "test");

    await expectTx(
      contract.connect(other).resolveDispute(id, true),
    ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
  });

  it("TC19 - getOrderStatus tra ve dung trang thai", async function () {
    const id = await createOrder();

    expect(await contract.getOrderStatus(id)).to.equal(Status.CREATED);
    await contract.connect(seller).assignShipper(id, shipper.address);
    expect(await contract.getOrderStatus(id)).to.equal(Status.ASSIGNED);
  });

  it("TC20 - canClaimDisputeTimeout false tai deadline va true sau deadline", async function () {
    const id = await getToDisputed();
    const order = await contract.getOrder(id);

    expect(await contract.canClaimDisputeTimeout(id)).to.equal(false);

    await setNextTimestamp(order.disputeDeadline);
    await ethers.provider.send("evm_mine", []);
    expect(await contract.canClaimDisputeTimeout(id)).to.equal(false);

    await setNextTimestamp(order.disputeDeadline + 1n);
    await ethers.provider.send("evm_mine", []);
    expect(await contract.canClaimDisputeTimeout(id)).to.equal(true);
  });

  it("TC21 - phi 0% khong tru tien don hang", async function () {
    await contract.connect(owner).setPlatformFeeRate(0);
    const id = await createOrder();
    const order = await contract.getOrder(id);

    expect(await contract.platformFeeRate()).to.equal(0n);
    expect(order.platformFee).to.equal(0n);
    expect(order.amount).to.equal(AMOUNT);
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(0n);
  });

  it("TC22 - phi toi da = MAX_PLATFORM_FEE, vuot muc va non-owner bi tu choi", async function () {
    const maxFee = await contract.MAX_PLATFORM_FEE();
    expect(maxFee).to.equal(500n);

    await contract.connect(owner).setPlatformFeeRate(maxFee);
    const id = await createOrder();
    const order = await contract.getOrder(id);

    expect(await contract.platformFeeRate()).to.equal(500n);
    expect(order.platformFee).to.equal(ethers.parseEther("0.05"));
    expect(order.amount).to.equal(ethers.parseEther("0.95"));
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(
      ethers.parseEther("0.05"),
    );

    await expectTx(
      contract.connect(owner).setPlatformFeeRate(maxFee + 1n),
    ).to.be.revertedWith("setPlatformFeeRate: vuot MAX_PLATFORM_FEE");
    await expectTx(
      contract.connect(other).setPlatformFeeRate(100),
    ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
  });

  it("TC22b - phi duoc CHOT tai createOrder, khong doi khi platformFeeRate thay doi sau do", async function () {
    await contract.connect(owner).setPlatformFeeRate(100); // 1%
    const id = await createOrder(); // chot 1%

    await contract.connect(owner).setPlatformFeeRate(500); // doi thanh 5%

    const order = await contract.getOrder(id);
    expect(order.platformFee).to.equal(ethers.parseEther("0.01")); // van la 1% cu, khong bi anh huong
    expect(order.amount).to.equal(ethers.parseEther("0.99"));
  });

  it("TC23 - confirmDelivery thanh cong dung tai moc 48h", async function () {
    const id = await getToDelivered();
    const order = await contract.getOrder(id);

    await setNextTimestamp(order.confirmationDeadline);
    await contract.connect(buyer).confirmDelivery(id);

    expect(await contract.getOrderStatus(id)).to.equal(Status.COMPLETED);
    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(
      ethers.parseEther("0.99"),
    );
  });

  it("TC24 - claimTimeout bi tu choi tai 48h va thanh cong sau 1 giay", async function () {
    const id = await getToDelivered();
    const order = await contract.getOrder(id);

    await setNextTimestamp(order.confirmationDeadline);
    await expectTx(contract.connect(other).claimTimeout(id)).to.be.revertedWith(
      "claimTimeout: chua het 48h",
    );

    await setNextTimestamp(order.confirmationDeadline + 1n);
    await contract.connect(other).claimTimeout(id);
    expect(await contract.getOrderStatus(id)).to.equal(Status.COMPLETED);
  });

  it("TC25 - dispute duoc phep tai 48h va bi tu choi sau 48h", async function () {
    const firstId = await getToDelivered();
    const firstOrder = await contract.getOrder(firstId);

    await setNextTimestamp(firstOrder.confirmationDeadline);
    await raiseDispute(firstId, buyer, "Dung tai deadline");
    expect(await contract.getOrderStatus(firstId)).to.equal(Status.DISPUTED);

    const secondId = await getToDelivered();
    const secondOrder = await contract.getOrder(secondId);
    await setNextTimestamp(secondOrder.confirmationDeadline + 1n);

    await expectTx(raiseDispute(secondId, buyer, "Qua deadline")).to.be.revertedWith(
      "raiseDispute: het han 48h",
    );
  });

  it("TC26 - dispute timeout bi tu choi tai 72h va thanh cong sau 1 giay", async function () {
    const id = await getToDisputed();
    const order = await contract.getOrder(id);

    await setNextTimestamp(order.disputeDeadline);
    await expectTx(
      contract.connect(other).claimDisputeTimeout(id),
    ).to.be.revertedWith("claimDisputeTimeout: chua het 72h");

    await setNextTimestamp(order.disputeDeadline + 1n);
    await contract.connect(other).claimDisputeTimeout(id);
    expect(await contract.getOrderStatus(id)).to.equal(Status.SPLIT);
  });

  it("TC27 - rut tien hai lan bi tu choi va khong tra lap", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).confirmDelivery(id);

    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(
      ethers.parseEther("0.99"),
    );
    await contract.connect(shipper).withdraw();
    expect(await contract.pendingWithdrawals(shipper.address)).to.equal(0n);

    await expectTx(contract.connect(shipper).withdraw()).to.be.revertedWith(
      "withdraw: khong co tien",
    );
  });

  it("TC28 - resolveDispute hai lan bi tu choi va khong cong tien lap", async function () {
    const id = await getToDisputed();
    await passEvidenceWindow();
    await contract.connect(owner).resolveDispute(id, false);

    expect(await contract.getOrderStatus(id)).to.equal(Status.COMPLETED);
    // amount da giai ngan; bond cua nguoi mo tranh chap da duoc xu ly o TC15*
    expect(await contract.pendingWithdrawals(shipper.address)).to.be.greaterThanOrEqual(
      ethers.parseEther("0.99"),
    );

    await expectTx(
      contract.connect(owner).resolveDispute(id, false),
    ).to.be.revertedWith("Order: sai trang thai");
  });

  it("TC29 - khong the chuyen tiep tu trang thai COMPLETED", async function () {
    const id = await getToDelivered();
    await contract.connect(buyer).confirmDelivery(id);
    const bond = await contract.disputeBond(id);

    const invalidTransitions = [
      () => contract.connect(seller).assignShipper(id, shipper.address),
      () => contract.connect(shipper).acceptAssignment(id),
      () => contract.connect(shipper).markDelivered(id, PROOF),
      () => contract.connect(buyer).confirmDelivery(id),
      () => contract.connect(buyer).raiseDispute(id, "Khong hop le", { value: bond }),
      () => contract.connect(other).claimTimeout(id),
      () => contract.connect(owner).resolveDispute(id, true),
      () => contract.connect(other).claimDisputeTimeout(id),
    ];

    for (const transition of invalidTransitions) {
      await expectTx(transition()).to.be.revertedWith("Order: sai trang thai");
    }
    expect(await contract.getOrderStatus(id)).to.equal(Status.COMPLETED);
  });

  it("TC29b - khong the chuyen tiep tu trang thai SPLIT (terminal)", async function () {
    const id = await getToDisputed();
    await increaseTime(73 * 3600);
    await contract.connect(other).claimDisputeTimeout(id);

    await expectTx(
      contract.connect(owner).resolveDispute(id, true),
    ).to.be.revertedWith("Order: sai trang thai");
    await expectTx(
      contract.connect(other).claimDisputeTimeout(id),
    ).to.be.revertedWith("Order: sai trang thai");
  });

  it("TC30 - evidence sai trang thai, trai phep va rong bi tu choi", async function () {
    const id = await getToDelivered();

    await expectTx(
      contract.connect(buyer).submitEvidence(id, "ipfs://too-early"),
    ).to.be.revertedWith("Order: sai trang thai");

    await raiseDispute(id, buyer, "Can kiem tra");
    await expectTx(
      contract.connect(other).submitEvidence(id, "ipfs://unauthorized"),
    ).to.be.revertedWith("submitEvidence: chi buyer/shipper");
    await expectTx(
      contract.connect(buyer).submitEvidence(id, ""),
    ).to.be.revertedWith("submitEvidence: hash trong");
  });

  it("TC31 - delivery timeout khong the chay sau khi da dispute", async function () {
    const id = await getToDisputed();

    await expectTx(contract.connect(other).claimTimeout(id)).to.be.revertedWith(
      "Order: sai trang thai",
    );
    await expectTx(
      contract.connect(other).claimDisputeTimeout(id),
    ).to.be.revertedWith("claimDisputeTimeout: chua het 72h");
  });

  it("TC32 - tat ca ham co orderExists tu choi orderId khong ton tai", async function () {
    const missingId = 999n;
    const calls = [
      () => contract.connect(seller).assignShipper(missingId, shipper.address),
      () => contract.connect(shipper).acceptAssignment(missingId),
      () => contract.connect(shipper).markDelivered(missingId, PROOF),
      () => contract.connect(buyer).confirmDelivery(missingId),
      () => contract.connect(other).claimTimeout(missingId),
      () => contract.connect(buyer).raiseDispute(missingId, "Khong ton tai", { value: 0n }),
      () => contract.connect(buyer).submitEvidence(missingId, "ipfs://missing"),
      () => contract.connect(owner).resolveDispute(missingId, true),
      () => contract.connect(other).claimDisputeTimeout(missingId),
      () => contract.getOrder(missingId),
      () => contract.getOrderStatus(missingId),
      () => contract.canClaimTimeout(missingId),
      () => contract.canClaimDisputeTimeout(missingId),
      () => contract.disputeBond(missingId),
    ];

    for (const call of calls) {
      await expectTx(call()).to.be.revertedWith("Order: khong ton tai");
    }
  });

  it("TC33 - dia chi shipper khong hop le va assign lap bi tu choi", async function () {
    const id = await createOrder();

    await expectTx(
      contract.connect(seller).assignShipper(id, ethers.ZeroAddress),
    ).to.be.revertedWith("assignShipper: khong hop le");
    await expectTx(
      contract.connect(seller).assignShipper(id, buyer.address),
    ).to.be.revertedWith("assignShipper: shipper != buyer");

    await contract.connect(seller).assignShipper(id, shipper.address);
    await expectTx(
      contract.connect(seller).assignShipper(id, shipper.address),
    ).to.be.revertedWith("Order: sai trang thai");
  });

  it("TC34 - sai buyer va shipper bi tu choi tren tung buoc", async function () {
    const id = await createOrder();
    await contract.connect(seller).assignShipper(id, shipper.address);

    await expectTx(
      contract.connect(other).acceptAssignment(id),
    ).to.be.revertedWith("Order: chi shipper");
    await contract.connect(shipper).acceptAssignment(id);

    await expectTx(
      contract.connect(other).markDelivered(id, PROOF),
    ).to.be.revertedWith("Order: chi shipper");
    await contract.connect(shipper).markDelivered(id, PROOF);

    await expectTx(
      contract.connect(other).confirmDelivery(id),
    ).to.be.revertedWith("Order: chi buyer");
    await expectTx(
      contract.connect(other).raiseDispute(id, "Khong co quyen", { value: 0n }),
    ).to.be.revertedWith("raiseDispute: chi buyer/shipper");
  });

  it("TC33b - revert neu sellerAddr la zero address", async function () {
    await expectTx(
      contract.connect(buyer).createOrder(ethers.ZeroAddress, META, { value: AMOUNT }),
    ).to.be.revertedWith("createOrder: seller khong hop le");
  });

  it("TC38b - khi pause: shipper VAN acceptAssignment va markDelivered duoc (cancelOrder timeout van chay)", async function () {
    const id = await createOrder();
    await contract.connect(seller).assignShipper(id, shipper.address);
    await contract.connect(owner).pause();

    await contract.connect(shipper).acceptAssignment(id);
    expect(await contract.getOrderStatus(id)).to.equal(Status.IN_TRANSIT);

    await contract.connect(shipper).markDelivered(id, PROOF);
    expect(await contract.getOrderStatus(id)).to.equal(Status.DELIVERED);
  });

  it("TC23b - confirmDelivery revert neu goi sau khi het han 48h", async function () {
    const id = await getToDelivered();
    const order = await contract.getOrder(id);

    await setNextTimestamp(order.confirmationDeadline + 1n);
    await expectTx(
      contract.connect(buyer).confirmDelivery(id),
    ).to.be.revertedWith("confirmDelivery: het han 48h");
  });

  it("TC35 - dispute co ly do rong bi tu choi", async function () {
    const id = await getToDelivered();
    const bond = await contract.disputeBond(id);

    await expectTx(
      contract.connect(buyer).raiseDispute(id, "", { value: bond }),
    ).to.be.revertedWith("raiseDispute: ly do trong");
  });

  describe("Pausable - co che thoat hiem", function () {
    it("TC36 - onlyOwner moi duoc pause/unpause", async function () {
      await expectTx(contract.connect(other).pause()).to.be.revertedWithCustomError(
        contract,
        "OwnableUnauthorizedAccount",
      );
      await contract.connect(owner).pause();
      expect(await contract.paused()).to.equal(true);

      await expectTx(contract.connect(other).unpause()).to.be.revertedWithCustomError(
        contract,
        "OwnableUnauthorizedAccount",
      );
      await contract.connect(owner).unpause();
      expect(await contract.paused()).to.equal(false);
    });

    it("TC37 - khi pause: chi chan tiep nhan don moi (createOrder, assignShipper); raiseDispute/submitEvidence van mo", async function () {
      const id = await getToDelivered();
      await contract.connect(owner).pause();

      await expectTx(
        contract.connect(buyer).createOrder(seller.address, META, { value: AMOUNT }),
      ).to.be.revertedWithCustomError(contract, "EnforcedPause");

      const freshId = await (async () => {
        await contract.connect(owner).unpause();
        const newId = await createOrder();
        await contract.connect(owner).pause();
        return newId;
      })();

      await expectTx(
        contract.connect(seller).assignShipper(freshId, shipper.address),
      ).to.be.revertedWithCustomError(contract, "EnforcedPause");

      // Pause-fairness: buyer van tu bao ve duoc trong khi confirmationDeadline dang chay.
      await raiseDispute(id, buyer, "test");
      expect(await contract.getOrderStatus(id)).to.equal(Status.DISPUTED);
      await contract.connect(buyer).submitEvidence(id, "ipfs://x");
      expect((await contract.getOrder(id)).buyerEvidenceHash).to.equal("ipfs://x");
    });

    it("TC38 - khi pause: withdraw/claimTimeout/claimDisputeTimeout/resolveDispute/cancelOrder van hoat dong (loi thoat)", async function () {
      const resolvedId = await getToDisputed();
      const splitId = await getToDisputed();
      const timeoutId = await getToDelivered();
      const cancelId = await createOrder();

      await contract.connect(buyer).confirmDelivery(await getToDelivered());
      const withdrawBuyerBefore = await ethers.provider.getBalance(buyer.address);

      await contract.connect(owner).pause();

      // cancelOrder van chay duoc (don CREATED)
      await contract.connect(buyer).cancelOrder(cancelId);
      expect(await contract.getOrderStatus(cancelId)).to.equal(Status.CANCELLED);

      // resolveDispute van chay duoc (sau cua so bang chung) de khong lam ket dong tranh chap dang mo
      await passEvidenceWindow();
      await contract.connect(owner).resolveDispute(resolvedId, true);
      expect(await contract.getOrderStatus(resolvedId)).to.equal(Status.CANCELLED);

      // claimTimeout van chay duoc (24h + 25h = 49h > 48h)
      await increaseTime(25 * 3600);
      await contract.connect(other).claimTimeout(timeoutId);
      expect(await contract.getOrderStatus(timeoutId)).to.equal(Status.COMPLETED);

      // claimDisputeTimeout van chay duoc (49h + 24h = 73h > 72h)
      await increaseTime(24 * 3600);
      await contract.connect(other).claimDisputeTimeout(splitId);
      expect(await contract.getOrderStatus(splitId)).to.equal(Status.SPLIT);

      // withdraw van chay duoc
      await contract.connect(buyer).withdraw();
      const withdrawBuyerAfter = await ethers.provider.getBalance(buyer.address);
      expect(withdrawBuyerAfter).to.be.greaterThan(withdrawBuyerBefore);
    });
  });

  describe("Bao toan quy - fuzzing don gian tren nhieu chu ky dispute", function () {
    // Property-based nhe: voi moi (amount, favorBuyer, initiator) ngau nhien, tong tien rut ra
    // cuoi cung phai bang chinh xac tong ETH da nap vao (khong tao/mat ETH - bat bien I1).
    it("TC39 - fuzz resolveDispute: tong pendingWithdrawals + phi luon bang tong ETH da nap", async function () {
      const iterations = 15;
      for (let i = 0; i < iterations; i++) {
        const amount = ethers.parseEther((0.01 + Math.random() * 2).toFixed(6));
        const favorBuyer = Math.random() < 0.5;
        const initiator = Math.random() < 0.5 ? buyer : shipper;

        const id = await createOrder(amount);
        await contract.connect(seller).assignShipper(id, shipper.address);
        await contract.connect(shipper).acceptAssignment(id);
        await contract.connect(shipper).markDelivered(id, PROOF);
        await raiseDispute(id, initiator, "fuzz");

        const contractBalanceBefore = await ethers.provider.getBalance(
          await contract.getAddress(),
        );

        await passEvidenceWindow();
        await contract.connect(owner).resolveDispute(id, favorBuyer);

        const buyerPending = await contract.pendingWithdrawals(buyer.address);
        const shipperPending = await contract.pendingWithdrawals(shipper.address);
        const ownerPending = await contract.pendingWithdrawals(owner.address);
        const totalPending = buyerPending + shipperPending + ownerPending;

        // Bat bien: tien trong hop dong luon >= tong cac khoan cho rut (khong bao gio thieu quy)
        expect(contractBalanceBefore).to.be.greaterThanOrEqual(totalPending);

        // Rut het de reset trang thai cho vong lap tiep theo
        if (buyerPending > 0n) await contract.connect(buyer).withdraw();
        if (shipperPending > 0n) await contract.connect(shipper).withdraw();
        if (ownerPending > 0n) await contract.connect(owner).withdraw();

        const contractBalanceAfter = await ethers.provider.getBalance(
          await contract.getAddress(),
        );
        expect(contractBalanceAfter).to.equal(0n);
      }
    });

    it("TC40 - fuzz claimDisputeTimeout: buyerShare + shipperShare + bond hoan luon = amount + bond goc", async function () {
      const iterations = 10;
      for (let i = 0; i < iterations; i++) {
        const amount = ethers.parseEther((0.02 + Math.random() * 1.5).toFixed(6));
        const initiator = Math.random() < 0.5 ? buyer : shipper;

        const id = await createOrder(amount);
        await contract.connect(seller).assignShipper(id, shipper.address);
        await contract.connect(shipper).acceptAssignment(id);
        await contract.connect(shipper).markDelivered(id, PROOF);
        const bond = await contract.disputeBond(id);
        await raiseDispute(id, initiator, "fuzz timeout");

        await increaseTime(73 * 3600);
        await contract.connect(other).claimDisputeTimeout(id);

        const order = await contract.getOrder(id);
        const buyerPending = await contract.pendingWithdrawals(buyer.address);
        const shipperPending = await contract.pendingWithdrawals(shipper.address);

        expect(buyerPending + shipperPending).to.equal(order.amount + bond);

        await contract.connect(buyer).withdraw().catch(() => {});
        await contract.connect(shipper).withdraw().catch(() => {});
      }
    });
  });
});
