// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract DeliveryContract is ReentrancyGuard, Ownable {

    uint256 public constant CONFIRMATION_WINDOW = 48 hours;
    uint256 public constant DISPUTE_WINDOW      = 72 hours;

    enum OrderStatus {
        CREATED,     // 0
        ASSIGNED,    // 1
        IN_TRANSIT,  // 2
        DELIVERED,   // 3
        CONFIRMED,   // 4
        COMPLETED,   // 5
        DISPUTED,    // 6
        CANCELLED    // 7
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
        string      buyerEvidenceHash;    // Bang chung rieng cua buyer
        string      shipperEvidenceHash;  // Bang chung rieng cua shipper
        uint256     createdAt;
        uint256     pickupTime;
        uint256     deliveredAt;
        uint256     confirmationDeadline;
        uint256     disputeDeadline;
    }

    mapping(uint256 => Order)   public orders;
    mapping(address => uint256) public pendingWithdrawals;
    uint256 private  _orderCounter;
    uint256 public   platformFeeRate = 100; // 1% (basis points)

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

    modifier orderExists(uint256 orderId) {
        require(orders[orderId].buyer != address(0), "Order: khong ton tai");
        _;
    }
    modifier onlyBuyer(uint256 orderId) {
        require(msg.sender == orders[orderId].buyer, "Order: chi buyer");
        _;
    }
    modifier onlySeller(uint256 orderId) {
        require(msg.sender == orders[orderId].seller, "Order: chi seller");
        _;
    }
    modifier onlyShipper(uint256 orderId) {
        require(msg.sender == orders[orderId].shipper, "Order: chi shipper");
        _;
    }
    modifier inStatus(uint256 orderId, OrderStatus expected) {
        require(orders[orderId].status == expected, "Order: sai trang thai");
        _;
    }

    constructor() Ownable(msg.sender) {}

    function createOrder(address sellerAddr, string calldata metadataURI)
        external payable nonReentrant returns (uint256 orderId)
    {
        require(msg.value > 0,            "createOrder: phai gui ETH");
        require(sellerAddr != address(0), "createOrder: seller khong hop le");
        require(sellerAddr != msg.sender, "createOrder: buyer != seller");

        uint256 fee = (msg.value * platformFeeRate) / 10_000;
        _orderCounter++;
        orderId = _orderCounter;

        orders[orderId] = Order({
            orderId:              orderId,
            buyer:                msg.sender,
            seller:               sellerAddr,
            shipper:              address(0),
            amount:               msg.value - fee,
            platformFee:          fee,
            status:               OrderStatus.CREATED,
            proofHash:            "",
            metadataURI:          metadataURI,
            disputeReason:        "",
            buyerEvidenceHash:    "",
            shipperEvidenceHash:  "",
            createdAt:            block.timestamp,
            pickupTime:           0,
            deliveredAt:          0,
            confirmationDeadline: 0,
            disputeDeadline:      0
        });

        pendingWithdrawals[owner()] += fee;
        emit OrderCreated(orderId, msg.sender, sellerAddr, msg.value, block.timestamp);
    }

    function assignShipper(uint256 orderId, address shipperAddr)
        external orderExists(orderId) onlySeller(orderId) inStatus(orderId, OrderStatus.CREATED)
    {
        require(shipperAddr != address(0),            "assignShipper: khong hop le");
        require(shipperAddr != orders[orderId].buyer, "assignShipper: shipper != buyer");
        orders[orderId].shipper = shipperAddr;
        orders[orderId].status  = OrderStatus.ASSIGNED;
        emit ShipperAssigned(orderId, shipperAddr);
        emit StatusUpdated(orderId, OrderStatus.ASSIGNED, block.timestamp);
    }

    function acceptAssignment(uint256 orderId)
        external orderExists(orderId) onlyShipper(orderId) inStatus(orderId, OrderStatus.ASSIGNED)
    {
        orders[orderId].status     = OrderStatus.IN_TRANSIT;
        orders[orderId].pickupTime = block.timestamp;
        emit StatusUpdated(orderId, OrderStatus.IN_TRANSIT, block.timestamp);
    }

    function markDelivered(uint256 orderId, string calldata proofHash)
        external orderExists(orderId) onlyShipper(orderId) inStatus(orderId, OrderStatus.IN_TRANSIT)
    {
        require(bytes(proofHash).length > 0, "markDelivered: proofHash trong");
        uint256 ts = block.timestamp;
        orders[orderId].status               = OrderStatus.DELIVERED;
        orders[orderId].proofHash            = proofHash;
        orders[orderId].deliveredAt          = ts;
        orders[orderId].confirmationDeadline = ts + CONFIRMATION_WINDOW;
        emit DeliveryMarked(orderId, msg.sender, proofHash, ts);
        emit StatusUpdated(orderId, OrderStatus.DELIVERED, ts);
    }

    function confirmDelivery(uint256 orderId)
        external orderExists(orderId) onlyBuyer(orderId) inStatus(orderId, OrderStatus.DELIVERED)
    {
        require(block.timestamp <= orders[orderId].confirmationDeadline, "confirmDelivery: het han 48h");
        Order storage o = orders[orderId];
        o.status = OrderStatus.COMPLETED;
        pendingWithdrawals[o.shipper] += o.amount;
        emit PaymentReleased(orderId, o.shipper, o.amount);
        emit StatusUpdated(orderId, OrderStatus.COMPLETED, block.timestamp);
    }

    function claimTimeout(uint256 orderId)
        external nonReentrant orderExists(orderId) inStatus(orderId, OrderStatus.DELIVERED)
    {
        require(block.timestamp > orders[orderId].confirmationDeadline, "claimTimeout: chua het 48h");
        Order storage o = orders[orderId];
        o.status = OrderStatus.COMPLETED;
        pendingWithdrawals[o.shipper] += o.amount;
        emit TimeoutCompleted(orderId, o.shipper, o.amount);
        emit StatusUpdated(orderId, OrderStatus.COMPLETED, block.timestamp);
    }

    function raiseDispute(uint256 orderId, string calldata reason)
        external orderExists(orderId) onlyBuyer(orderId) inStatus(orderId, OrderStatus.DELIVERED)
    {
        require(block.timestamp <= orders[orderId].confirmationDeadline, "raiseDispute: het han 48h");
        require(bytes(reason).length > 0, "raiseDispute: ly do trong");
        uint256 ts = block.timestamp;
        orders[orderId].status          = OrderStatus.DISPUTED;
        orders[orderId].disputeReason   = reason;
        orders[orderId].disputeDeadline = ts + DISPUTE_WINDOW;
        emit DisputeRaised(orderId, msg.sender, reason, ts + DISPUTE_WINDOW);
        emit StatusUpdated(orderId, OrderStatus.DISPUTED, ts);
    }

    // Buyer va Shipper nop bang chung RIENG BIET
    function submitEvidence(uint256 orderId, string calldata evidenceHash)
        external orderExists(orderId) inStatus(orderId, OrderStatus.DISPUTED)
    {
        Order storage o = orders[orderId];
        require(
            msg.sender == o.buyer || msg.sender == o.shipper,
            "submitEvidence: chi buyer/shipper"
        );
        require(bytes(evidenceHash).length > 0, "submitEvidence: hash trong");

        if (msg.sender == o.buyer) {
            o.buyerEvidenceHash = evidenceHash;
        } else {
            o.shipperEvidenceHash = evidenceHash;
        }
        emit EvidenceSubmitted(orderId, msg.sender, evidenceHash);
    }

    function resolveDispute(uint256 orderId, bool favorBuyer)
        external onlyOwner nonReentrant orderExists(orderId) inStatus(orderId, OrderStatus.DISPUTED)
    {
        Order storage o = orders[orderId];
        if (favorBuyer) {
            o.status = OrderStatus.CANCELLED;
            pendingWithdrawals[o.buyer] += o.amount;
            emit PaymentRefunded(orderId, o.buyer, o.amount);
            emit DisputeResolved(orderId, o.buyer, "REFUND");
            emit OrderCancelled(orderId, "Admin: hoan tien buyer");
        } else {
            o.status = OrderStatus.COMPLETED;
            pendingWithdrawals[o.shipper] += o.amount;
            emit PaymentReleased(orderId, o.shipper, o.amount);
            emit DisputeResolved(orderId, o.shipper, "RELEASE");
        }
        emit StatusUpdated(orderId, o.status, block.timestamp);
    }

    function claimDisputeTimeout(uint256 orderId)
        external nonReentrant orderExists(orderId) inStatus(orderId, OrderStatus.DISPUTED)
    {
        require(block.timestamp > orders[orderId].disputeDeadline, "claimDisputeTimeout: chua het 72h");
        Order storage o = orders[orderId];
        o.status = OrderStatus.CANCELLED;
        pendingWithdrawals[o.buyer] += o.amount;
        emit PaymentRefunded(orderId, o.buyer, o.amount);
        emit OrderCancelled(orderId, "Dispute timeout: hoan tien buyer");
        emit StatusUpdated(orderId, OrderStatus.CANCELLED, block.timestamp);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "withdraw: khong co tien");
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "withdraw: that bai");
    }

    function getOrder(uint256 orderId) external view orderExists(orderId) returns (Order memory) {
        return orders[orderId];
    }
    function getOrderStatus(uint256 orderId) external view orderExists(orderId) returns (OrderStatus) {
        return orders[orderId].status;
    }
    function canClaimTimeout(uint256 orderId) external view orderExists(orderId) returns (bool) {
        Order memory o = orders[orderId];
        return o.status == OrderStatus.DELIVERED && block.timestamp > o.confirmationDeadline;
    }
    function canClaimDisputeTimeout(uint256 orderId) external view orderExists(orderId) returns (bool) {
        Order memory o = orders[orderId];
        return o.status == OrderStatus.DISPUTED && block.timestamp > o.disputeDeadline;
    }
    function totalOrders() external view returns (uint256) { return _orderCounter; }
    function setPlatformFeeRate(uint256 newRate) external onlyOwner {
        require(newRate <= 500, "max 5%");
        platformFeeRate = newRate;
    }
    receive() external payable { revert("Dung createOrder de gui ETH"); }
}
