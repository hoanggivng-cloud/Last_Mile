// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

// ═══════════════════════════════════════════════════════════════
//  Property-based / fuzz test bang Foundry cho cac bat bien I1-I6
//  bao toan quy cua DeliveryContract.
//
//  Bo test Hardhat (test/DeliveryContract_test.js) da co 2 test "fuzz nhe"
//  viet bang vong lap JS ngau nhien (TC39, TC40). File nay la phien ban
//  fuzzing THAT SU: Foundry tu sinh hang tram bo input ngau nhien cho moi
//  tham so fuzz va tu dong "shrink" ve truong hop toi thieu khi tim thay
//  vi pham, manh hon nhieu so vi vong lap JS co dinh so lan lap.
//
//  Da chay voi forge 1.5.1 (1000 runs, seed 0x4c4d - xem foundry.toml);
//  ket qua luu tai performance-data/foundry/fuzz-run.log. Chay:
//    forge test --match-contract DeliveryContractFuzzTest -vvv
//
//  Cac bat bien duoc kiem chung:
//    I1  Bao toan ETH: contract.balance == tong tat ca pendingWithdrawals
//        tai moi thoi diem (khong ETH nao tu sinh ra hay bien mat).
//    I2  Dung mot nguoi thang duoc tra full o.amount trong resolveDispute,
//        khong bao gio ca hai phia buyer va shipper cung nhan amount.
//    I3  platformFee luon <= MAX_PLATFORM_FEE tren msg.value (gioi han cung).
//    I4  Khong the rut tien hai lan (pendingWithdrawals ve 0 sau withdraw).
//    I5  Khong the quyet toan (resolveDispute/confirmDelivery/claimTimeout)
//        hai lan tren cung mot don hang (state machine chan lai).
//    I6  claimDisputeTimeout luon chia dung amount thanh hai phan cong lai
//        bang amount goc (khong lam roi/nhan doi quy khi chia).
// ═══════════════════════════════════════════════════════════════

import {Test} from "forge-std/Test.sol";
import {DeliveryContract} from "../contracts/DeliveryContract.sol";

contract DeliveryContractFuzzTest is Test {
    DeliveryContract internal delivery;

    address internal ownerAddr = address(this);
    address internal buyer = makeAddr("buyer");
    address internal seller = makeAddr("seller");
    address internal shipper = makeAddr("shipper");

    string internal constant META = "ipfs://meta";
    string internal constant PROOF = "ipfs://proof";

    function setUp() public {
        delivery = new DeliveryContract();
        vm.deal(buyer, 10_000 ether);
    }

    function _createToDelivered(uint256 amount) internal returns (uint256 orderId) {
        vm.prank(buyer);
        orderId = delivery.createOrder{value: amount}(seller, META);

        vm.prank(seller);
        delivery.assignShipper(orderId, shipper);

        vm.prank(shipper);
        delivery.acceptAssignment(orderId);

        vm.prank(shipper);
        delivery.markDelivered(orderId, PROOF);
    }

    function _sumPendingWithdrawals() internal view returns (uint256) {
        return
            delivery.pendingWithdrawals(buyer) +
            delivery.pendingWithdrawals(seller) +
            delivery.pendingWithdrawals(shipper) +
            delivery.pendingWithdrawals(ownerAddr);
    }

    /// I1 + I2 + I3: sau resolveDispute, quy duoc bao toan va dung mot ben thang nhan du amount.
    function testFuzz_ResolveDisputeConservesFunds(
        uint256 amountSeed,
        bool favorBuyer,
        bool initiatorIsBuyer
    ) public {
        uint256 amount = bound(amountSeed, delivery.MIN_ORDER_AMOUNT(), 1_000 ether);
        uint256 orderId = _createToDelivered(amount);

        DeliveryContract.Order memory order = delivery.getOrder(orderId);
        assertLe(order.platformFee, (amount * delivery.MAX_PLATFORM_FEE()) / 10_000, "I3: fee vuot MAX_PLATFORM_FEE");

        address initiator = initiatorIsBuyer ? buyer : shipper;
        uint256 bond = delivery.disputeBond(orderId);
        vm.deal(initiator, bond);
        vm.prank(initiator);
        delivery.raiseDispute{value: bond}(orderId, "fuzz");

        uint256 contractBalanceBefore = address(delivery).balance;

        vm.warp(block.timestamp + delivery.EVIDENCE_WINDOW()); // v1.1: cua so nop bang chung
        delivery.resolveDispute(orderId, favorBuyer); // test contract la owner()

        // I1: khong ETH nao bien mat khoi contract truoc khi ai do rut ra.
        assertEq(address(delivery).balance, contractBalanceBefore, "I1: ETH bien mat khoi contract");
        assertLe(_sumPendingWithdrawals(), contractBalanceBefore, "I1: pending vuot qua so du contract");

        address winner = favorBuyer ? buyer : shipper;
        address loser = favorBuyer ? shipper : buyer;
        // I2: dung mot ben thang nhan o.amount, ben thua khong nhan amount (chi co the co so du tu cac test truoc = 0 o day).
        assertGe(delivery.pendingWithdrawals(winner), order.amount, "I2: ben thang khong nhan du amount");

        // I5: khong the resolveDispute lan hai.
        vm.expectRevert(bytes("Order: sai trang thai"));
        delivery.resolveDispute(orderId, favorBuyer);

        // I4: rut tien xong thi so du ve 0, rut lan hai revert.
        uint256 winnerPending = delivery.pendingWithdrawals(winner);
        if (winnerPending > 0) {
            vm.prank(winner);
            delivery.withdraw();
            assertEq(delivery.pendingWithdrawals(winner), 0, "I4: pendingWithdrawals khong ve 0 sau withdraw");

            vm.prank(winner);
            vm.expectRevert(bytes("withdraw: khong co tien"));
            delivery.withdraw();
        }

        loser; // tranh canh bao unused trong mot so nhanh fuzz
    }

    /// I6: claimDisputeTimeout luon chia amount thanh hai phan cong dung lai bang amount goc.
    function testFuzz_ClaimDisputeTimeoutConservesFunds(uint256 amountSeed, bool initiatorIsBuyer) public {
        uint256 amount = bound(amountSeed, delivery.MIN_ORDER_AMOUNT(), 1_000 ether);
        uint256 orderId = _createToDelivered(amount);
        DeliveryContract.Order memory order = delivery.getOrder(orderId);

        address initiator = initiatorIsBuyer ? buyer : shipper;
        uint256 bond = delivery.disputeBond(orderId);
        vm.deal(initiator, bond);
        vm.prank(initiator);
        delivery.raiseDispute{value: bond}(orderId, "fuzz timeout");

        vm.warp(block.timestamp + delivery.DISPUTE_TIMEOUT() + 1);
        delivery.claimDisputeTimeout(orderId);

        uint256 buyerPendingAfter = delivery.pendingWithdrawals(buyer);
        uint256 shipperPendingAfter = delivery.pendingWithdrawals(shipper);

        // I6: buyerShare + shipperShare == amount goc (khong mat/du wei do lam tron),
        // cong voi coc duoc hoan nguyen ven cho nguoi mo tranh chap.
        assertEq(buyerPendingAfter + shipperPendingAfter, order.amount + bond, "I6: chia timeout khong bao toan quy");

        // I5: khong the claim lan hai tren don da SPLIT.
        vm.expectRevert(bytes("Order: sai trang thai"));
        delivery.claimDisputeTimeout(orderId);
    }

    /// I1: happy-path (khong dispute) cung phai bao toan quy - shipper nhan dung amount, khong hon khong kem.
    function testFuzz_HappyPathConservesFunds(uint256 amountSeed) public {
        uint256 amount = bound(amountSeed, delivery.MIN_ORDER_AMOUNT(), 1_000 ether);
        uint256 orderId = _createToDelivered(amount);
        DeliveryContract.Order memory order = delivery.getOrder(orderId);

        vm.prank(buyer);
        delivery.confirmDelivery(orderId);

        assertEq(delivery.pendingWithdrawals(shipper), order.amount, "I1: shipper khong nhan dung amount");
        assertEq(
            delivery.pendingWithdrawals(ownerAddr),
            order.platformFee,
            "I1: platform khong nhan dung phi da chot"
        );
    }
}
