import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { network } from "hardhat";
import { parseEther } from "viem";

describe("DeliveryContract", async function () {
  let viem: any;
  let publicClient: any;
  let contract: any;
  let owner: any;
  let buyer: any;
  let seller: any;
  let shipper: any;
  let other: any;

  const AMOUNT = parseEther("1");
  const PROOF = "ipfs://QmProof123";
  const META = "ipfs://QmMetadata456";

  beforeEach(async function () {
    const connection = await network.create();
    viem = connection.viem;
    publicClient = await viem.getPublicClient();

    const wallets = await viem.getWalletClients();
    owner = wallets[0];
    buyer = wallets[1];
    seller = wallets[2];
    shipper = wallets[3];
    other = wallets[4];

    contract = await viem.deployContract("DeliveryContract");
  });

  async function createOrder(value = AMOUNT): Promise<bigint> {
    await contract.write.createOrder([seller.account.address, META], {
      account: buyer.account,
      value,
    });

    return 1n;
  }

  async function getToDelivered(): Promise<bigint> {
    const id = await createOrder();

    await contract.write.assignShipper([id, shipper.account.address], {
      account: seller.account,
    });
    await contract.write.acceptAssignment([id], {
      account: shipper.account,
    });
    await contract.write.markDelivered([id, PROOF], {
      account: shipper.account,
    });

    return id;
  }

  async function increaseTime(seconds: number) {
    await publicClient.request({
      method: "evm_increaseTime",
      params: [seconds],
    });
    await publicClient.request({
      method: "evm_mine",
      params: [],
    });
  }

  it("TC01 - deploy thanh cong, contract co dia chi hop le", async function () {
    assert.ok(contract.address, "Contract phai co dia chi");
    assert.match(contract.address, /^0x[0-9a-fA-F]{40}$/);
  });

  it("TC02 - tao don thanh cong, ETH bi khoa va orderId = 1", async function () {
    await createOrder();
    const order = await contract.read.getOrder([1n]);

    assert.equal(order.buyer.toLowerCase(), buyer.account.address.toLowerCase());
    assert.equal(order.seller.toLowerCase(), seller.account.address.toLowerCase());
    assert.equal(order.status, 0); // CREATED
    assert.equal(order.metadataURI, META);
    assert.equal(order.amount, parseEther("0.99"));
    assert.equal(await contract.read.totalOrders(), 1n);
  });

  it("TC03 - revert neu value = 0", async function () {
    await assert.rejects(
      () =>
        contract.write.createOrder([seller.account.address, META], {
          account: buyer.account,
          value: 0n,
        }),
      /createOrder: phai gui ETH/,
    );
  });

  it("TC04 - revert neu buyer trung voi seller", async function () {
    await assert.rejects(
      () =>
        contract.write.createOrder([buyer.account.address, META], {
          account: buyer.account,
          value: AMOUNT,
        }),
      /createOrder: buyer != seller/,
    );
  });

  it("TC05 - assignShipper thanh cong, trang thai = ASSIGNED", async function () {
    const id = await createOrder();

    await contract.write.assignShipper([id, shipper.account.address], {
      account: seller.account,
    });

    const order = await contract.read.getOrder([id]);
    assert.equal(order.status, 1); // ASSIGNED
    assert.equal(order.shipper.toLowerCase(), shipper.account.address.toLowerCase());
  });

  it("TC06 - revert neu nguoi goi assignShipper khong phai seller", async function () {
    const id = await createOrder();

    await assert.rejects(
      () =>
        contract.write.assignShipper([id, shipper.account.address], {
          account: other.account,
        }),
      /Order: chi seller/,
    );
  });

  it("TC07 - happy path CREATED -> COMPLETED", async function () {
    const id = await createOrder();
    assert.equal((await contract.read.getOrder([id])).status, 0);

    await contract.write.assignShipper([id, shipper.account.address], {
      account: seller.account,
    });
    assert.equal((await contract.read.getOrder([id])).status, 1);

    await contract.write.acceptAssignment([id], {
      account: shipper.account,
    });
    assert.equal((await contract.read.getOrder([id])).status, 2);

    await contract.write.markDelivered([id, PROOF], {
      account: shipper.account,
    });
    assert.equal((await contract.read.getOrder([id])).status, 3);

    await contract.write.confirmDelivery([id], {
      account: buyer.account,
    });
    assert.equal((await contract.read.getOrder([id])).status, 4); // COMPLETED
  });

  it("TC08 - shipper rut tien thanh cong sau khi COMPLETED", async function () {
    const id = await getToDelivered();

    await contract.write.confirmDelivery([id], {
      account: buyer.account,
    });

    const before = await publicClient.getBalance({
      address: shipper.account.address,
    });

    await contract.write.withdraw({
      account: shipper.account,
    });

    const after = await publicClient.getBalance({
      address: shipper.account.address,
    });

    assert.ok(after > before - parseEther("0.01"));
  });

  it("TC09 - revert neu shipper nop proofHash rong", async function () {
    const id = await createOrder();

    await contract.write.assignShipper([id, shipper.account.address], {
      account: seller.account,
    });
    await contract.write.acceptAssignment([id], {
      account: shipper.account,
    });

    await assert.rejects(
      () =>
        contract.write.markDelivered([id, ""], {
          account: shipper.account,
        }),
      /markDelivered: proofHash trong/,
    );
  });

  it("TC10 - claimTimeout sau 49h, trang thai = COMPLETED", async function () {
    const id = await getToDelivered();

    await increaseTime(49 * 3600);
    await contract.write.claimTimeout([id], {
      account: other.account,
    });

    assert.equal((await contract.read.getOrder([id])).status, 4); // COMPLETED
  });

  it("TC11 - revert claimTimeout truoc khi het 48h", async function () {
    const id = await getToDelivered();

    await increaseTime(10 * 3600);

    await assert.rejects(
      () =>
        contract.write.claimTimeout([id], {
          account: other.account,
        }),
      /claimTimeout: chua het 48h/,
    );
  });

  it("TC12 - canClaimTimeout chuyen false -> true sau 48h", async function () {
    const id = await getToDelivered();

    assert.equal(await contract.read.canClaimTimeout([id]), false);
    await increaseTime(49 * 3600);
    assert.equal(await contract.read.canClaimTimeout([id]), true);
  });

  it("TC13 - raiseDispute thanh cong, trang thai = DISPUTED", async function () {
    const id = await getToDelivered();

    await contract.write.raiseDispute([id, "Hang bi vo"], {
      account: buyer.account,
    });

    const order = await contract.read.getOrder([id]);
    assert.equal(order.status, 5); // DISPUTED
    assert.equal(order.disputeReason, "Hang bi vo");
  });

  it("TC14 - buyer va shipper nop bang chung rieng biet", async function () {
    const id = await getToDelivered();

    await contract.write.raiseDispute([id, "Package damaged"], {
      account: buyer.account,
    });
    await contract.write.submitEvidence([id, "ipfs://buyer-evidence"], {
      account: buyer.account,
    });
    await contract.write.submitEvidence([id, "ipfs://shipper-evidence"], {
      account: shipper.account,
    });

    const order = await contract.read.getOrder([id]);
    assert.equal(order.buyerEvidenceHash, "ipfs://buyer-evidence");
    assert.equal(order.shipperEvidenceHash, "ipfs://shipper-evidence");
  });

  it("TC15 - admin resolveDispute favorBuyer=true -> CANCELLED", async function () {
    const id = await getToDelivered();

    await contract.write.raiseDispute([id, "Hang bi hong"], {
      account: buyer.account,
    });
    await contract.write.resolveDispute([id, true], {
      account: owner.account,
    });

    assert.equal((await contract.read.getOrder([id])).status, 6); // CANCELLED

    const before = await publicClient.getBalance({
      address: buyer.account.address,
    });

    await contract.write.withdraw({
      account: buyer.account,
    });

    const after = await publicClient.getBalance({
      address: buyer.account.address,
    });

    assert.ok(after > before - parseEther("0.01"));
  });

  it("TC16 - claimDisputeTimeout sau 73h -> CANCELLED", async function () {
    const id = await getToDelivered();

    await contract.write.raiseDispute([id, "Giao sai hang"], {
      account: buyer.account,
    });
    await increaseTime(73 * 3600);
    await contract.write.claimDisputeTimeout([id], {
      account: other.account,
    });

    assert.equal((await contract.read.getOrder([id])).status, 6); // CANCELLED
  });

  it("TC17 - revert neu gui ETH truc tiep vao contract", async function () {
    await assert.rejects(
      () =>
        other.sendTransaction({
          to: contract.address,
          value: parseEther("0.1"),
          account: other.account,
        }),
      /Dung createOrder de gui ETH/,
    );
  });

  it("TC18 - non-owner khong the goi resolveDispute", async function () {
    const id = await getToDelivered();

    await contract.write.raiseDispute([id, "test"], {
      account: buyer.account,
    });

    await assert.rejects(
      () =>
        contract.write.resolveDispute([id, true], {
          account: other.account,
        }),
      /OwnableUnauthorizedAccount/,
    );
  });
});
