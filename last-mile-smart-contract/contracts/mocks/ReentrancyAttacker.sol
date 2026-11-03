// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {DeliveryContract} from "../DeliveryContract.sol";

/// @notice CHI DUNG CHO TEST: buyer la contract, khi nhan ETH tu withdraw() se goi nguoc vao
/// DeliveryContract (cung ham hoac cheo ham) de kiem tra ReentrancyGuard. Loi cua lan goi nguoc
/// duoc bat lai va ghi vao `reentryError` de test kiem tra dung selector ReentrancyGuardReentrantCall.
/// KHONG deploy.
contract ReentrancyAttacker {
    enum Mode {
        Withdraw,
        CreateOrder,
        ClaimTimeout,
        ClaimDisputeTimeout
    }

    DeliveryContract public immutable dc;
    Mode public mode;
    uint256 public targetId;
    bool public reentryAttempted;
    bool public reentrySucceeded;
    bytes public reentryError;

    constructor(DeliveryContract dc_) {
        dc = dc_;
    }

    function createOrder(address seller) external payable returns (uint256) {
        return dc.createOrder{value: msg.value}(seller, "ipfs://attacker");
    }

    function cancel(uint256 orderId) external {
        dc.cancelOrder(orderId);
    }

    function attack(Mode mode_, uint256 targetId_) external {
        mode = mode_;
        targetId = targetId_;
        reentryAttempted = false;
        reentrySucceeded = false;
        delete reentryError;
        dc.withdraw();
    }

    receive() external payable {
        if (msg.sender != address(dc) || reentryAttempted) return;
        reentryAttempted = true;

        bytes memory data;
        uint256 value;
        if (mode == Mode.Withdraw) {
            data = abi.encodeCall(DeliveryContract.withdraw, ());
        } else if (mode == Mode.CreateOrder) {
            data = abi.encodeCall(DeliveryContract.createOrder, (address(0xdead), "ipfs://reentry"));
            value = dc.MIN_ORDER_AMOUNT();
        } else if (mode == Mode.ClaimTimeout) {
            data = abi.encodeCall(DeliveryContract.claimTimeout, (targetId));
        } else {
            data = abi.encodeCall(DeliveryContract.claimDisputeTimeout, (targetId));
        }

        (bool ok, bytes memory err) = address(dc).call{value: value}(data);
        reentrySucceeded = ok;
        reentryError = err;
    }
}
