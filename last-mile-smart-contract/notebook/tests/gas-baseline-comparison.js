const { expect } = require("chai");
const { ethers, network } = require("hardhat");

/**
 * Controlled gas benchmark:
 * DeliveryContractBaseline vs DeliveryContract
 *
 * Chạy bằng:
 * npx hardhat test test/gas-baseline-comparison.js
 */

const ESCROW_AMOUNT = ethers.parseEther("0.01");

// Nếu raiseDispute() của contract hiện tại yêu cầu dispute bond
// mà script không tự đọc được, sửa 0n thành số bond thực tế.
const FALLBACK_DISPUTE_BOND = 0n;

// Chỉ dùng nếu contract không expose getter timeout.
const FALLBACK_CONFIRMATION_TIMEOUT = 30 * 24 * 60 * 60;
const FALLBACK_DISPUTE_TIMEOUT = 30 * 24 * 60 * 60;

const ORDER_METADATA = "ipfs://benchmark-order";
const DELIVERY_PROOF = "ipfs://benchmark-proof";
const DISPUTE_REASON = "benchmark-dispute";
const EXTRA_EVIDENCE = "ipfs://benchmark-evidence";


// ============================================================
// TIME HELPERS
// ============================================================

async function increaseTime(seconds) {
  await network.provider.send("evm_increaseTime", [
    Number(seconds),
  ]);

  await network.provider.send("evm_mine");
}

async function snapshot() {
  return network.provider.send("evm_snapshot");
}

async function revertTo(snapshotId) {
  const result = await network.provider.send(
    "evm_revert",
    [snapshotId]
  );

  expect(result).to.equal(true);
}


// ============================================================
// AUTO READ CONTRACT PARAMETERS
// ============================================================

async function tryReadUint(
  contract,
  possibleNames,
  fallbackValue
) {
  for (const name of possibleNames) {
    try {
      const fragment =
        contract.interface.getFunction(name);

      if (!fragment) {
        continue;
      }

      if (fragment.inputs.length !== 0) {
        continue;
      }

      const value = await contract[name]();

      return BigInt(value);

    } catch (error) {
      // thử tên getter tiếp theo
    }
  }

  return BigInt(fallbackValue);
}


async function getConfirmationTimeout(contract) {
  return tryReadUint(
    contract,
    [
      "CONFIRMATION_TIMEOUT",
      "confirmationTimeout",
      "confirmationPeriod",
      "DELIVERY_CONFIRMATION_TIMEOUT",
    ],
    FALLBACK_CONFIRMATION_TIMEOUT
  );
}


async function getDisputeTimeout(contract) {
  return tryReadUint(
    contract,
    [
      "DISPUTE_TIMEOUT",
      "disputeTimeout",
      "disputeResolutionTimeout",
      "DISPUTE_RESOLUTION_TIMEOUT",
    ],
    FALLBACK_DISPUTE_TIMEOUT
  );
}


// disputeBond(orderId) nhan 1 tham so nen tryReadUint() (chi ho tro getter
// khong tham so) se luon bo qua no. Ca DeliveryContract lan
// DeliveryContractBaseline deu bat buoc msg.value == disputeBond(orderId)
// khi mo tranh chap, nen phai doc dung gia tri nay cho tung don hang.
async function getDisputeBond(contract, orderId) {
  try {
    const fragment = contract.interface.getFunction("disputeBond");
    if (fragment) {
      const value = await contract.disputeBond(orderId);
      return BigInt(value);
    }
  } catch (error) {
    // rot xuong fallback ben duoi
  }

  return BigInt(FALLBACK_DISPUTE_BOND);
}


// ============================================================
// DEPLOY
// ============================================================

async function deployContract(contractName) {

  const Factory =
    await ethers.getContractFactory(contractName);

  const contract =
    await Factory.deploy();

  await contract.waitForDeployment();

  return contract;
}


// ============================================================
// SAME BENCHMARK FOR BASELINE + OPTIMIZED
// ============================================================

function runControlledGasSuite(contractName) {

  describe(
    `Controlled gas benchmark - ${contractName}`,
    function () {

      let contract;

      let owner;
      let buyer;
      let seller;
      let shipper;


      before(async function () {

        [
          owner,
          buyer,
          seller,
          shipper
        ] = await ethers.getSigners();

        contract =
          await deployContract(contractName);
      });


      it(
        "runs equivalent lifecycle and settlement branches",
        async function () {

          // ==================================================
          // A. CREATE ORDER
          // ==================================================

          await (
            await contract
              .connect(buyer)
              .createOrder(
                seller.address,
                ORDER_METADATA,
                {
                  value: ESCROW_AMOUNT
                }
              )
          ).wait();


          // Giả định order đầu tiên có ID = 1
          const orderId = 1n;


          // ==================================================
          // B. ASSIGN SHIPPER
          // ==================================================

          await (
            await contract
              .connect(seller)
              .assignShipper(
                orderId,
                shipper.address
              )
          ).wait();


          // ==================================================
          // C. ACCEPT ASSIGNMENT
          // ==================================================

          await (
            await contract
              .connect(shipper)
              .acceptAssignment(orderId)
          ).wait();


          // ==================================================
          // D. MARK DELIVERED
          // ==================================================

          await (
            await contract
              .connect(shipper)
              .markDelivered(
                orderId,
                DELIVERY_PROOF
              )
          ).wait();


          // Lưu trạng thái DELIVERED
          let deliveredSnapshot =
            await snapshot();


          // ==================================================
          // E. NORMAL PATH
          // confirmDelivery
          // ==================================================

          await (
            await contract
              .connect(buyer)
              .confirmDelivery(orderId)
          ).wait();


          // ==================================================
          // F. WITHDRAW
          // ==================================================

          await (
            await contract
              .connect(shipper)
              .withdraw()
          ).wait();


          // Quay lại DELIVERED
          await revertTo(deliveredSnapshot);

          deliveredSnapshot =
            await snapshot();


          // ==================================================
          // G. CLAIM TIMEOUT
          // ==================================================

          const confirmationTimeout =
            await getConfirmationTimeout(contract);

          await increaseTime(
            confirmationTimeout + 1n
          );


          await (
            await contract
              .connect(shipper)
              .claimTimeout(orderId)
          ).wait();


          // Quay lại DELIVERED
          await revertTo(deliveredSnapshot);

          deliveredSnapshot =
            await snapshot();


          // ==================================================
          // H. RAISE DISPUTE
          // ==================================================

          const disputeBond =
            await getDisputeBond(contract, orderId);


          try {

            await (
              await contract
                .connect(buyer)
                .raiseDispute(
                  orderId,
                  DISPUTE_REASON,
                  {
                    value: disputeBond
                  }
                )
            ).wait();

          } catch (error) {

            throw new Error(

              `${contractName}: raiseDispute() failed.\n` +

              `Nếu contract hiện tại yêu cầu Buyer dispute bond, ` +
              `hãy sửa FALLBACK_DISPUTE_BOND trong file này.\n\n` +

              `Original error:\n` +
              `${error.shortMessage || error.message}`
            );
          }


          // Lưu trạng thái DISPUTED
          let disputedSnapshot =
            await snapshot();


          // ==================================================
          // I. SUBMIT EVIDENCE
          // ==================================================

          await (
            await contract
              .connect(shipper)
              .submitEvidence(
                orderId,
                EXTRA_EVIDENCE
              )
          ).wait();


          // Quay lại DISPUTED
          await revertTo(disputedSnapshot);

          disputedSnapshot =
            await snapshot();


          // ==================================================
          // J. RESOLVE DISPUTE
          // ==================================================

          // v1.1: resolveDispute chi goi duoc sau EVIDENCE_WINDOW (24h)
          await increaseTime(24 * 3600);

          await (
            await contract
              .connect(owner)
              .resolveDispute(
                orderId,
                true
              )
          ).wait();


          // Quay lại DISPUTED
          await revertTo(disputedSnapshot);

          disputedSnapshot =
            await snapshot();


          // ==================================================
          // K. CLAIM DISPUTE TIMEOUT
          // ==================================================

          const disputeTimeout =
            await getDisputeTimeout(contract);

          await increaseTime(
            disputeTimeout + 1n
          );


          await (
            await contract
              .connect(buyer)
              .claimDisputeTimeout(orderId)
          ).wait();

        }
      );

    }
  );
}


// ============================================================
// RUN SAME SUITE FOR BOTH CONTRACTS
// ============================================================

runControlledGasSuite(
  "DeliveryContractBaseline"
);

runControlledGasSuite(
  "DeliveryContract"
);     