// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @notice Escrow cho PHI VAN CHUYEN chang cuoi, khong phai tien hang.
 *
 * Dong tien: buyer khoa ETH trong createOrder -> khi don hoan tat, toan bo
 * o.amount (da tru platformFee) duoc giai ngan cho SHIPPER, khong phai
 * seller. Seller khong khoa tien, khong nhan tien va khong chiu rui ro tai
 * chinh - vai tro cua seller chi la NGUOI DIEU PHOI logistics (chi dinh
 * shipper cho don hang cua minh). Neu san pham thuc te can thu tien hang
 * (khong chi phi ship) thi seller phai duoc dua vao dong tien nhu mot ben
 * ky quy thu hai (vi du: escrow tach lam hai khoan - amountForSeller va
 * amountForShipper) - day la thay doi kien truc rieng, nam ngoai pham vi
 * "escrow phi dich vu" cua phien ban nay va can duoc quyet dinh o cap san
 * pham truoc khi trien khai.
 *
 * Quyen han quan tri (setPlatformFeeRate, resolveDispute, pause/unpause)
 * nam duoi `owner()` cua Ownable. TRONG MOI TRUONG PRODUCTION, owner() PHAI
 * la mot dia chi da qua Multisig (vi du Gnosis Safe) hoac
 * `TimelockController` cua OpenZeppelin, khong duoc la mot EOA don le - xem
 * scripts/deploy-governance.js. Hop dong nay co tinh khong doc quyen tap
 * trung o cap Solidity (khong hard-code EOA), viec ap timelock/multisig la
 * lua chon trien khai.
 *
 * Rieng tu du lieu: `metadataURI`, `proofHash`, `disputeReason`,
 * `buyerEvidenceHash`, `shipperEvidenceHash` la CAC TRUONG CONG KHAI TREN
 * CHAIN. Chung PHAI la hash/URI tro toi noi dung da ma hoa off-chain
 * (vi du: AES-GCM voi khoa trao doi qua ECDH giua buyer/seller/shipper,
 * luu tren IPFS/Arweave hoac storage rieng), KHONG duoc chua dia chi that,
 * anh that hay chu ky duoi dang van ban ro. On-chain chi giu vai tro la
 * "bang chung cam ket" (commitment) de doi chieu tinh toan ven, khong phai
 * noi luu du lieu ca nhan.
 */
contract DeliveryContract is ReentrancyGuard, Ownable, Pausable {

    uint256 public constant CONFIRMATION_TIMEOUT = 48 hours;
    uint256 public constant DISPUTE_TIMEOUT       = 72 hours;

    /// @notice Muc phi platform toi da co the cau hinh, tinh theo basis points (10_000 = 100%).
    uint256 public constant MAX_PLATFORM_FEE = 500; // 5%

    /// @notice Ty le coc tranh chap tren o.amount, tinh theo basis points. Bi tich thu neu tranh chap vo can cu.
    uint256 public constant DISPUTE_BOND_BPS = 1000; // 10%

    /// @notice Thoi gian toi thieu tu luc mo tranh chap den khi owner duoc phan xu - cua so nop bang chung.
    uint256 public constant EVIDENCE_WINDOW  = 24 hours;
    /// @notice ASSIGNED qua lau ma shipper khong nhan don -> bat ky ai cung huy duoc, tien ve buyer.
    uint256 public constant ACCEPT_TIMEOUT   = 24 hours;
    /// @notice IN_TRANSIT qua lau (tinh tu pickupTime) ma chua markDelivered -> bat ky ai cung huy duoc.
    uint256 public constant DELIVERY_TIMEOUT = 7 days;
    /// @notice Gia tri don toi thieu (wei): dam bao phi (khi rate >= 1 bps) va coc tranh chap khong lam tron ve 0.
    uint256 public constant MIN_ORDER_AMOUNT = 10_000;

    enum OrderStatus {
        CREATED,     // 0
        ASSIGNED,    // 1
        IN_TRANSIT,  // 2
        DELIVERED,   // 3
        CONFIRMED,   // 4 - KHONG BAO GIO duoc gan: confirmDelivery() chuyen thang DELIVERED -> COMPLETED,
                     //     khong dung trang thai trung gian nay. Giu lai slot 4 chi de KHONG lam lech
                     //     chi so cac trang thai phia sau (da duoc dung tren contract Sepolia da deploy).
                     //     Day la mot state khong bao gio reachable - da duoc audit va ghi nhan co tinh.
        COMPLETED,   // 5
        DISPUTED,    // 6
        CANCELLED,   // 7
        SPLIT        // 8 - dispute timeout: khong ai chiu loi, chia doi rui ro
    }

    struct Order {
        uint256     orderId;
        address     buyer;
        address     seller;
        address     shipper;
        uint256     amount;
        uint256     platformFee;
        OrderStatus status;
        uint64      assignedAt;           // Dong goi cung slot voi status - moc cho ACCEPT_TIMEOUT
        string      proofHash;
        string      metadataURI;
        string      disputeReason;
        string      buyerEvidenceHash;    // Bang chung rieng cua buyer
        string      shipperEvidenceHash;  // Bang chung rieng cua shipper
        address     disputeInitiator;     // Ai mo tranh chap (buyer hoac shipper)
        uint256     disputeBond;          // Coc da dat khi mo tranh chap
        uint256     createdAt;
        uint256     pickupTime;
        uint256     deliveredAt;
        uint256     confirmationDeadline;
        uint256     disputeDeadline;
    }

    mapping(uint256 => Order)   public orders;
    mapping(address => uint256) public pendingWithdrawals;
    uint256 private  _orderCounter;

    /// @notice Muc phi platform hien hanh. Chi anh huong don MOI tao sau thoi diem thay doi -
    /// don hang cu giu nguyen platformFee da chot tai createOrder (xem Order.platformFee).
    uint256 public   platformFeeRate = 100; // 1% (basis points)

    event OrderCreated(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amount, uint256 createdAt);
    event ShipperAssigned(uint256 indexed orderId, address indexed shipper);
    event StatusUpdated(uint256 indexed orderId, OrderStatus status, uint256 timestamp);
    event DeliveryMarked(uint256 indexed orderId, address indexed shipper, string proofHash, uint256 deliveredAt);
    event PaymentReleased(uint256 indexed orderId, address indexed shipper, uint256 amount);
    event TimeoutCompleted(uint256 indexed orderId, address indexed shipper, uint256 amount);
    event DisputeRaised(uint256 indexed orderId, address indexed initiator, string reason, uint256 bond, uint256 disputeDeadline);
    event EvidenceSubmitted(uint256 indexed orderId, address indexed submitter, string evidenceHash);
    event DisputeResolved(uint256 indexed orderId, address indexed winner, string decision);
    event DisputeBondSettled(uint256 indexed orderId, address indexed recipient, uint256 amount, bool forfeited);
    event DisputeTimeoutSplit(uint256 indexed orderId, uint256 buyerShare, uint256 shipperShare);
    event PaymentRefunded(uint256 indexed orderId, address indexed buyer, uint256 amount);
    event OrderCancelled(uint256 indexed orderId, string reason);
    event PlatformFeeRateUpdated(uint256 oldRate, uint256 newRate);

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

    /// @notice Tam dung TIEP NHAN don moi (createOrder, assignShipper).
    /// @dev Pause-fairness: KHONG khoa bat ky ham nao ma mot ben can de tu bao ve trong khi co deadline
    /// dang chay (acceptAssignment, markDelivered, confirmDelivery, raiseDispute, submitEvidence) va
    /// KHONG khoa cac loi thoat (claimTimeout, claimDisputeTimeout, cancelOrder, resolveDispute, withdraw).
    /// Neu khoa mot phia trong khi deadline van chay, phia con lai co the doi het han de lay tien.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Vo hieu hoa: neu owner tu bo quyen, khong ai phan xu duoc tranh chap va phi platform
    /// bi ghi co cho address(0).
    function renounceOwnership() public pure override {
        revert("renounceOwnership: bi vo hieu hoa");
    }

    function createOrder(address sellerAddr, string calldata metadataURI)
        external payable nonReentrant whenNotPaused returns (uint256 orderId)
    {
        require(msg.value >= MIN_ORDER_AMOUNT, "createOrder: duoi muc toi thieu");
        require(sellerAddr != address(0), "createOrder: seller khong hop le");
        require(sellerAddr != msg.sender, "createOrder: buyer != seller");

        // Phi duoc CHOT ngay tai thoi diem tao don, khong doi theo platformFeeRate hien hanh luc quyet toan.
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
            assignedAt:           0,
            proofHash:            "",
            metadataURI:          metadataURI,
            disputeReason:        "",
            buyerEvidenceHash:    "",
            shipperEvidenceHash:  "",
            disputeInitiator:     address(0),
            disputeBond:          0,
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
        external whenNotPaused orderExists(orderId) onlySeller(orderId) inStatus(orderId, OrderStatus.CREATED)
    {
        require(shipperAddr != address(0),            "assignShipper: khong hop le");
        require(shipperAddr != orders[orderId].buyer, "assignShipper: shipper != buyer");
        orders[orderId].shipper    = shipperAddr;
        orders[orderId].status     = OrderStatus.ASSIGNED;
        orders[orderId].assignedAt = uint64(block.timestamp);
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
        orders[orderId].confirmationDeadline = ts + CONFIRMATION_TIMEOUT;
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

    /// @notice Loi thoat cho don chua giao: tien (o.amount) LUON hoan ve buyer, phi platform khong hoan.
    ///   CREATED    - buyer hoac seller huy bat ky luc nao.
    ///   ASSIGNED   - bat ky ai, sau ACCEPT_TIMEOUT tinh tu assignedAt (shipper khong nhan don).
    ///   IN_TRANSIT - bat ky ai, sau DELIVERY_TIMEOUT tinh tu pickupTime (shipper khong giao).
    function cancelOrder(uint256 orderId) external orderExists(orderId) {
        Order storage o = orders[orderId];
        OrderStatus s = o.status;
        if (s == OrderStatus.CREATED) {
            require(msg.sender == o.buyer || msg.sender == o.seller, "cancelOrder: chi buyer/seller");
        } else if (s == OrderStatus.ASSIGNED) {
            require(block.timestamp > o.assignedAt + ACCEPT_TIMEOUT, "cancelOrder: chua het 24h nhan don");
        } else if (s == OrderStatus.IN_TRANSIT) {
            require(block.timestamp > o.pickupTime + DELIVERY_TIMEOUT, "cancelOrder: chua het 7 ngay giao hang");
        } else {
            revert("Order: sai trang thai");
        }

        o.status = OrderStatus.CANCELLED;
        pendingWithdrawals[o.buyer] += o.amount;
        emit PaymentRefunded(orderId, o.buyer, o.amount);
        emit OrderCancelled(orderId, "Huy don chua giao: hoan tien buyer");
        emit StatusUpdated(orderId, OrderStatus.CANCELLED, block.timestamp);
    }

    /// @notice Mo tranh chap. Ca buyer LAN shipper co the goi (khong con doc quyen cua buyer).
    /// Nguoi mo PHAI dat coc dung `disputeBond(orderId)` wei - coc nay se bi tich thu cho phia
    /// con lai neu resolveDispute ket luan tranh chap la vo can cu, hoac duoc hoan lai neu:
    ///   (a) nguoi mo tranh chap thang, hoac
    ///   (b) admin khong xu ly kip va claimDisputeTimeout duoc kich hoat (khong ai bi quy loi).
    function raiseDispute(uint256 orderId, string calldata reason)
        external payable orderExists(orderId) inStatus(orderId, OrderStatus.DELIVERED)
    {
        Order storage o = orders[orderId];
        require(msg.sender == o.buyer || msg.sender == o.shipper, "raiseDispute: chi buyer/shipper");
        require(block.timestamp <= o.confirmationDeadline, "raiseDispute: het han 48h");
        require(bytes(reason).length > 0, "raiseDispute: ly do trong");

        uint256 requiredBond = disputeBond(orderId);
        require(msg.value == requiredBond, "raiseDispute: sai muc coc");

        uint256 ts = block.timestamp;
        o.status           = OrderStatus.DISPUTED;
        o.disputeReason     = reason;
        o.disputeInitiator = msg.sender;
        o.disputeBond       = msg.value;
        o.disputeDeadline   = ts + DISPUTE_TIMEOUT;
        emit DisputeRaised(orderId, msg.sender, reason, msg.value, o.disputeDeadline);
        emit StatusUpdated(orderId, OrderStatus.DISPUTED, ts);
    }

    /// @notice Coc bat buoc (wei) de mo tranh chap cho don hang - DISPUTE_BOND_BPS tren o.amount.
    function disputeBond(uint256 orderId) public view orderExists(orderId) returns (uint256) {
        return (orders[orderId].amount * DISPUTE_BOND_BPS) / 10_000;
    }

    // Buyer va Shipper nop bang chung RIENG BIET, den het disputeDeadline
    function submitEvidence(uint256 orderId, string calldata evidenceHash)
        external orderExists(orderId) inStatus(orderId, OrderStatus.DISPUTED)
    {
        Order storage o = orders[orderId];
        require(
            msg.sender == o.buyer || msg.sender == o.shipper,
            "submitEvidence: chi buyer/shipper"
        );
        require(bytes(evidenceHash).length > 0, "submitEvidence: hash trong");
        require(block.timestamp <= o.disputeDeadline, "submitEvidence: het han 72h");

        if (msg.sender == o.buyer) {
            o.buyerEvidenceHash = evidenceHash;
        } else {
            o.shipperEvidenceHash = evidenceHash;
        }
        emit EvidenceSubmitted(orderId, msg.sender, evidenceHash);
    }

    /// @notice Phan xu tranh chap. onlyOwner - TRONG PRODUCTION owner() phai la Multisig/Timelock
    /// (xem NatSpec dau file va scripts/deploy-governance.js) de tranh mot EOA don le vua dat phi
    /// vua phan xu, gay xung dot loi ich.
    /// Chi phan xu duoc trong [mo tranh chap + EVIDENCE_WINDOW, disputeDeadline]: hai ben luon co it
    /// nhat 24h nop bang chung; sau disputeDeadline chi con claimDisputeTimeout (khong chong lan).
    function resolveDispute(uint256 orderId, bool favorBuyer)
        external onlyOwner nonReentrant orderExists(orderId) inStatus(orderId, OrderStatus.DISPUTED)
    {
        Order storage o = orders[orderId];
        uint256 deadline = o.disputeDeadline;
        require(
            block.timestamp >= deadline - DISPUTE_TIMEOUT + EVIDENCE_WINDOW,
            "resolveDispute: chua het 24h nop bang chung"
        );
        require(block.timestamp <= deadline, "resolveDispute: qua 72h, dung claimDisputeTimeout");
        address winner;
        if (favorBuyer) {
            o.status = OrderStatus.CANCELLED;
            winner = o.buyer;
            pendingWithdrawals[o.buyer] += o.amount;
            emit PaymentRefunded(orderId, o.buyer, o.amount);
            emit DisputeResolved(orderId, o.buyer, "REFUND");
            emit OrderCancelled(orderId, "Admin: hoan tien buyer");
        } else {
            o.status = OrderStatus.COMPLETED;
            winner = o.shipper;
            pendingWithdrawals[o.shipper] += o.amount;
            emit PaymentReleased(orderId, o.shipper, o.amount);
            emit DisputeResolved(orderId, o.shipper, "RELEASE");
        }

        // Coc: neu nguoi mo tranh chap thang (phan xu trung voi phia ho dung dau) thi duoc hoan coc.
        // Neu nguoi mo tranh chap thua (tranh chap vo can cu) thi coc bi tich thu cho phia thang.
        bool initiatorWon = (o.disputeInitiator == winner);
        address bondRecipient = initiatorWon ? o.disputeInitiator : winner;
        pendingWithdrawals[bondRecipient] += o.disputeBond;
        emit DisputeBondSettled(orderId, bondRecipient, o.disputeBond, !initiatorWon);

        emit StatusUpdated(orderId, o.status, block.timestamp);
    }

    /// @notice Admin khong xu ly kip trong DISPUTE_TIMEOUT: khong ai bi quy loi nen o.amount duoc
    /// CHIA DOI giua buyer va shipper thay vi hoan toan bo cho buyer. Coc luon duoc hoan lai cho
    /// nguoi da mo tranh chap vi khong co ket luan ve loi.
    function claimDisputeTimeout(uint256 orderId)
        external nonReentrant orderExists(orderId) inStatus(orderId, OrderStatus.DISPUTED)
    {
        require(block.timestamp > orders[orderId].disputeDeadline, "claimDisputeTimeout: chua het 72h");
        Order storage o = orders[orderId];
        o.status = OrderStatus.SPLIT;

        uint256 shipperShare = o.amount / 2;
        uint256 buyerShare   = o.amount - shipperShare; // giu phan du (lam tron) cho buyer
        pendingWithdrawals[o.buyer]   += buyerShare;
        pendingWithdrawals[o.shipper] += shipperShare;
        pendingWithdrawals[o.disputeInitiator] += o.disputeBond;

        emit DisputeTimeoutSplit(orderId, buyerShare, shipperShare);
        emit DisputeBondSettled(orderId, o.disputeInitiator, o.disputeBond, false);
        emit OrderCancelled(orderId, "Dispute timeout: chia doi rui ro buyer/shipper");
        emit StatusUpdated(orderId, OrderStatus.SPLIT, block.timestamp);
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
        require(newRate <= MAX_PLATFORM_FEE, "setPlatformFeeRate: vuot MAX_PLATFORM_FEE");
        emit PlatformFeeRateUpdated(platformFeeRate, newRate);
        platformFeeRate = newRate;
    }

    receive() external payable { revert("Dung createOrder de gui ETH"); }
}
