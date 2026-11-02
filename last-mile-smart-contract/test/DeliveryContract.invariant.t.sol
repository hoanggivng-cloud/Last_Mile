// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

// ═══════════════════════════════════════════════════════════════
//  Stateful invariant test (Foundry) cho 6 bat bien cua DeliveryContract:
//    INV1  Single settlement            - moi don duoc quyet toan toi da 1 lan
//    INV2  Authorized state transitions - moi chuyen trang thai dung ham/dung vai tro/dung thoi diem
//    INV3  Terminal-state immutability  - COMPLETED/CANCELLED/SPLIT khong bao gio thay doi nua
//    INV4  Escrow conservation          - balance == tong pending + tong tien dang khoa
//    INV5  Single withdrawal            - moi khoan pending chi rut duoc dung 1 lan, dung so tien
//    INV6  Dispute liveness             - don DISPUTED luon dong duoc (admin hoac timeout), ke ca khi pause
//    INV7  Order liveness (v1.1)        - MOI don chua ket thuc deu co loi thoat ve trang thai ket thuc
//                                         sau khi het timeout, ke ca khi pause (cancelOrder/claimTimeout/
//                                         claimDisputeTimeout)
//
//  Fuzzer goi ngau nhien cac ham cua DeliveryHandler (createOrder ... withdraw, warp)
//  voi caller ngau nhien trong 5 actor (4 EOA + admin). Handler dung try/catch nen
//  khong bao gio revert; moi lan goi THANH CONG duoc doi chieu voi dac ta va ghi
//  vi pham vao ghost counter, sau do cac ham invariant_* kiem tra sau MOI call.
//
//  Chay (cau hinh runs/depth/seed trong foundry.toml):
//    forge test --match-contract DeliveryContractInvariantTest -vv
// ═══════════════════════════════════════════════════════════════

import {Test} from "forge-std/Test.sol";
import {DeliveryContract} from "../contracts/DeliveryContract.sol";

contract DeliveryHandler is Test {
    DeliveryContract public immutable dc;
    address public immutable admin;
    address[] internal actors; // actors[0..3] EOA, actors[4] = admin

    uint8 internal constant CREATED = 0;
    uint8 internal constant ASSIGNED = 1;
    uint8 internal constant IN_TRANSIT = 2;
    uint8 internal constant DELIVERED = 3;
    uint8 internal constant COMPLETED = 5;
    uint8 internal constant DISPUTED = 6;
    uint8 internal constant CANCELLED = 7;
    uint8 internal constant SPLIT = 8;

    // ── ghost state ──
    mapping(uint256 => uint8) public ghostStatus;
    mapping(uint256 => uint256) public settleCount;
    mapping(uint256 => bytes32) public terminalSnapshot;
    mapping(address => uint256) public credited;
    mapping(address => uint256) public withdrawn;
    uint256 public totalDeposited;
    uint256 public totalWithdrawn;

    // ── vi pham (phai luon = 0) ──
    uint256 public unauthorizedTransitions;
    uint256 public settlementValueMismatch;
    uint256 public terminalMutations;
    uint256 public withdrawViolations;

    // ── thong ke so call THANH CONG theo ham (de bao cao do phu) ──
    mapping(string => uint256) public okCalls;

    constructor(DeliveryContract dc_, address admin_, address[] memory eoas) {
        dc = dc_;
        admin = admin_;
        for (uint256 i = 0; i < eoas.length; i++) actors.push(eoas[i]);
        actors.push(admin_);
    }

    // ───────────────────────── helpers ─────────────────────────

    function actorList() external view returns (address[] memory) {
        return actors;
    }

    /// 3/4 so lan uu tien don dang o trang thai `wanted` (de state machine tien trien),
    /// 1/4 chon don bat ky (thu goi sai trang thai).
    function _orderIn(uint256 seed, uint8 wanted) internal view returns (uint256) {
        uint256 n = dc.totalOrders();
        if (n == 0) return 0;
        if (seed % 4 != 0) {
            uint256 start = (seed >> 8) % n;
            for (uint256 k = 0; k < n; k++) {
                uint256 id = ((start + k) % n) + 1;
                if (ghostStatus[id] == wanted) return id;
            }
        }
        return ((seed >> 8) % n) + 1;
    }

    function _any(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    /// 3/4 so lan chon dung vai tro (de state machine tien trien), 1/4 chon actor bat ky (thu quyen).
    function _pick(uint256 seed, address correct) internal view returns (address) {
        return seed % 4 != 0 ? correct : _any(seed >> 8);
    }

    function _isTerminal(uint8 s) internal pure returns (bool) {
        return s == COMPLETED || s == CANCELLED || s == SPLIT;
    }

    function _status(uint256 id) internal view returns (uint8) {
        return uint8(dc.getOrderStatus(id));
    }

    function orderHash(uint256 id) public view returns (bytes32) {
        return keccak256(abi.encode(dc.getOrder(id)));
    }

    function _pending() internal view returns (uint256[] memory p) {
        p = new uint256[](actors.length);
        for (uint256 i = 0; i < actors.length; i++) p[i] = dc.pendingWithdrawals(actors[i]);
    }

    /// Ghi nhan cac khoan pending tang them; tra ve tong muc tang.
    function _credit(uint256[] memory before) internal returns (uint256 delta) {
        for (uint256 i = 0; i < actors.length; i++) {
            uint256 nowP = dc.pendingWithdrawals(actors[i]);
            if (nowP > before[i]) {
                credited[actors[i]] += nowP - before[i];
                delta += nowP - before[i];
            }
        }
    }

    function _onSuccess(string memory fn, uint256 id, uint8 pre) internal {
        okCalls[fn]++;
        if (_isTerminal(pre)) terminalMutations++;
        id; // id chi dung cho doc code
    }

    function _transition(uint256 id, bool allowed, uint8 expectedPost) internal {
        if (!allowed || _status(id) != expectedPost) {
            unauthorizedTransitions++;
            return;
        }
        ghostStatus[id] = expectedPost;
        if (_isTerminal(expectedPost)) terminalSnapshot[id] = orderHash(id);
    }

    function _settled(uint256 id, uint256[] memory before, uint256 expectedDelta) internal {
        settleCount[id]++;
        if (_credit(before) != expectedDelta) settlementValueMismatch++;
    }

    // ───────────────────────── actions ─────────────────────────

    function createOrder(uint256 bSeed, uint256 sSeed, uint256 amount) external {
        address buyer = _any(bSeed);
        address seller = _any(sSeed);
        amount = bound(amount, dc.MIN_ORDER_AMOUNT(), 100 ether);
        vm.deal(buyer, buyer.balance + amount);
        uint256[] memory before = _pending();
        bool wasPaused = dc.paused();

        vm.prank(buyer);
        try dc.createOrder{value: amount}(seller, "ipfs://meta") returns (uint256 id) {
            okCalls["createOrder"]++;
            totalDeposited += amount;
            _credit(before); // phi platform -> pendingWithdrawals[admin]
            if (wasPaused || seller == buyer || _status(id) != CREATED) unauthorizedTransitions++;
            ghostStatus[id] = CREATED;
        } catch {}
    }

    function assignShipper(uint256 oSeed, uint256 cSeed, uint256 shSeed) external {
        uint256 id = _orderIn(oSeed, CREATED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, o.seller);
        address shipperAddr = _any(shSeed);
        bool wasPaused = dc.paused();

        vm.prank(caller);
        try dc.assignShipper(id, shipperAddr) {
            _onSuccess("assignShipper", id, uint8(o.status));
            bool allowed = !wasPaused && uint8(o.status) == CREATED && caller == o.seller && shipperAddr != o.buyer;
            _transition(id, allowed, ASSIGNED);
        } catch {}
    }

    function acceptAssignment(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, ASSIGNED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, o.shipper);

        vm.prank(caller);
        try dc.acceptAssignment(id) {
            _onSuccess("acceptAssignment", id, uint8(o.status));
            _transition(id, uint8(o.status) == ASSIGNED && caller == o.shipper, IN_TRANSIT);
        } catch {}
    }

    function markDelivered(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, IN_TRANSIT);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, o.shipper);

        vm.prank(caller);
        try dc.markDelivered(id, "ipfs://proof") {
            _onSuccess("markDelivered", id, uint8(o.status));
            _transition(id, uint8(o.status) == IN_TRANSIT && caller == o.shipper, DELIVERED);
        } catch {}
    }

    function confirmDelivery(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, DELIVERED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, o.buyer);
        uint256[] memory before = _pending();

        vm.prank(caller);
        try dc.confirmDelivery(id) {
            _onSuccess("confirmDelivery", id, uint8(o.status));
            bool allowed = uint8(o.status) == DELIVERED && caller == o.buyer
                && block.timestamp <= o.confirmationDeadline;
            _transition(id, allowed, COMPLETED);
            _settled(id, before, o.amount);
        } catch {}
    }

    function claimTimeout(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, DELIVERED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _any(cSeed); // permissionless
        uint256[] memory before = _pending();

        vm.prank(caller);
        try dc.claimTimeout(id) {
            _onSuccess("claimTimeout", id, uint8(o.status));
            _transition(id, uint8(o.status) == DELIVERED && block.timestamp > o.confirmationDeadline, COMPLETED);
            _settled(id, before, o.amount);
        } catch {}
    }

    function raiseDispute(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, DELIVERED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, (cSeed >> 16) % 2 == 0 ? o.buyer : o.shipper);
        if (caller == address(0)) return;
        uint256 bond = dc.disputeBond(id);
        vm.deal(caller, caller.balance + bond);

        vm.prank(caller);
        try dc.raiseDispute{value: bond}(id, "reason") {
            _onSuccess("raiseDispute", id, uint8(o.status));
            totalDeposited += bond;
            bool allowed = uint8(o.status) == DELIVERED && (caller == o.buyer || caller == o.shipper)
                && block.timestamp <= o.confirmationDeadline;
            _transition(id, allowed, DISPUTED);
        } catch {}
    }

    function submitEvidence(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, DISPUTED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, (cSeed >> 16) % 2 == 0 ? o.buyer : o.shipper);

        vm.prank(caller);
        try dc.submitEvidence(id, "ipfs://evidence") {
            _onSuccess("submitEvidence", id, uint8(o.status));
            bool allowed = uint8(o.status) == DISPUTED && (caller == o.buyer || caller == o.shipper)
                && block.timestamp <= o.disputeDeadline;
            _transition(id, allowed, DISPUTED);
        } catch {}
    }

    function resolveDispute(uint256 oSeed, uint256 cSeed, bool favorBuyer) external {
        uint256 id = _orderIn(oSeed, DISPUTED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _pick(cSeed, admin);
        uint256[] memory before = _pending();

        vm.prank(caller);
        try dc.resolveDispute(id, favorBuyer) {
            _onSuccess("resolveDispute", id, uint8(o.status));
            bool inWindow = block.timestamp >= o.disputeDeadline - dc.DISPUTE_TIMEOUT() + dc.EVIDENCE_WINDOW()
                && block.timestamp <= o.disputeDeadline;
            _transition(id, uint8(o.status) == DISPUTED && caller == admin && inWindow, favorBuyer ? CANCELLED : COMPLETED);
            _settled(id, before, o.amount + o.disputeBond);
        } catch {}
    }

    function claimDisputeTimeout(uint256 oSeed, uint256 cSeed) external {
        uint256 id = _orderIn(oSeed, DISPUTED);
        if (id == 0) return;
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _any(cSeed); // permissionless
        uint256[] memory before = _pending();

        vm.prank(caller);
        try dc.claimDisputeTimeout(id) {
            _onSuccess("claimDisputeTimeout", id, uint8(o.status));
            _transition(id, uint8(o.status) == DISPUTED && block.timestamp > o.disputeDeadline, SPLIT);
            _settled(id, before, o.amount + o.disputeBond);
        } catch {}
    }

    function cancelOrder(uint256 oSeed, uint256 cSeed) external {
        uint256 n = dc.totalOrders();
        if (n == 0) return;
        uint256 id = _orderIn(oSeed, uint8((oSeed >> 32) % 3)); // CREATED / ASSIGNED / IN_TRANSIT
        DeliveryContract.Order memory o = dc.getOrder(id);
        address caller = _any(cSeed);
        uint256[] memory before = _pending();

        vm.prank(caller);
        try dc.cancelOrder(id) {
            _onSuccess("cancelOrder", id, uint8(o.status));
            uint8 s = uint8(o.status);
            bool allowed = (s == CREATED && (caller == o.buyer || caller == o.seller))
                || (s == ASSIGNED && block.timestamp > o.assignedAt + dc.ACCEPT_TIMEOUT())
                || (s == IN_TRANSIT && block.timestamp > o.pickupTime + dc.DELIVERY_TIMEOUT());
            _transition(id, allowed, CANCELLED);
            _settled(id, before, o.amount);
        } catch {}
    }

    function togglePause() external {
        bool wasPaused = dc.paused(); // doc truoc: vm.prank ap cho call ke tiep, ke ca view
        vm.prank(admin);
        if (wasPaused) dc.unpause();
        else dc.pause();
        okCalls["togglePause"]++;
    }

    function withdraw(uint256 cSeed) external {
        address caller = _any(cSeed);
        uint256 p = dc.pendingWithdrawals(caller);
        uint256 bal = caller.balance;

        vm.prank(caller);
        try dc.withdraw() {
            okCalls["withdraw"]++;
            if (p == 0 || dc.pendingWithdrawals(caller) != 0 || caller.balance != bal + p) withdrawViolations++;
            withdrawn[caller] += p;
            totalWithdrawn += p;

            // Rut lan hai ngay lap tuc phai revert.
            vm.prank(caller);
            try dc.withdraw() {
                withdrawViolations++;
            } catch {}
        } catch {}
    }

    function warp(uint256 secs) external {
        secs = bound(secs, 0, 3 days);
        vm.warp(block.timestamp + secs);
        okCalls["warp"]++;
    }
}

contract DeliveryContractInvariantTest is Test {
    DeliveryContract internal dc;
    DeliveryHandler internal handler;
    address internal admin = makeAddr("admin");
    address internal stranger = makeAddr("stranger");

    function setUp() public {
        vm.prank(admin);
        dc = new DeliveryContract();

        address[] memory eoas = new address[](4);
        eoas[0] = makeAddr("alice");
        eoas[1] = makeAddr("bob");
        eoas[2] = makeAddr("carol");
        eoas[3] = makeAddr("dave");
        handler = new DeliveryHandler(dc, admin, eoas);

        bytes4[] memory selectors = new bytes4[](14);
        selectors[0] = DeliveryHandler.createOrder.selector;
        selectors[1] = DeliveryHandler.assignShipper.selector;
        selectors[2] = DeliveryHandler.acceptAssignment.selector;
        selectors[3] = DeliveryHandler.markDelivered.selector;
        selectors[4] = DeliveryHandler.confirmDelivery.selector;
        selectors[5] = DeliveryHandler.claimTimeout.selector;
        selectors[6] = DeliveryHandler.raiseDispute.selector;
        selectors[7] = DeliveryHandler.submitEvidence.selector;
        selectors[8] = DeliveryHandler.resolveDispute.selector;
        selectors[9] = DeliveryHandler.claimDisputeTimeout.selector;
        selectors[10] = DeliveryHandler.withdraw.selector;
        selectors[11] = DeliveryHandler.warp.selector;
        selectors[12] = DeliveryHandler.cancelOrder.selector;
        selectors[13] = DeliveryHandler.togglePause.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
        targetContract(address(handler));
    }

    function _isTerminal(uint8 s) internal pure returns (bool) {
        return s == 5 || s == 7 || s == 8;
    }

    /// INV1: moi don duoc quyet toan dung toi da 1 lan, va lan quyet toan do ghi co dung amount (+ bond).
    function invariant_singleSettlement() public view {
        assertEq(handler.settlementValueMismatch(), 0, "INV1: settlement credited wrong value");
        uint256 n = dc.totalOrders();
        for (uint256 id = 1; id <= n; id++) {
            uint256 c = handler.settleCount(id);
            assertLe(c, 1, "INV1: order settled more than once");
            assertEq(c == 1, _isTerminal(uint8(dc.getOrderStatus(id))), "INV1: settled <-> terminal mismatch");
        }
    }

    /// INV2: chi co chuyen trang thai hop le (dung ham, dung vai tro, dung thoi diem) moi thanh cong.
    function invariant_authorizedTransitions() public view {
        assertEq(handler.unauthorizedTransitions(), 0, "INV2: unauthorized/invalid transition succeeded");
        uint256 n = dc.totalOrders();
        for (uint256 id = 1; id <= n; id++) {
            uint8 s = uint8(dc.getOrderStatus(id));
            assertTrue(s != 4, "INV2: unreachable CONFIRMED state reached");
            assertEq(s, handler.ghostStatus(id), "INV2: status diverged from spec model");
        }
    }

    /// INV3: don o trang thai ket thuc khong bi thay doi bat ky truong nao, khong call nao thanh cong tren no.
    function invariant_terminalImmutability() public view {
        assertEq(handler.terminalMutations(), 0, "INV3: call succeeded on terminal order");
        uint256 n = dc.totalOrders();
        for (uint256 id = 1; id <= n; id++) {
            bytes32 snap = handler.terminalSnapshot(id);
            if (snap != bytes32(0)) assertEq(handler.orderHash(id), snap, "INV3: terminal order mutated");
        }
    }

    /// INV4: so du contract == tong pending + tong tien con khoa trong cac don chua ket thuc.
    function invariant_escrowConservation() public view {
        address[] memory actors = handler.actorList();
        uint256 pending;
        for (uint256 i = 0; i < actors.length; i++) pending += dc.pendingWithdrawals(actors[i]);

        uint256 locked;
        uint256 n = dc.totalOrders();
        for (uint256 id = 1; id <= n; id++) {
            DeliveryContract.Order memory o = dc.getOrder(id);
            uint8 s = uint8(o.status);
            if (!_isTerminal(s)) locked += o.amount;
            if (s == 6) locked += o.disputeBond;
        }
        assertEq(address(dc).balance, pending + locked, "INV4: balance != pending + locked");
        assertEq(
            address(dc).balance,
            handler.totalDeposited() - handler.totalWithdrawn(),
            "INV4: balance != deposited - withdrawn"
        );
    }

    /// INV5: moi khoan duoc ghi co chi rut duoc dung mot lan, dung so tien.
    function invariant_singleWithdrawal() public view {
        assertEq(handler.withdrawViolations(), 0, "INV5: double/incorrect withdrawal");
        address[] memory actors = handler.actorList();
        for (uint256 i = 0; i < actors.length; i++) {
            assertEq(
                handler.withdrawn(actors[i]) + dc.pendingWithdrawals(actors[i]),
                handler.credited(actors[i]),
                "INV5: withdrawn + pending != credited"
            );
        }
    }

    /// INV6: moi don DISPUTED luon dong duoc - (a) admin resolve, (b) bat ky ai claimDisputeTimeout
    /// sau 72h - ca hai deu chay duoc ngay ca khi contract dang pause. Kiem tra tren ban sao trang thai.
    function invariant_disputeLiveness() public {
        uint256 n = dc.totalOrders();
        for (uint256 id = 1; id <= n; id++) {
            if (uint8(dc.getOrderStatus(id)) != 6) continue;
            DeliveryContract.Order memory o = dc.getOrder(id);

            uint256 snap;
            // (a) admin phan xu - chi khi chua qua disputeDeadline (v1.1: sau do chi con timeout)
            if (block.timestamp <= o.disputeDeadline) {
                snap = vm.snapshotState();
                if (!dc.paused()) {
                    vm.prank(admin);
                    dc.pause();
                }
                uint256 openAt = o.disputeDeadline - dc.DISPUTE_TIMEOUT() + dc.EVIDENCE_WINDOW();
                if (block.timestamp < openAt) vm.warp(openAt);
                vm.prank(admin);
                dc.resolveDispute(id, true);
                assertEq(uint8(dc.getOrderStatus(id)), 7, "INV6: admin cannot resolve dispute");
                vm.revertToState(snap);
            }

            // (b) timeout permissionless
            snap = vm.snapshotState();
            if (!dc.paused()) {
                vm.prank(admin);
                dc.pause();
            }
            if (block.timestamp <= o.disputeDeadline) vm.warp(o.disputeDeadline + 1);
            vm.prank(stranger);
            dc.claimDisputeTimeout(id);
            assertEq(uint8(dc.getOrderStatus(id)), 8, "INV6: dispute stuck after timeout");
            vm.revertToState(snap);
        }
    }

    /// INV7: moi don chua ket thuc deu co loi thoat permissionless ve trang thai ket thuc sau khi
    /// het moi timeout, ke ca khi contract dang pause - khong don nao bi khoa tien vinh vien.
    function invariant_orderLiveness() public {
        uint256 n = dc.totalOrders();
        for (uint256 id = 1; id <= n; id++) {
            uint8 s = uint8(dc.getOrderStatus(id));
            if (_isTerminal(s)) continue;
            DeliveryContract.Order memory o = dc.getOrder(id);

            uint256 snap = vm.snapshotState();
            if (!dc.paused()) {
                vm.prank(admin);
                dc.pause();
            }
            vm.warp(block.timestamp + dc.DELIVERY_TIMEOUT() + dc.DISPUTE_TIMEOUT() + 1);

            if (s == 0) {
                vm.prank(o.buyer);
                dc.cancelOrder(id);
            } else if (s == 1 || s == 2) {
                vm.prank(stranger);
                dc.cancelOrder(id);
            } else if (s == 3) {
                vm.prank(stranger);
                dc.claimTimeout(id);
            } else {
                vm.prank(stranger);
                dc.claimDisputeTimeout(id);
            }
            assertTrue(_isTerminal(uint8(dc.getOrderStatus(id))), "INV7: order stuck in non-terminal state");
            vm.revertToState(snap);
        }
    }

    /// Thong ke do phu: sau MOI run, ghi so lan goi THANH CONG tung ham (+ so don) thanh 1 dong CSV
    /// vao performance-data/foundry/invariant-coverage.csv (cot theo thu tu mang fns ben duoi).
    function afterInvariant() public {
        string[12] memory fns = [
            "createOrder", "assignShipper", "acceptAssignment", "markDelivered",
            "confirmDelivery", "claimTimeout", "raiseDispute", "submitEvidence",
            "resolveDispute", "claimDisputeTimeout", "withdraw", "warp"
        ];
        string memory row = vm.toString(dc.totalOrders());
        for (uint256 i = 0; i < fns.length; i++) row = string.concat(row, ",", vm.toString(handler.okCalls(fns[i])));
        vm.writeLine("performance-data/foundry/invariant-coverage.csv", row);
    }
}
