// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * UNOPTIMIZED BASELINE of DeliveryContract.
 *
 * Functionally identical to contracts/DeliveryContract.sol, but written with the
 * common gas anti-patterns that a first-pass implementation typically has:
 *   1. `string memory` parameters instead of `string calldata` (extra calldata->memory copy).
 *   2. Reading the WHOLE Order struct into memory and writing it ALL back
 *      (`Order memory o = orders[id]; ...; orders[id] = o;`) so every field is
 *      re-stored on each mutation instead of touching only the changed slots.
 *   3. Repeated `orders[id].x` mapping lookups in the require checks.
 *
 * Same signatures & behaviour => the exact same test lifecycle runs against it,
 * so per-function gas is directly comparable to the optimized contract.
 */
contract DeliveryContractBaseline is ReentrancyGuard, Ownable {

    uint256 public constant CONFIRMATION_WINDOW = 48 hours;
    uint256 public constant DISPUTE_WINDOW      = 72 hours;

    enum OrderStatus {
        CREATED, ASSIGNED, IN_TRANSIT, DELIVERED, COMPLETED, DISPUTED, CANCELLED
    }

    struct Order {
        uint256     orderId;
        address     buyer;
        address     seller;
        address     shipper;
        uint256     amount;
        uint256     platformFee;
        OrderStatus status;
        string      proofHash;
        string      metadataURI;
        string      disputeReason;
        string      buyerEvidenceHash;
        string      shipperEvidenceHash;
        uint256     createdAt;
        uint256     pickupTime;
        uint256     deliveredAt;
        uint256     confirmationDeadline;
        uint256     disputeDeadline;
    }

    mapping(uint256 => Order)   public orders;
    mapping(address => uint256) public pendingWithdrawals;
    uint256 private  _orderCounter;
    uint256 public   platformFeeRate = 100;

    event OrderCreated(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amount, uint256 createdAt);
    event ShipperAssigned(uint256 indexed orderId, address indexed shipper);
    event StatusUpdated(uint256 indexed orderId, OrderStatus status, uint256 timestamp);
    event DeliveryMarked(uint256 indexed orderId, address indexed shipper, string proofHash, uint256 deliveredAt);
    event PaymentReleased(uint256 indexed orderId, address indexed shipper, uint256 amount);
    event TimeoutCompleted(uint256 indexed orderId, address indexed shipper, uint256 amount);
    event DisputeRaised(uint256 indexed orderId, address indexed buyer, string reason, uint256 disputeDeadline);
    event EvidenceSubmitted(uint256 indexed orderId, address indexed submitter, string evidenceHash);
    event DisputeResolved(uint256 indexed orderId, address indexed winner, string decision);
    event PaymentRefunded(uint256 indexed orderId, address indexed buyer, uint256 amount);
    event OrderCancelled(uint256 indexed orderId, string reason);

    constructor() Ownable(msg.sender) {}

    // --- naive: string memory, full struct build is unavoidable on create ---
    function createOrder(address sellerAddr, string memory metadataURI)
        external payable nonReentrant returns (uint256 orderId)
    {
        require(msg.value > 0,            "createOrder: ETH required");
        require(sellerAddr != address(0), "createOrder: invalid seller");
        require(sellerAddr != msg.sender, "createOrder: buyer != seller");

        uint256 fee = (msg.value * platformFeeRate) / 10_000;
        _orderCounter++;
        orderId = _orderCounter;

        Order memory o;
        o.orderId     = orderId;
        o.buyer       = msg.sender;
        o.seller      = sellerAddr;
        o.shipper     = address(0);
        o.amount      = msg.value - fee;
        o.platformFee = fee;
        o.status      = OrderStatus.CREATED;
        o.metadataURI = metadataURI;
        o.createdAt   = block.timestamp;
        orders[orderId] = o; // full write-back

        pendingWithdrawals[owner()] += fee;
        emit OrderCreated(orderId, msg.sender, sellerAddr, msg.value, block.timestamp);
    }

    function assignShipper(uint256 orderId, address shipperAddr) external {
        require(orders[orderId].buyer != address(0),       "Order: does not exist");
        require(msg.sender == orders[orderId].seller,      "Order: seller only");
        require(orders[orderId].status == OrderStatus.CREATED, "Order: invalid status");
        require(shipperAddr != address(0),                 "assignShipper: invalid address");
        require(shipperAddr != orders[orderId].buyer,      "assignShipper: shipper != buyer");

        Order memory o = orders[orderId];   // full copy
        o.shipper = shipperAddr;
        o.status  = OrderStatus.ASSIGNED;
        orders[orderId] = o;                // full write-back

        emit ShipperAssigned(orderId, shipperAddr);
        emit StatusUpdated(orderId, OrderStatus.ASSIGNED, block.timestamp);
    }

    function acceptAssignment(uint256 orderId) external {
        require(orders[orderId].buyer != address(0),        "Order: does not exist");
        require(msg.sender == orders[orderId].shipper,      "Order: shipper only");
        require(orders[orderId].status == OrderStatus.ASSIGNED, "Order: invalid status");

        Order memory o = orders[orderId];
        o.status     = OrderStatus.IN_TRANSIT;
        o.pickupTime = block.timestamp;
        orders[orderId] = o;

        emit StatusUpdated(orderId, OrderStatus.IN_TRANSIT, block.timestamp);
    }

    function markDelivered(uint256 orderId, string memory proofHash) external {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(msg.sender == orders[orderId].shipper,       "Order: shipper only");
        require(orders[orderId].status == OrderStatus.IN_TRANSIT, "Order: invalid status");
        require(bytes(proofHash).length > 0, "markDelivered: empty proofHash");

        uint256 ts = block.timestamp;
        Order memory o = orders[orderId];
        o.status               = OrderStatus.DELIVERED;
        o.proofHash            = proofHash;
        o.deliveredAt          = ts;
        o.confirmationDeadline = ts + CONFIRMATION_WINDOW;
        orders[orderId] = o;

        emit DeliveryMarked(orderId, msg.sender, proofHash, ts);
        emit StatusUpdated(orderId, OrderStatus.DELIVERED, ts);
    }

    function confirmDelivery(uint256 orderId) external {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(msg.sender == orders[orderId].buyer,         "Order: buyer only");
        require(orders[orderId].status == OrderStatus.DELIVERED, "Order: invalid status");
        require(block.timestamp <= orders[orderId].confirmationDeadline, "confirmDelivery: 48h window expired");

        Order memory o = orders[orderId];
        o.status = OrderStatus.COMPLETED;
        orders[orderId] = o;
        pendingWithdrawals[o.shipper] += o.amount;

        emit PaymentReleased(orderId, o.shipper, o.amount);
        emit StatusUpdated(orderId, OrderStatus.COMPLETED, block.timestamp);
    }

    function claimTimeout(uint256 orderId) external nonReentrant {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(orders[orderId].status == OrderStatus.DELIVERED, "Order: invalid status");
        require(block.timestamp > orders[orderId].confirmationDeadline, "claimTimeout: 48h window not elapsed");

        Order memory o = orders[orderId];
        o.status = OrderStatus.COMPLETED;
        orders[orderId] = o;
        pendingWithdrawals[o.shipper] += o.amount;

        emit TimeoutCompleted(orderId, o.shipper, o.amount);
        emit StatusUpdated(orderId, OrderStatus.COMPLETED, block.timestamp);
    }

    function raiseDispute(uint256 orderId, string memory reason) external {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(msg.sender == orders[orderId].buyer,         "Order: buyer only");
        require(orders[orderId].status == OrderStatus.DELIVERED, "Order: invalid status");
        require(block.timestamp <= orders[orderId].confirmationDeadline, "raiseDispute: 48h window expired");
        require(bytes(reason).length > 0, "raiseDispute: empty reason");

        uint256 ts = block.timestamp;
        Order memory o = orders[orderId];
        o.status          = OrderStatus.DISPUTED;
        o.disputeReason   = reason;
        o.disputeDeadline = ts + DISPUTE_WINDOW;
        orders[orderId] = o;

        emit DisputeRaised(orderId, msg.sender, reason, ts + DISPUTE_WINDOW);
        emit StatusUpdated(orderId, OrderStatus.DISPUTED, ts);
    }

    function submitEvidence(uint256 orderId, string memory evidenceHash) external {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(orders[orderId].status == OrderStatus.DISPUTED, "Order: invalid status");

        Order memory o = orders[orderId];
        require(
            msg.sender == o.buyer || msg.sender == o.shipper,
            "submitEvidence: buyer/shipper only"
        );
        require(bytes(evidenceHash).length > 0, "submitEvidence: empty hash");

        if (msg.sender == o.buyer) {
            o.buyerEvidenceHash = evidenceHash;
        } else {
            o.shipperEvidenceHash = evidenceHash;
        }
        orders[orderId] = o;

        emit EvidenceSubmitted(orderId, msg.sender, evidenceHash);
    }

    function resolveDispute(uint256 orderId, bool favorBuyer) external onlyOwner nonReentrant {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(orders[orderId].status == OrderStatus.DISPUTED, "Order: invalid status");

        Order memory o = orders[orderId];
        if (favorBuyer) {
            o.status = OrderStatus.CANCELLED;
            orders[orderId] = o;
            pendingWithdrawals[o.buyer] += o.amount;
            emit PaymentRefunded(orderId, o.buyer, o.amount);
            emit DisputeResolved(orderId, o.buyer, "REFUND");
            emit OrderCancelled(orderId, "Admin: refund to buyer");
        } else {
            o.status = OrderStatus.COMPLETED;
            orders[orderId] = o;
            pendingWithdrawals[o.shipper] += o.amount;
            emit PaymentReleased(orderId, o.shipper, o.amount);
            emit DisputeResolved(orderId, o.shipper, "RELEASE");
        }
        emit StatusUpdated(orderId, orders[orderId].status, block.timestamp);
    }

    function claimDisputeTimeout(uint256 orderId) external nonReentrant {
        require(orders[orderId].buyer != address(0),         "Order: does not exist");
        require(orders[orderId].status == OrderStatus.DISPUTED, "Order: invalid status");
        require(block.timestamp > orders[orderId].disputeDeadline, "claimDisputeTimeout: 72h window not elapsed");

        Order memory o = orders[orderId];
        o.status = OrderStatus.CANCELLED;
        orders[orderId] = o;
        pendingWithdrawals[o.buyer] += o.amount;

        emit PaymentRefunded(orderId, o.buyer, o.amount);
        emit OrderCancelled(orderId, "Dispute timeout: refund to buyer");
        emit StatusUpdated(orderId, OrderStatus.CANCELLED, block.timestamp);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "withdraw: no funds");
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "withdraw: transfer failed");
    }

    function getOrder(uint256 orderId) external view returns (Order memory) {
        require(orders[orderId].buyer != address(0), "Order: does not exist");
        return orders[orderId];
    }
    function getOrderStatus(uint256 orderId) external view returns (OrderStatus) {
        require(orders[orderId].buyer != address(0), "Order: does not exist");
        return orders[orderId].status;
    }
    function canClaimTimeout(uint256 orderId) external view returns (bool) {
        require(orders[orderId].buyer != address(0), "Order: does not exist");
        Order memory o = orders[orderId];
        return o.status == OrderStatus.DELIVERED && block.timestamp > o.confirmationDeadline;
    }
    function canClaimDisputeTimeout(uint256 orderId) external view returns (bool) {
        require(orders[orderId].buyer != address(0), "Order: does not exist");
        Order memory o = orders[orderId];
        return o.status == OrderStatus.DISPUTED && block.timestamp > o.disputeDeadline;
    }
    function totalOrders() external view returns (uint256) { return _orderCounter; }
    function setPlatformFeeRate(uint256 newRate) external onlyOwner {
        require(newRate <= 500, "max 5%");
        platformFeeRate = newRate;
    }
    receive() external payable { revert("Use createOrder to send ETH"); }
}
