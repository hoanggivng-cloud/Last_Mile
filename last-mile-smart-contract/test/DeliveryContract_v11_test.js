const { expect } = require("chai");
const hre = require("hardhat");
const { ethers } = hre;
const expectTx = expect;

// ═══════════════════════════════════════════════════════════════
//  Regression suite cho ban va v1.1 cua DeliveryContract:
//    #12      pause khong con khoa raiseDispute trong khi confirmationDeadline dang chay
//    MIR-019  resolveDispute chi trong [mo tranh chap + 24h, disputeDeadline]; evidence mo khi pause
//    #11      cancelOrder: loi thoat cho CREATED / ASSIGNED / IN_TRANSIT
//    #13      MIN_ORDER_AMOUNT: phi va coc khong lam tron ve 0
//  va cac test chung minh cho #14 (owner im lang / pause keo dai), #15 (bien t-1, t, t+1),
//  #21 (thu tu goi ham - khong quyet toan hai lan).
// ═══════════════════════════════════════════════════════════════

describe("DeliveryContract v1.1", function () {
  let contract;
  let owner, buyer, seller, shipper, other;

  const AMOUNT = ethers.parseEther("1");
  const NET = ethers.parseEther("0.99"); // AMOUNT - 1% phi
  const PROOF = "ipfs://QmProof123";
  const META = "ipfs://QmMetadata456";
  const HOUR = 3600n;
  const Status = {
    CREATED: 0n,
    ASSIGNED: 1n,
    IN_TRANSIT: 2n,
    DELIVERED: 3n,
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

  async function getToAssigned() {
    const id = await createOrder();
    await contract.connect(seller).assignShipper(id, shipper.address);
    return id;
  }

  async function getToInTransit() {
    const id = await getToAssigned();
    await contract.connect(shipper).acceptAssignment(id);
    return id;
  }

  async function getToDelivered() {
    const id = await getToInTransit();
    await contract.connect(shipper).markDelivered(id, PROOF);
    return id;
  }

  async function raiseDispute(id, signer = buyer, reason = "Hang bi hong") {
    const bond = await contract.disputeBond(id);
    return contract.connect(signer).raiseDispute(id, reason, { value: bond });
  }

  async function getToDisputed(signer = buyer) {
    const id = await getToDelivered();
    await raiseDispute(id, signer);
    return id;
  }

  async function setNextTimestamp(timestamp) {
    await ethers.provider.send("evm_setNextBlockTimestamp", [Number(timestamp)]);
  }

  async function mineAt(timestamp) {
    await setNextTimestamp(timestamp);
    await ethers.provider.send("evm_mine", []);
  }

  async function increaseTime(seconds) {
    await ethers.provider.send("evm_increaseTime", [Number(seconds)]);
    await ethers.provider.send("evm_mine", []);
  }

  async function pendingSnapshot() {
    return {
      buyer: await contract.pendingWithdrawals(buyer.address),
      shipper: await contract.pendingWithdrawals(shipper.address),
      owner: await contract.pendingWithdrawals(owner.address),
    };
  }

  async function contractBalance() {
    return ethers.provider.getBalance(await contract.getAddress());
  }

  // Bat bien I1: so du contract == tong cac khoan pending + tien con khoa trong don chua ket thuc.
  async function expectEscrowConserved() {
    const p = await pendingSnapshot();
    let locked = 0n;
    const n = await contract.totalOrders();
    for (let id = 1n; id <= n; id++) {
      const o = await contract.getOrder(id);
      const terminal = [Status.COMPLETED, Status.CANCELLED, Status.SPLIT].includes(o.status);
      if (!terminal) locked += o.amount;
      if (o.status === Status.DISPUTED) locked += o.disputeBond;
    }
    expect(await contractBalance()).to.equal(p.buyer + p.shipper + p.owner + locked);
  }

  // ───────────────────────── #12 ─────────────────────────
  describe("#12 - pause khong duoc tuoc quyen khieu nai", function () {
    it("V01 - pause khi DELIVERED: buyer van raiseDispute, claimTimeout khong lay duoc don", async function () {
      const id = await getToDelivered();
      const { confirmationDeadline } = await contract.getOrder(id);
      await contract.connect(owner).pause();

      await raiseDispute(id, buyer, "Hang bi hong");
      expect(await contract.getOrderStatus(id)).to.equal(Status.DISPUTED);

      await mineAt(confirmationDeadline + 1n);
      await expectTx(contract.connect(other).claimTimeout(id)).to.be.revertedWith("Order: sai trang thai");
      expect(await contract.pendingWithdrawals(shipper.address)).to.equal(0n);
    });

    it("V02 - pause khi DELIVERED: buyer van confirmDelivery duoc", async function () {
      const id = await getToDelivered();
      await contract.connect(owner).pause();
      await contract.connect(buyer).confirmDelivery(id);
      expect(await contract.pendingWithdrawals(shipper.address)).to.equal(NET);
    });
  });

  // ───────────────────────── MIR-019 ─────────────────────────
  describe("MIR-019 - cua so bang chung truoc khi phan xu", function () {
    it("V03 - resolveDispute bi chan tai mo + 24h - 1, chay duoc dung tai mo + 24h", async function () {
      const id = await getToDisputed();
      const { disputeDeadline } = await contract.getOrder(id);
      const raisedAt = disputeDeadline - 72n * HOUR;

      await expectTx(contract.connect(owner).resolveDispute(id, true)).to.be.revertedWith(
        "resolveDispute: chua het 24h nop bang chung",
      );

      await setNextTimestamp(raisedAt + 24n * HOUR - 1n);
      await expectTx(contract.connect(owner).resolveDispute(id, true)).to.be.revertedWith(
        "resolveDispute: chua het 24h nop bang chung",
      );

      await setNextTimestamp(raisedAt + 24n * HOUR);
      await contract.connect(owner).resolveDispute(id, true);
      expect(await contract.getOrderStatus(id)).to.equal(Status.CANCELLED);
    });

    it("V04 - pause khong chan submitEvidence: ca hai ben nop duoc trong khi dang pause", async function () {
      const id = await getToDisputed();
      await contract.connect(owner).pause();

      await contract.connect(buyer).submitEvidence(id, "ipfs://buyer");
      await contract.connect(shipper).submitEvidence(id, "ipfs://shipper");
      const o = await contract.getOrder(id);
      expect(o.buyerEvidenceHash).to.equal("ipfs://buyer");
      expect(o.shipperEvidenceHash).to.equal("ipfs://shipper");
    });

    it("V05 - submitEvidence mo den dung disputeDeadline, dong tai disputeDeadline + 1", async function () {
      const id = await getToDisputed();
      const { disputeDeadline } = await contract.getOrder(id);

      await setNextTimestamp(disputeDeadline);
      await contract.connect(shipper).submitEvidence(id, "ipfs://late-but-ok");

      await setNextTimestamp(disputeDeadline + 1n);
      await expectTx(contract.connect(buyer).submitEvidence(id, "ipfs://too-late")).to.be.revertedWith(
        "submitEvidence: het han 72h",
      );
    });

    it("V06 - resolveDispute va claimDisputeTimeout khong chong lan: t -> chi resolve, t+1 -> chi timeout", async function () {
      // Giao dich revert van chiem mot block (timestamp tang), nen moi o dung mot don rieng;
      // cac don mo tranh chap lan luot nen deadline tang dan a < b < c.
      const a = await getToDisputed();
      const b = await getToDisputed();
      const c = await getToDisputed();
      const da = (await contract.getOrder(a)).disputeDeadline;
      const db = (await contract.getOrder(b)).disputeDeadline;
      const dc = (await contract.getOrder(c)).disputeDeadline;

      // Tai dung deadline: timeout chua duoc (don a), owner van phan xu duoc (don b)
      await setNextTimestamp(da);
      await expectTx(contract.connect(other).claimDisputeTimeout(a)).to.be.revertedWith(
        "claimDisputeTimeout: chua het 72h",
      );
      await setNextTimestamp(db);
      await contract.connect(owner).resolveDispute(b, false);
      expect(await contract.getOrderStatus(b)).to.equal(Status.COMPLETED);

      // Tai deadline + 1: owner het quyen phan xu, chi con timeout (don c)
      await setNextTimestamp(dc + 1n);
      await expectTx(contract.connect(owner).resolveDispute(c, false)).to.be.revertedWith(
        "resolveDispute: qua 72h, dung claimDisputeTimeout",
      );
      await contract.connect(other).claimDisputeTimeout(c);
      expect(await contract.getOrderStatus(c)).to.equal(Status.SPLIT);
    });
  });

  // ───────────────────────── #11 ─────────────────────────
  describe("#11 - cancelOrder: don chua giao khong bi khoa vinh vien", function () {
    it("V07 - CREATED: buyer va seller huy duoc ngay, nguoi ngoai khong", async function () {
      const a = await createOrder();
      const b = await createOrder();

      await expectTx(contract.connect(other).cancelOrder(a)).to.be.revertedWith("cancelOrder: chi buyer/seller");
      await contract.connect(buyer).cancelOrder(a);
      await contract.connect(seller).cancelOrder(b);

      expect(await contract.getOrderStatus(a)).to.equal(Status.CANCELLED);
      expect(await contract.getOrderStatus(b)).to.equal(Status.CANCELLED);
      expect(await contract.pendingWithdrawals(buyer.address)).to.equal(NET * 2n);
      await expectEscrowConserved();
    });

    it("V08 - ASSIGNED: chan tai assignedAt + 24h, bat ky ai huy duoc tai + 24h + 1", async function () {
      const id = await getToAssigned();
      const { assignedAt } = await contract.getOrder(id);
      expect(assignedAt).to.be.greaterThan(0n);

      await setNextTimestamp(assignedAt + 24n * HOUR);
      await expectTx(contract.connect(other).cancelOrder(id)).to.be.revertedWith(
        "cancelOrder: chua het 24h nhan don",
      );

      await setNextTimestamp(assignedAt + 24n * HOUR + 1n);
      await contract.connect(other).cancelOrder(id);
      expect(await contract.getOrderStatus(id)).to.equal(Status.CANCELLED);
      expect(await contract.pendingWithdrawals(buyer.address)).to.equal(NET);

      await expectTx(contract.connect(shipper).acceptAssignment(id)).to.be.revertedWith("Order: sai trang thai");
    });

    it("V09 - IN_TRANSIT: chan tai pickupTime + 7 ngay, bat ky ai huy duoc tai + 7 ngay + 1", async function () {
      const id = await getToInTransit();
      const { pickupTime } = await contract.getOrder(id);
      const week = 7n * 24n * HOUR;

      await setNextTimestamp(pickupTime + week);
      await expectTx(contract.connect(other).cancelOrder(id)).to.be.revertedWith(
        "cancelOrder: chua het 7 ngay giao hang",
      );

      await setNextTimestamp(pickupTime + week + 1n);
      await contract.connect(other).cancelOrder(id);
      expect(await contract.pendingWithdrawals(buyer.address)).to.equal(NET);
      expect(await contract.pendingWithdrawals(shipper.address)).to.equal(0n);

      await expectTx(contract.connect(shipper).markDelivered(id, PROOF)).to.be.revertedWith("Order: sai trang thai");
    });

    it("V10 - cancelOrder bi tu choi tu DELIVERED, DISPUTED va moi trang thai ket thuc", async function () {
      const delivered = await getToDelivered();
      const disputed = await getToDisputed();
      const completed = await getToDelivered();
      await contract.connect(buyer).confirmDelivery(completed);
      const cancelled = await createOrder();
      await contract.connect(buyer).cancelOrder(cancelled);

      for (const id of [delivered, disputed, completed, cancelled]) {
        await expectTx(contract.connect(buyer).cancelOrder(id)).to.be.revertedWith("Order: sai trang thai");
      }
    });

    it("V11 - cancelOrder chay duoc khi pause (loi thoat)", async function () {
      const id = await getToAssigned();
      await contract.connect(owner).pause();
      await increaseTime(25n * HOUR);
      await contract.connect(other).cancelOrder(id);
      await contract.connect(buyer).withdraw();
      expect(await contract.pendingWithdrawals(buyer.address)).to.equal(0n);
    });
  });

  // ───────────────────────── #13 ─────────────────────────
  describe("#13 - MIN_ORDER_AMOUNT", function () {
    it("V12 - don nho nhat: phi > 0 (moi rate 1..500 bps) va coc > 0", async function () {
      const min = await contract.MIN_ORDER_AMOUNT();
      await expectTx(
        contract.connect(buyer).createOrder(seller.address, META, { value: min - 1n }),
      ).to.be.revertedWith("createOrder: duoi muc toi thieu");

      for (const rate of [1n, 100n, 500n]) {
        await contract.connect(owner).setPlatformFeeRate(rate);
        const id = await createOrder(min);
        const o = await contract.getOrder(id);
        expect(o.platformFee).to.be.greaterThan(0n);
        expect(await contract.disputeBond(id)).to.be.greaterThan(0n);
      }
    });
  });

  describe("Governance", function () {
    it("V13 - renounceOwnership bi vo hieu hoa, owner giu nguyen", async function () {
      await expectTx(contract.connect(owner).renounceOwnership()).to.be.revertedWith(
        "renounceOwnership: bi vo hieu hoa",
      );
      expect(await contract.owner()).to.equal(owner.address);
    });
  });

  // ───────────────────────── #14 ─────────────────────────
  describe("#14 - owner im lang / pause keo dai", function () {
    it("V14 - owner khong phan xu: sau 72h bat ky ai chia doi, hai ben rut du tien", async function () {
      const id = await getToDisputed(shipper);
      const bond = (await contract.getOrder(id)).disputeBond;

      await increaseTime(73n * HOUR);
      await contract.connect(other).claimDisputeTimeout(id);

      const p = await pendingSnapshot();
      expect(p.buyer + p.shipper).to.equal(NET + bond);
      expect(p.shipper).to.equal(NET / 2n + bond); // shipper mo tranh chap -> duoc hoan coc
      await expectEscrowConserved();

      await contract.connect(buyer).withdraw();
      await contract.connect(shipper).withdraw();
      await contract.connect(owner).withdraw();
      expect(await contractBalance()).to.equal(0n);
    });

    it("V15 - pause suot 72h tranh chap: van nop bang chung, het han thi chia doi va rut tien khi van pause", async function () {
      const id = await getToDisputed();
      await contract.connect(owner).pause();

      await increaseTime(30n * HOUR);
      await contract.connect(buyer).submitEvidence(id, "ipfs://buyer");
      await increaseTime(30n * HOUR);
      await contract.connect(shipper).submitEvidence(id, "ipfs://shipper");

      await increaseTime(13n * HOUR); // tong 73h
      expect(await contract.paused()).to.equal(true);
      await contract.connect(other).claimDisputeTimeout(id);
      expect(await contract.getOrderStatus(id)).to.equal(Status.SPLIT);

      await contract.connect(buyer).withdraw();
      await contract.connect(shipper).withdraw();
      await contract.connect(owner).withdraw();
      expect(await contractBalance()).to.equal(0n);
    });

    it("V16 - pause keo dai khong lam ket don o bat ky trang thai chua ket thuc nao", async function () {
      const created = await createOrder();
      const assigned = await getToAssigned();
      const transit = await getToInTransit();
      const delivered = await getToDelivered();
      const disputed = await getToDisputed();

      await contract.connect(owner).pause();
      await increaseTime(8n * 24n * HOUR); // vuot moi timeout

      await contract.connect(buyer).cancelOrder(created);
      await contract.connect(other).cancelOrder(assigned);
      await contract.connect(other).cancelOrder(transit);
      await contract.connect(other).claimTimeout(delivered);
      await contract.connect(other).claimDisputeTimeout(disputed);

      for (const id of [created, assigned, transit, delivered, disputed]) {
        expect([Status.COMPLETED, Status.CANCELLED, Status.SPLIT]).to.include(await contract.getOrderStatus(id));
      }
      await expectEscrowConserved();
    });
  });

  // ───────────────────────── #15 ─────────────────────────
  describe("#15 - bien thoi gian t-1, t, t+1 quanh confirmationDeadline", function () {
    // Moi o dung mot don moi vi goi thanh cong se doi trang thai.
    const cases = [
      { fn: "confirmDelivery", ok: [true, true, false], err: "confirmDelivery: het han 48h" },
      { fn: "raiseDispute", ok: [true, true, false], err: "raiseDispute: het han 48h" },
      { fn: "claimTimeout", ok: [false, false, true], err: "claimTimeout: chua het 48h" },
    ];
    const offsets = [-1n, 0n, 1n];

    for (const { fn, ok, err } of cases) {
      it(`V17 - ${fn} tai t-1 / t / t+1`, async function () {
        for (let i = 0; i < offsets.length; i++) {
          const id = await getToDelivered();
          const { confirmationDeadline } = await contract.getOrder(id);
          const bond = await contract.disputeBond(id);
          await setNextTimestamp(confirmationDeadline + offsets[i]);

          const call =
            fn === "confirmDelivery"
              ? contract.connect(buyer).confirmDelivery(id)
              : fn === "raiseDispute"
                ? contract.connect(buyer).raiseDispute(id, "bien", { value: bond })
                : contract.connect(other).claimTimeout(id);

          if (ok[i]) {
            await call;
          } else {
            await expectTx(call).to.be.revertedWith(err);
          }
        }
      });
    }

    it("V18 - tai moi giay chi dung mot phia duoc hanh dong (buyer hoac claimTimeout)", async function () {
      for (const offset of offsets) {
        const id = await getToDelivered();
        const { confirmationDeadline } = await contract.getOrder(id);
        await mineAt(confirmationDeadline + offset);
        expect(await contract.canClaimTimeout(id)).to.equal(offset > 0n);
      }
    });
  });

  // ───────────────────────── #21 ─────────────────────────
  describe("#21 - thu tu goi ham khong quyet toan hai lan", function () {
    it("V19 - claimTimeout -> raiseDispute bi chan boi TRANG THAI va tien khong doi", async function () {
      const id = await getToDelivered();
      await increaseTime(49n * HOUR);
      await contract.connect(other).claimTimeout(id);
      const before = await pendingSnapshot();

      const bond = await contract.disputeBond(id);
      await expectTx(contract.connect(buyer).raiseDispute(id, "muon", { value: bond })).to.be.revertedWith(
        "Order: sai trang thai",
      );
      expect(await pendingSnapshot()).to.deep.equal(before);
    });

    it("V20 - resolveDispute -> claimDisputeTimeout sau 72h bi chan, tien khong doi", async function () {
      const id = await getToDisputed();
      await increaseTime(24n * HOUR);
      await contract.connect(owner).resolveDispute(id, true);
      const before = await pendingSnapshot();

      await increaseTime(49n * HOUR);
      await expectTx(contract.connect(other).claimDisputeTimeout(id)).to.be.revertedWith("Order: sai trang thai");
      expect(await pendingSnapshot()).to.deep.equal(before);
      await expectEscrowConserved();
    });

    it("V21 - claimDisputeTimeout -> resolveDispute bi chan, tien khong doi", async function () {
      const id = await getToDisputed();
      await increaseTime(73n * HOUR);
      await contract.connect(other).claimDisputeTimeout(id);
      const before = await pendingSnapshot();

      await expectTx(contract.connect(owner).resolveDispute(id, false)).to.be.revertedWith("Order: sai trang thai");
      expect(await pendingSnapshot()).to.deep.equal(before);
      await expectEscrowConserved();
    });

    it("V22 - confirmDelivery va raiseDispute trong CUNG mot block: dung mot giao dich thanh cong", async function () {
      const id = await getToDelivered();
      const bond = await contract.disputeBond(id);

      await ethers.provider.send("evm_setAutomine", [false]);
      try {
        const txConfirm = await contract.connect(buyer).confirmDelivery(id, { gasLimit: 300_000 });
        const txDispute = await contract
          .connect(shipper)
          .raiseDispute(id, "cung block", { value: bond, gasLimit: 500_000 });
        await ethers.provider.send("evm_mine", []);

        const statuses = [];
        for (const tx of [txConfirm, txDispute]) {
          statuses.push((await ethers.provider.getTransactionReceipt(tx.hash)).status);
        }
        expect(statuses.filter((s) => s === 1).length).to.equal(1);
      } finally {
        await ethers.provider.send("evm_setAutomine", [true]);
      }
      await expectEscrowConserved();
    });
  });

  // ───────────────────────── Nhanh loi va re-entrancy ─────────────────────────
  describe("Nhanh loi va re-entrancy (coverage)", function () {
    const REENTRANT_CALL = ethers.id("ReentrancyGuardReentrantCall()").slice(0, 10);
    const Mode = { Withdraw: 0, CreateOrder: 1, ClaimTimeout: 2, ClaimDisputeTimeout: 3 };

    async function deployHelper(name) {
      const helper = await (await ethers.getContractFactory(name)).deploy(await contract.getAddress());
      await helper.waitForDeployment();
      return helper;
    }

    // Helper lam buyer: tao don roi tu huy (CREATED) de co pendingWithdrawals = NET.
    async function fundViaCancel(helper) {
      await helper.connect(buyer).createOrder(seller.address, { value: AMOUNT });
      const id = await contract.totalOrders();
      await helper.cancel(id);
      expect(await contract.pendingWithdrawals(await helper.getAddress())).to.equal(NET);
      return id;
    }

    it("V23 - cancelOrder voi orderId khong ton tai bi tu choi", async function () {
      await expectTx(contract.connect(buyer).cancelOrder(999n)).to.be.revertedWith("Order: khong ton tai");
      await createOrder();
      await expectTx(contract.connect(buyer).cancelOrder(0n)).to.be.revertedWith("Order: khong ton tai");
    });

    it("V24 - withdraw toi contract co receive() revert: revert 'withdraw: that bai', pending giu nguyen", async function () {
      const rejecting = await deployHelper("RejectingReceiver");
      await fundViaCancel(rejecting);
      const balanceBefore = await contractBalance();

      await expectTx(rejecting.withdraw()).to.be.revertedWith("withdraw: that bai");
      expect(await contract.pendingWithdrawals(await rejecting.getAddress())).to.equal(NET);
      expect(await contractBalance()).to.equal(balanceBefore);
    });

    it("V25 - re-entrancy vao withdraw() bi ReentrancyGuard chan, attacker chi nhan dung mot lan", async function () {
      const attacker = await deployHelper("ReentrancyAttacker");
      await fundViaCancel(attacker);
      const attackerAddress = await attacker.getAddress();

      await attacker.attack(Mode.Withdraw, 0n);

      expect(await attacker.reentryAttempted()).to.equal(true);
      expect(await attacker.reentrySucceeded()).to.equal(false);
      expect((await attacker.reentryError()).slice(0, 10)).to.equal(REENTRANT_CALL);
      expect(await ethers.provider.getBalance(attackerAddress)).to.equal(NET);
      expect(await contract.pendingWithdrawals(attackerAddress)).to.equal(0n);
      await expectEscrowConserved();
    });

    it("V26 - re-entrancy cheo ham tu withdraw() vao createOrder/claimTimeout/claimDisputeTimeout bi chan", async function () {
      const attacker = await deployHelper("ReentrancyAttacker");
      for (const mode of [Mode.CreateOrder, Mode.ClaimTimeout, Mode.ClaimDisputeTimeout]) {
        const id = await fundViaCancel(attacker);
        await attacker.attack(mode, id);

        expect(await attacker.reentrySucceeded(), `mode ${mode}`).to.equal(false);
        expect((await attacker.reentryError()).slice(0, 10), `mode ${mode}`).to.equal(REENTRANT_CALL);
      }
      await expectEscrowConserved();
    });
  });
});
