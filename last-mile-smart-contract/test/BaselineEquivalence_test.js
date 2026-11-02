const { expect } = require("chai");
const hre = require("hardhat");
const { ethers } = hre;

// ═══════════════════════════════════════════════════════════════
//  BASELINE FUNCTIONAL EQUIVALENCE SUITE (RQ2 prerequisite)
//
//  Muc dich: chung minh DeliveryContractBaseline.sol tao ra CUNG business
//  outcome (final state, so du buyer/shipper/owner, bond accounting, fee,
//  pause semantics) voi DeliveryContract.sol (final/frozen), de bang so
//  sanh gas giua hai contract nay co gia tri khoa hoc (RQ2: "functionally
//  equivalent baseline compiled under identical settings").
//
//  Thiet ke: MOI scenario duoc chay HAI LAN doc lap - mot lan tren
//  DeliveryContract, mot lan tren DeliveryContractBaseline - voi CUNG mot
//  chuoi thao tac/tham so. Ket qua (so du pendingWithdrawals, trang thai
//  don hang, so lan revert) duoc doi chieu BANG NHAU giua hai contract.
//  Day KHONG phai la test do gas (xem scripts/measure-gas.js va
//  notebook/tests/gas-baseline-comparison.js cho gas) - day la test CHUNG
//  MINH business equivalence truoc khi tin bang so sanh gas.
// ═══════════════════════════════════════════════════════════════

const AMOUNT = ethers.parseEther("1");
const PROOF = "ipfs://QmProof123";
const META = "ipfs://QmMetadata456";

const CONTRACTS = ["DeliveryContract", "DeliveryContractBaseline"];

async function deployBoth(signers) {
  const instances = {};
  for (const name of CONTRACTS) {
    const factory = await ethers.getContractFactory(name);
    const c = await factory.deploy();
    await c.waitForDeployment();
    instances[name] = c;
  }
  return instances;
}

async function increaseTime(seconds) {
  await ethers.provider.send("evm_increaseTime", [seconds]);
  await ethers.provider.send("evm_mine", []);
}

async function setNextTimestamp(timestamp) {
  await ethers.provider.send("evm_setNextBlockTimestamp", [Number(timestamp)]);
}

// Chay 1 ham tren CA HAI contract voi cung tham so, tra ve { DeliveryContract: <ket qua/loi>, DeliveryContractBaseline: <ket qua/loi> }
// Neu goi revert, bat loi va tra ve { reverted: true, reason } thay vi throw,
// de test co the so sanh "ca hai co revert khong" thay vi lam gian doan suite.
async function callBoth(instances, signerName, signersByName, methodName, args, overrides = {}) {
  const results = {};
  for (const name of CONTRACTS) {
    const contract = instances[name];
    const signer = signersByName[signerName];
    try {
      const tx = await contract.connect(signer)[methodName](...args, overrides);
      const receipt = await tx.wait();
      results[name] = { reverted: false, receipt };
    } catch (error) {
      const reason = error?.reason || error?.shortMessage || error?.message || String(error);
      results[name] = { reverted: true, reason };
    }
  }
  return results;
}

function expectSameRevertOutcome(results, label) {
  const revertedFlags = CONTRACTS.map((name) => results[name].reverted);
  expect(revertedFlags[0], `${label}: hai contract phai CUNG revert hoac CUNG khong revert`).to.equal(
    revertedFlags[1],
  );
}

async function pendingOf(instances, name, address) {
  return instances[name].pendingWithdrawals(address);
}

async function expectSamePending(instances, address, label) {
  const values = {};
  for (const name of CONTRACTS) values[name] = await pendingOf(instances, name, address);
  expect(values["DeliveryContractBaseline"], `${label}: pendingWithdrawals khac nhau giua hai contract`).to.equal(
    values["DeliveryContract"],
  );
  return values["DeliveryContract"];
}

async function expectSameStatus(instances, orderId, label) {
  const values = {};
  for (const name of CONTRACTS) values[name] = await instances[name].getOrderStatus(orderId);
  expect(values["DeliveryContractBaseline"], `${label}: OrderStatus khac nhau giua hai contract`).to.equal(
    values["DeliveryContract"],
  );
  return values["DeliveryContract"];
}

async function disputeBondBoth(instances, orderId) {
  const values = {};
  for (const name of CONTRACTS) values[name] = await instances[name].disputeBond(orderId);
  expect(values["DeliveryContractBaseline"], "disputeBond(): cong thuc coc khac nhau").to.equal(
    values["DeliveryContract"],
  );
  return values["DeliveryContract"];
}

describe("BASELINE_EQUIVALENCE", function () {
  let owner, buyer, seller, shipper, other;
  let instances;
  let signersByName;

  beforeEach(async function () {
    [owner, buyer, seller, shipper, other] = await ethers.getSigners();
    signersByName = { owner, buyer, seller, shipper, other };
    instances = await deployBoth();
  });

  async function createOrderBoth(value = AMOUNT) {
    for (const name of CONTRACTS) {
      await instances[name].connect(buyer).createOrder(seller.address, META, { value });
    }
    // Ca hai contract deploy rieng biet nhung dung chung nonce-tao-don (moi contract
    // tu dem rieng tu 1) nen orderId luon = 1 cho scenario dau tien trong moi test.
    const idA = await instances["DeliveryContract"].totalOrders();
    const idB = await instances["DeliveryContractBaseline"].totalOrders();
    expect(idA, "totalOrders() phai bang nhau sau createOrder").to.equal(idB);
    return idA;
  }

  async function toDeliveredBoth() {
    const id = await createOrderBoth();
    for (const name of CONTRACTS) {
      await instances[name].connect(seller).assignShipper(id, shipper.address);
      await instances[name].connect(shipper).acceptAssignment(id);
      await instances[name].connect(shipper).markDelivered(id, PROOF);
    }
    await expectSameStatus(instances, id, "toDeliveredBoth");
    return id;
  }

  async function raiseDisputeBoth(id, signerName, reason = "Hang bi hong") {
    const bond = await disputeBondBoth(instances, id);
    for (const name of CONTRACTS) {
      await instances[name].connect(signersByName[signerName]).raiseDispute(id, reason, { value: bond });
    }
    return bond;
  }

  // ── SCENARIO 1: happy path ──────────────────────────────────────
  it("EQ01 - happy path: create -> assign -> accept -> deliver -> confirm -> withdraw cho ket qua giong het nhau", async function () {
    const id = await toDeliveredBoth();

    for (const name of CONTRACTS) {
      await instances[name].connect(buyer).confirmDelivery(id);
    }
    await expectSameStatus(instances, id, "EQ01 sau confirmDelivery");

    const shipperPending = await expectSamePending(instances, shipper.address, "EQ01 shipper pending");
    expect(shipperPending).to.equal(ethers.parseEther("0.99")); // 1% fee da tru

    const ownerPending = await expectSamePending(instances, owner.address, "EQ01 owner/platform fee pending");
    expect(ownerPending).to.equal(ethers.parseEther("0.01"));

    // Withdraw ca hai va so sanh so ETH thuc nhan
    const balancesBefore = {};
    for (const name of CONTRACTS) balancesBefore[name] = await ethers.provider.getBalance(shipper.address);

    const netReceived = {};
    for (const name of CONTRACTS) {
      const before = await ethers.provider.getBalance(shipper.address);
      const tx = await instances[name].connect(shipper).withdraw();
      const receipt = await tx.wait();
      const gasPaid = receipt.gasUsed * receipt.gasPrice;
      const after = await ethers.provider.getBalance(shipper.address);
      netReceived[name] = after - before + gasPaid; // loai tru gas de so sanh dung so ETH nhan tu contract
    }
    expect(netReceived["DeliveryContractBaseline"], "EQ01: so ETH thuc nhan tu withdraw() khac nhau").to.equal(
      netReceived["DeliveryContract"],
    );
  });

  // ── SCENARIO 2: confirmation timeout ────────────────────────────
  it("EQ02 - confirmation timeout: claimTimeout cho ket qua giong het nhau", async function () {
    const id = await toDeliveredBoth();
    await increaseTime(49 * 3600);

    for (const name of CONTRACTS) {
      await instances[name].connect(other).claimTimeout(id);
    }
    await expectSameStatus(instances, id, "EQ02 sau claimTimeout");
    await expectSamePending(instances, shipper.address, "EQ02 shipper pending sau timeout");
  });

  // ── SCENARIO 3: dispute -> Buyer outcome ────────────────────────
  it("EQ03 - dispute resolve favorBuyer=true: buyer thang, ca amount + bond, giong het nhau", async function () {
    const id = await toDeliveredBoth();
    const bond = await raiseDisputeBoth(id, "buyer", "Hang bi hong");

    await increaseTime(24 * 3600); // v1.1: EVIDENCE_WINDOW
    for (const name of CONTRACTS) {
      await instances[name].connect(owner).resolveDispute(id, true);
    }
    await expectSameStatus(instances, id, "EQ03 sau resolveDispute");
    const buyerPending = await expectSamePending(instances, buyer.address, "EQ03 buyer pending");
    expect(buyerPending).to.equal(ethers.parseEther("0.99") + bond);
    await expectSamePending(instances, shipper.address, "EQ03 shipper pending (phai = 0)");
  });

  // ── SCENARIO 4: dispute -> Shipper outcome ──────────────────────
  it("EQ04 - dispute resolve favorBuyer=false: shipper thang, buyer mat coc, giong het nhau", async function () {
    const id = await toDeliveredBoth();
    const bond = await raiseDisputeBoth(id, "buyer", "Khieu nai vo can cu");

    await increaseTime(24 * 3600); // v1.1: EVIDENCE_WINDOW
    for (const name of CONTRACTS) {
      await instances[name].connect(owner).resolveDispute(id, false);
    }
    await expectSameStatus(instances, id, "EQ04 sau resolveDispute");
    const shipperPending = await expectSamePending(instances, shipper.address, "EQ04 shipper pending");
    expect(shipperPending).to.equal(ethers.parseEther("0.99") + bond);
    await expectSamePending(instances, buyer.address, "EQ04 buyer pending (phai = 0, mat coc)");
  });

  // ── SCENARIO 5: dispute timeout (SPLIT) ─────────────────────────
  it("EQ05 - dispute timeout: claimDisputeTimeout chia doi + hoan coc, giong het nhau", async function () {
    const id = await toDeliveredBoth();
    const bond = await raiseDisputeBoth(id, "shipper", "Buyer khong phan hoi");
    await increaseTime(73 * 3600);

    for (const name of CONTRACTS) {
      await instances[name].connect(other).claimDisputeTimeout(id);
    }
    await expectSameStatus(instances, id, "EQ05 sau claimDisputeTimeout");

    const buyerPending = await expectSamePending(instances, buyer.address, "EQ05 buyer pending");
    const shipperPending = await expectSamePending(instances, shipper.address, "EQ05 shipper pending (bao gom bond hoan lai)");
    expect(buyerPending + shipperPending).to.equal(ethers.parseEther("0.99") + bond);
  });

  // ── SCENARIO 6: bond accounting (thang/thua chi tiet) ───────────
  it("EQ06 - bond accounting: shipper mo tranh chap va thua -> mat coc vao tay buyer, giong het nhau", async function () {
    const id = await toDeliveredBoth();
    const bond = await raiseDisputeBoth(id, "shipper", "Tranh chap khong co can cu");

    await increaseTime(24 * 3600); // v1.1: EVIDENCE_WINDOW
    for (const name of CONTRACTS) {
      await instances[name].connect(owner).resolveDispute(id, true); // favor buyer = shipper (initiator) thua
    }
    const buyerPending = await expectSamePending(instances, buyer.address, "EQ06 buyer pending");
    expect(buyerPending).to.equal(ethers.parseEther("0.99") + bond);
  });

  // ── SCENARIO 7: platform-fee accounting (0%, mac dinh, toi da) ──
  it("EQ07 - platform fee 0%/1%/5%: cong thuc phi giong het nhau", async function () {
    for (const rateBps of [0n, 100n, 500n]) {
      for (const name of CONTRACTS) {
        await instances[name].connect(owner).setPlatformFeeRate(rateBps);
      }
      const id = await createOrderBoth();
      const orders = {};
      for (const name of CONTRACTS) orders[name] = await instances[name].getOrder(id);
      expect(orders["DeliveryContractBaseline"].platformFee, `EQ07 rate=${rateBps} platformFee`).to.equal(
        orders["DeliveryContract"].platformFee,
      );
      expect(orders["DeliveryContractBaseline"].amount, `EQ07 rate=${rateBps} amount`).to.equal(
        orders["DeliveryContract"].amount,
      );
    }
  });

  // ── SCENARIO 8: withdrawal (rut hai lan, lan hai phai cung revert) ──
  it("EQ08 - withdraw hai lan: ca hai contract cung cho phep lan 1, cung tu choi lan 2", async function () {
    const id = await toDeliveredBoth();
    for (const name of CONTRACTS) {
      await instances[name].connect(buyer).confirmDelivery(id);
      await instances[name].connect(shipper).withdraw();
    }
    const results = await callBoth(instances, "shipper", signersByName, "withdraw", []);
    expectSameRevertOutcome(results, "EQ08 withdraw lan 2");
    expect(results["DeliveryContract"].reverted, "EQ08: withdraw lan 2 phai revert").to.equal(true);
  });

  // ── SCENARIO 9: unauthorized calls ──────────────────────────────
  it("EQ09 - unauthorized calls: cung revert tren ca 5 diem uy quyen chinh", async function () {
    const id = await createOrderBoth();

    let results = await callBoth(instances, "other", signersByName, "assignShipper", [id, shipper.address]);
    expectSameRevertOutcome(results, "EQ09 assignShipper by non-seller");
    expect(results["DeliveryContract"].reverted).to.equal(true);

    for (const name of CONTRACTS) {
      await instances[name].connect(seller).assignShipper(id, shipper.address);
    }

    results = await callBoth(instances, "other", signersByName, "acceptAssignment", [id]);
    expectSameRevertOutcome(results, "EQ09 acceptAssignment by non-shipper");
    expect(results["DeliveryContract"].reverted).to.equal(true);

    for (const name of CONTRACTS) {
      await instances[name].connect(shipper).acceptAssignment(id);
      await instances[name].connect(shipper).markDelivered(id, PROOF);
    }

    results = await callBoth(instances, "other", signersByName, "confirmDelivery", [id]);
    expectSameRevertOutcome(results, "EQ09 confirmDelivery by non-buyer");
    expect(results["DeliveryContract"].reverted).to.equal(true);

    results = await callBoth(instances, "other", signersByName, "raiseDispute", [id, "khong lien quan"], {
      value: await disputeBondBoth(instances, id),
    });
    expectSameRevertOutcome(results, "EQ09 raiseDispute by outsider");
    expect(results["DeliveryContract"].reverted).to.equal(true);

    results = await callBoth(instances, "other", signersByName, "resolveDispute", [id, true]);
    expectSameRevertOutcome(results, "EQ09 resolveDispute by non-owner");
    expect(results["DeliveryContract"].reverted).to.equal(true);
  });

  // ── SCENARIO 10: pause / emergency behavior ─────────────────────
  it("EQ10 - pause: cung chan createOrder, cung cho phep raiseDispute/withdraw/claimTimeout khi pause", async function () {
    const id = await toDeliveredBoth();
    for (const name of CONTRACTS) {
      await instances[name].connect(buyer).confirmDelivery(id);
    }
    // Tao mot don thu hai de test timeout-khi-pause, va don thu ba de test dispute-khi-pause
    const timeoutId = await toDeliveredBoth();
    const disputeId = await toDeliveredBoth();
    const bond = await disputeBondBoth(instances, disputeId);

    for (const name of CONTRACTS) {
      await instances[name].connect(owner).pause();
    }

    let results = await callBoth(instances, "buyer", signersByName, "createOrder", [seller.address, META], {
      value: AMOUNT,
    });
    expectSameRevertOutcome(results, "EQ10 createOrder khi pause");
    expect(results["DeliveryContract"].reverted, "EQ10: createOrder phai bi chan khi pause").to.equal(true);

    // v1.1 pause-fairness: buyer van mo tranh chap duoc trong khi confirmationDeadline dang chay
    results = await callBoth(instances, "buyer", signersByName, "raiseDispute", [disputeId, "Hang bi hong"], {
      value: bond,
    });
    expectSameRevertOutcome(results, "EQ10 raiseDispute khi pause");
    expect(results["DeliveryContract"].reverted, "EQ10: raiseDispute KHONG duoc bi chan khi pause").to.equal(false);
    await expectSameStatus(instances, disputeId, "EQ10 sau raiseDispute khi pause");

    // Emergency exit: withdraw va claimTimeout van hoat dong khi pause tren CA HAI contract
    results = await callBoth(instances, "shipper", signersByName, "withdraw", []);
    expectSameRevertOutcome(results, "EQ10 withdraw khi pause");
    expect(results["DeliveryContract"].reverted, "EQ10: withdraw KHONG duoc bi chan khi pause").to.equal(false);

    await increaseTime(49 * 3600);
    results = await callBoth(instances, "other", signersByName, "claimTimeout", [timeoutId]);
    expectSameRevertOutcome(results, "EQ10 claimTimeout khi pause");
    expect(results["DeliveryContract"].reverted, "EQ10: claimTimeout KHONG duoc bi chan khi pause").to.equal(false);

    for (const name of CONTRACTS) {
      await instances[name].connect(owner).unpause();
    }
  });

  // ── SCENARIO 11: cancelOrder (v1.1) ─────────────────────────────
  it("EQ11 - cancelOrder: CREATED/ASSIGNED/IN_TRANSIT cung guard thoi gian, cung hoan tien buyer", async function () {
    const createdId = await createOrderBoth();
    const assignedId = await createOrderBoth();
    const transitId = await createOrderBoth();
    for (const name of CONTRACTS) {
      await instances[name].connect(seller).assignShipper(assignedId, shipper.address);
      await instances[name].connect(seller).assignShipper(transitId, shipper.address);
      await instances[name].connect(shipper).acceptAssignment(transitId);
    }

    let results = await callBoth(instances, "other", signersByName, "cancelOrder", [createdId]);
    expectSameRevertOutcome(results, "EQ11 nguoi ngoai huy don CREATED");
    expect(results["DeliveryContract"].reverted).to.equal(true);
    results = await callBoth(instances, "seller", signersByName, "cancelOrder", [createdId]);
    expectSameRevertOutcome(results, "EQ11 seller huy don CREATED");
    expect(results["DeliveryContract"].reverted).to.equal(false);

    results = await callBoth(instances, "other", signersByName, "cancelOrder", [assignedId]);
    expectSameRevertOutcome(results, "EQ11 huy ASSIGNED truoc 24h");
    expect(results["DeliveryContract"].reverted).to.equal(true);
    await increaseTime(25 * 3600);
    results = await callBoth(instances, "other", signersByName, "cancelOrder", [assignedId]);
    expectSameRevertOutcome(results, "EQ11 huy ASSIGNED sau 24h");
    expect(results["DeliveryContract"].reverted).to.equal(false);

    results = await callBoth(instances, "other", signersByName, "cancelOrder", [transitId]);
    expectSameRevertOutcome(results, "EQ11 huy IN_TRANSIT truoc 7 ngay");
    expect(results["DeliveryContract"].reverted).to.equal(true);
    await increaseTime(7 * 24 * 3600);
    results = await callBoth(instances, "other", signersByName, "cancelOrder", [transitId]);
    expectSameRevertOutcome(results, "EQ11 huy IN_TRANSIT sau 7 ngay");
    expect(results["DeliveryContract"].reverted).to.equal(false);

    for (const id of [createdId, assignedId, transitId]) await expectSameStatus(instances, id, "EQ11 sau cancelOrder");
    const buyerPending = await expectSamePending(instances, buyer.address, "EQ11 buyer pending");
    expect(buyerPending).to.equal(ethers.parseEther("0.99") * 3n);
  });

  // ── SCENARIO 12: cua so phan xu (v1.1) ──────────────────────────
  it("EQ12 - resolveDispute: cung chan truoc 24h va sau 72h", async function () {
    const id = await toDeliveredBoth();
    await raiseDisputeBoth(id, "buyer");

    let results = await callBoth(instances, "owner", signersByName, "resolveDispute", [id, true]);
    expectSameRevertOutcome(results, "EQ12 resolve ngay sau khi mo tranh chap");
    expect(results["DeliveryContract"].reverted).to.equal(true);

    await increaseTime(73 * 3600);
    results = await callBoth(instances, "owner", signersByName, "resolveDispute", [id, true]);
    expectSameRevertOutcome(results, "EQ12 resolve sau 72h");
    expect(results["DeliveryContract"].reverted).to.equal(true);
    await expectSameStatus(instances, id, "EQ12 van DISPUTED");
  });
});
