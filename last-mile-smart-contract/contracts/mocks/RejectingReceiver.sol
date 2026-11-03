// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {DeliveryContract} from "../DeliveryContract.sol";

/// @notice CHI DUNG CHO TEST: buyer la contract tu choi nhan ETH, de kich hoat nhanh
/// `require(ok, "withdraw: that bai")` trong DeliveryContract.withdraw(). KHONG deploy.
contract RejectingReceiver {
    DeliveryContract public immutable dc;

    constructor(DeliveryContract dc_) {
        dc = dc_;
    }

    function createOrder(address seller) external payable returns (uint256) {
        return dc.createOrder{value: msg.value}(seller, "ipfs://rejecting-receiver");
    }

    function cancel(uint256 orderId) external {
        dc.cancelOrder(orderId);
    }

    function withdraw() external {
        dc.withdraw();
    }

    receive() external payable {
        revert("RejectingReceiver: tu choi ETH");
    }
}
