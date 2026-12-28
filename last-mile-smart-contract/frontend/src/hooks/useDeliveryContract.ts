import { useCallback, useEffect, useRef, useState } from 'react'
import { L } from '../lib/i18n'
import { orderCode } from '../lib/format'
import {
  createPublicClient,
  createWalletClient,
  custom,
  formatEther,
  http,
  parseEther,
  type WalletClient,
} from 'viem'

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
      on?: (event: string, listener: (...args: unknown[]) => void) => void
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
    }
  }
}

export const localChain = {
  id: 31337,
  name: 'Hardhat Local',
  nativeCurrency: {
    name: 'Ether',
    symbol: 'ETH',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ['http://127.0.0.1:8545'],
    },
  },
} as const

export const sepoliaChain = {
  id: 11155111,
  name: 'Sepolia',
  nativeCurrency: {
    name: 'Sepolia Ether',
    symbol: 'ETH',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [import.meta.env.VITE_SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com'],
    },
  },
} as const

// Mac dinh chay Hardhat local; dat VITE_NETWORK=sepolia de dung ban v1.1 da deploy va verify tren Sepolia.
const useSepolia = import.meta.env.VITE_NETWORK === 'sepolia'

export const activeChain = useSepolia ? sepoliaChain : localChain

export const LOCAL_CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3' as const
export const SEPOLIA_V11_CONTRACT_ADDRESS = '0x3188d803430fE73ed04cF4127FC9452F7Ae8E9B7' as const

export const contractAddress = useSepolia ? SEPOLIA_V11_CONTRACT_ADDRESS : LOCAL_CONTRACT_ADDRESS

export const OrderStatus = {
  CREATED: 0,
  ASSIGNED: 1,
  IN_TRANSIT: 2,
  DELIVERED: 3,
  CONFIRMED: 4,
  COMPLETED: 5,
  DISPUTED: 6,
  CANCELLED: 7,
  SPLIT: 8,
} as const

// Hang so thoi gian khop voi DeliveryContract.sol (chi doc de hien thi han chot, khong anh huong contract).
export const CONFIRMATION_TIMEOUT = 48n * 3600n
export const DISPUTE_TIMEOUT = 72n * 3600n
export const EVIDENCE_WINDOW = 24n * 3600n
export const ACCEPT_TIMEOUT = 24n * 3600n
export const DELIVERY_TIMEOUT = 7n * 24n * 3600n

export const deliveryAbi = [
  {
    type: 'function',
    stateMutability: 'payable',
    name: 'createOrder',
    inputs: [
      { name: 'sellerAddr', type: 'address' },
      { name: 'metadataURI', type: 'string' },
    ],
    outputs: [{ name: 'orderId', type: 'uint256' }],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'assignShipper',
    inputs: [
      { name: 'orderId', type: 'uint256' },
      { name: 'shipperAddr', type: 'address' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'acceptAssignment',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'markDelivered',
    inputs: [
      { name: 'orderId', type: 'uint256' },
      { name: 'proofHash', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'confirmDelivery',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'claimTimeout',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'cancelOrder',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'payable',
    name: 'raiseDispute',
    inputs: [
      { name: 'orderId', type: 'uint256' },
      { name: 'reason', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'disputeBond',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'paused',
    inputs: [],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'submitEvidence',
    inputs: [
      { name: 'orderId', type: 'uint256' },
      { name: 'evidenceHash', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'resolveDispute',
    inputs: [
      { name: 'orderId', type: 'uint256' },
      { name: 'favorBuyer', type: 'bool' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'claimDisputeTimeout',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'nonpayable',
    name: 'withdraw',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'owner',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'totalOrders',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'platformFeeRate',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'pendingWithdrawals',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    stateMutability: 'view',
    name: 'getOrder',
    inputs: [{ name: 'orderId', type: 'uint256' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'orderId', type: 'uint256' },
          { name: 'buyer', type: 'address' },
          { name: 'seller', type: 'address' },
          { name: 'shipper', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'platformFee', type: 'uint256' },
          { name: 'status', type: 'uint8' },
          { name: 'assignedAt', type: 'uint64' },
          { name: 'proofHash', type: 'string' },
          { name: 'metadataURI', type: 'string' },
          { name: 'disputeReason', type: 'string' },
          { name: 'buyerEvidenceHash', type: 'string' },
          { name: 'shipperEvidenceHash', type: 'string' },
          { name: 'disputeInitiator', type: 'address' },
          { name: 'disputeBond', type: 'uint256' },
          { name: 'createdAt', type: 'uint256' },
          { name: 'pickupTime', type: 'uint256' },
          { name: 'deliveredAt', type: 'uint256' },
          { name: 'confirmationDeadline', type: 'uint256' },
          { name: 'disputeDeadline', type: 'uint256' },
        ],
      },
    ],
  },
] as const

export type OrderDetails = {
  orderId: bigint
  buyer: `0x${string}`
  seller: `0x${string}`
  shipper: `0x${string}`
  amount: bigint
  platformFee: bigint
  status: number
  assignedAt: bigint
  proofHash: string
  metadataURI: string
  disputeReason: string
  buyerEvidenceHash: string
  shipperEvidenceHash: string
  disputeInitiator: `0x${string}`
  disputeBond: bigint
  createdAt: bigint
  pickupTime: bigint
  deliveredAt: bigint
  confirmationDeadline: bigint
  disputeDeadline: bigint
}

export type DeliveryHook = ReturnType<typeof useDeliveryContract>

export type TxNotice = {
  kind: 'info' | 'success' | 'error'
  message: string
}

export const publicClient = createPublicClient({
  chain: activeChain,
  transport: http(activeChain.rpcUrls.default.http[0]),
})

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

function mapOrder(result: unknown): OrderDetails {
  const order = result as OrderDetails
  return {
    orderId: order.orderId,
    buyer: order.buyer,
    seller: order.seller,
    shipper: order.shipper,
    amount: order.amount,
    platformFee: order.platformFee,
    status: Number(order.status),
    assignedAt: order.assignedAt,
    proofHash: order.proofHash,
    metadataURI: order.metadataURI,
    disputeReason: order.disputeReason,
    buyerEvidenceHash: order.buyerEvidenceHash,
    shipperEvidenceHash: order.shipperEvidenceHash,
    disputeInitiator: order.disputeInitiator,
    disputeBond: order.disputeBond,
    createdAt: order.createdAt,
    pickupTime: order.pickupTime,
    deliveredAt: order.deliveredAt,
    confirmationDeadline: order.confirmationDeadline,
    disputeDeadline: order.disputeDeadline,
  }
}

export function isZeroAddress(value: string) {
  return !value || value.toLowerCase() === ZERO_ADDRESS
}

export function sameAddress(a: string, b: string) {
  return Boolean(a && b) && a.toLowerCase() === b.toLowerCase()
}

/**
 * Tinh trang du lieu doc tu hop dong:
 * - loading: chua doc xong lan dau; - unavailable: chua lan nao doc duoc;
 * - ready: vua dong bo; - stale: tung doc duoc nhung hien mat ket noi (du lieu cu).
 */
export type DataStatus = 'loading' | 'ready' | 'stale' | 'unavailable'

export type ConnectError = { kind: 'noWallet' | 'rejected' | 'other'; detail: string }

// Lay thong diep revert ngan gon (vd "Order: chi buyer") thay vi ca stack loi cua viem.
function getErrorMessage(error: unknown) {
  if (error && typeof error === 'object') {
    const err = error as { shortMessage?: string; message?: string; details?: string; code?: number }
    if (err.code === 4001) return L('Bạn đã từ chối yêu cầu trong ví.', 'You rejected the request in your wallet.')
    const text = err.shortMessage || err.details || err.message || ''
    const reason = text.match(/reverted with reason string '([^']+)'/) ?? text.match(/reason:\s*([^\n]+)/)
    if (reason) return L(`Hợp đồng từ chối: ${reason[1].trim()}`, `Contract rejected: ${reason[1].trim()}`)
    if (text) return text.split('\n')[0]
  }
  return L('Đã xảy ra lỗi không xác định.', 'An unknown error occurred.')
}

function chainLabel(chainId: number) {
  if (chainId === 31337) return 'Hardhat Local (31337)'
  if (chainId === 11155111) return 'Sepolia (11155111)'
  return `Chain ${chainId}`
}

export function useDeliveryContract() {
  const [walletAddress, setWalletAddress] = useState('')
  const [walletChainId, setWalletChainId] = useState<number | null>(null)
  const [notice, setNotice] = useState<TxNotice | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [contractReachable, setContractReachable] = useState<boolean | null>(null)
  const [contractError, setContractError] = useState('')
  const [connectError, setConnectError] = useState<ConnectError | null>(null)
  const [platformFeeRate, setPlatformFeeRate] = useState<bigint | null>(null)
  const [paused, setPaused] = useState(false)
  // Gan so du voi dia chi da doc, de khong hien so du cua vi cu (hoac so 0) khi vua doi tai khoan.
  const [balance, setBalance] = useState<{ address: string; value: bigint } | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)
  const [ownerAddress, setOwnerAddress] = useState('')
  const [allOrders, setAllOrders] = useState<OrderDetails[]>([])
  // Chenh lech giua dong ho chain va dong ho may, de tinh han chot dung ca khi Hardhat tua thoi gian.
  const [chainClockOffset, setChainClockOffset] = useState(0)
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 1000))
  const walletRef = useRef('')
  const dismissNotice = useCallback(() => setNotice(null), [])

  const nowSec = BigInt(tick + chainClockOffset)
  const wrongNetwork = walletChainId !== null && walletChainId !== activeChain.id

  const dataStatus: DataStatus =
    lastSyncedAt === null
      ? contractReachable === false
        ? 'unavailable'
        : 'loading'
      : contractReachable === false
        ? 'stale'
        : 'ready'
  const withdrawable = balance && sameAddress(balance.address, walletAddress) ? balance.value : null
  // Khoa nut gui giao dich khi dang co giao dich cho, hoac khi khong doc duoc trang thai hien hanh.
  const writeBlocked = busyAction !== null || dataStatus !== 'ready'

  const buyerOrders = allOrders.filter((order) => sameAddress(order.buyer, walletAddress))
  const sellerOrders = allOrders.filter((order) => sameAddress(order.seller, walletAddress))
  const shipperOrders = allOrders.filter((order) => sameAddress(order.shipper, walletAddress))
  const disputedOrders = allOrders.filter((order) => order.status === OrderStatus.DISPUTED)

  const refreshContractState = useCallback(async (activeAddress = walletRef.current) => {
    const [ordersCount, feeRate, owner, isPaused, block] = await Promise.all([
      publicClient.readContract({ address: contractAddress, abi: deliveryAbi, functionName: 'totalOrders' }),
      publicClient.readContract({ address: contractAddress, abi: deliveryAbi, functionName: 'platformFeeRate' }),
      publicClient.readContract({ address: contractAddress, abi: deliveryAbi, functionName: 'owner' }),
      publicClient.readContract({ address: contractAddress, abi: deliveryAbi, functionName: 'paused' }),
      publicClient.getBlock(),
    ])

    const orders = await Promise.all(
      Array.from({ length: Number(ordersCount) }, (_, index) =>
        publicClient.readContract({
          address: contractAddress,
          abi: deliveryAbi,
          functionName: 'getOrder',
          args: [BigInt(index + 1)],
        }),
      ),
    )

    const localNow = Math.floor(Date.now() / 1000)
    setChainClockOffset(Number(block.timestamp) - localNow)
    setTick(localNow)
    setPlatformFeeRate(feeRate)
    setOwnerAddress(owner)
    setPaused(isPaused)
    setAllOrders(orders.map(mapOrder))
    setLastSyncedAt(localNow)
    setContractReachable(true)
    setContractError('')

    if (activeAddress) {
      const pending = await publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'pendingWithdrawals',
        args: [activeAddress as `0x${string}`],
      })
      setBalance({ address: activeAddress, value: pending })
    }
  }, [])

  const safeRefresh = useCallback(
    (activeAddress?: string) =>
      refreshContractState(activeAddress).catch((error: unknown) => {
        setContractReachable(false)
        const err = error as { shortMessage?: string; message?: string }
        setContractError(String(err?.shortMessage || err?.message || error).split('\n')[0])
      }),
    [refreshContractState],
  )

  async function readWalletChain() {
    if (!window.ethereum) return
    const chainIdHex = (await window.ethereum.request({ method: 'eth_chainId' })) as string
    setWalletChainId(Number.parseInt(chainIdHex, 16))
  }

  async function connectWallet() {
    if (!window.ethereum) {
      setConnectError({ kind: 'noWallet', detail: '' })
      return
    }
    try {
      setConnectError(null)
      setBusyAction('connect')
      const accounts = (await window.ethereum.request({ method: 'eth_requestAccounts' })) as string[]
      const active = accounts[0] ?? ''
      walletRef.current = active
      setWalletAddress(active)
      await readWalletChain()
      await safeRefresh(active)
    } catch (error) {
      const code = (error as { code?: number }).code
      setConnectError({ kind: code === 4001 ? 'rejected' : 'other', detail: getErrorMessage(error) })
    } finally {
      setBusyAction(null)
    }
  }

  async function switchNetwork() {
    if (!window.ethereum) return
    const chainIdHex = `0x${activeChain.id.toString(16)}`
    try {
      await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainIdHex }] })
    } catch (error) {
      const code = (error as { code?: number }).code
      if (code !== 4902) {
        setNotice({ kind: 'error', message: getErrorMessage(error) })
        return
      }
      // Mang chua co trong vi: them moi roi chuyen sang.
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: chainIdHex,
            chainName: activeChain.name,
            nativeCurrency: activeChain.nativeCurrency,
            rpcUrls: activeChain.rpcUrls.default.http,
          },
        ],
      })
    }
    await readWalletChain()
  }

  async function runWrite(
    actionKey: string,
    send: (walletClient: WalletClient, account: `0x${string}`) => Promise<`0x${string}`>,
    successMessage: string,
  ) {
    if (!window.ethereum || !walletAddress) {
      setNotice({ kind: 'error', message: L('Hãy kết nối MetaMask trước khi gửi giao dịch.', 'Connect MetaMask before sending a transaction.') })
      return false
    }
    if (wrongNetwork) {
      setNotice({ kind: 'error', message: L(`Ví đang ở sai mạng. Hãy chuyển sang ${activeChain.name}.`, `Wrong wallet network. Switch to ${activeChain.name}.`) })
      return false
    }
    if (dataStatus !== 'ready') {
      setNotice({ kind: 'error', message: L('Chưa đọc được trạng thái hợp đồng nên chưa thể gửi giao dịch.', 'Contract state is unavailable, so the transaction was not sent.') })
      return false
    }
    try {
      setBusyAction(actionKey)
      setNotice({ kind: 'info', message: L('Đang chờ ký trong ví và xác nhận trên chain…', 'Waiting for wallet signature and on-chain confirmation…') })
      const walletClient = createWalletClient({ chain: activeChain, transport: custom(window.ethereum) })
      const hash = await send(walletClient, walletAddress as `0x${string}`)
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      if (receipt.status !== 'success') throw new Error(L('Giao dịch bị revert trên chain.', 'The transaction reverted on-chain.'))
      // Giao dich da thanh cong: loi doc lai chi doi dataStatus, khong duoc bao thanh giao dich that bai.
      await safeRefresh(walletAddress)
      setNotice({ kind: 'success', message: successMessage })
      return true
    } catch (error) {
      setNotice({ kind: 'error', message: getErrorMessage(error) })
      return false
    } finally {
      setBusyAction(null)
    }
  }

  function write(
    actionKey: string,
    functionName: string,
    args: readonly unknown[],
    successMessage: string,
    value?: bigint,
  ) {
    return runWrite(
      actionKey,
      (walletClient, account) =>
        walletClient.writeContract({
          account,
          chain: activeChain,
          address: contractAddress,
          abi: deliveryAbi,
          functionName,
          args,
          value,
        } as Parameters<WalletClient['writeContract']>[0]),
      successMessage,
    )
  }

  const code = orderCode

  const createOrder = (seller: string, metadataURI: string, amountEth: string) =>
    write(
      'createOrder',
      'createOrder',
      [seller as `0x${string}`, metadataURI],
      L('Đã tạo đơn và nạp ký quỹ.', 'Order created and escrow funded.'),
      parseEther(amountEth),
    )

  const assignShipper = (orderId: bigint, shipper: string) =>
    write(`assign-${orderId}`, 'assignShipper', [orderId, shipper as `0x${string}`], L(`Đã phân công Người giao hàng cho đơn ${code(orderId)}.`, `Shipper assigned to order ${code(orderId)}.`))

  const acceptAssignment = (orderId: bigint) =>
    write(`accept-${orderId}`, 'acceptAssignment', [orderId], L(`Đã nhận việc đơn ${code(orderId)}.`, `Accepted order ${code(orderId)}.`))

  const markDelivered = (orderId: bigint, proofHash: string) =>
    write(`deliver-${orderId}`, 'markDelivered', [orderId, proofHash], L(`Đã báo cáo giao hàng đơn ${code(orderId)}.`, `Delivery reported for order ${code(orderId)}.`))

  const confirmDelivery = (orderId: bigint) =>
    write(`confirm-${orderId}`, 'confirmDelivery', [orderId], L(`Đã xác nhận nhận hàng đơn ${code(orderId)}. Thù lao đã ghi có cho Người giao hàng.`, `Receipt confirmed for order ${code(orderId)}. Payout credited to the Shipper.`))

  const claimTimeout = (orderId: bigint) =>
    write(`claimTimeout-${orderId}`, 'claimTimeout', [orderId], L(`Đã quyết toán quá hạn 48 giờ cho đơn ${code(orderId)}.`, `48-hour timeout settled for order ${code(orderId)}.`))

  const cancelOrder = (orderId: bigint) =>
    write(`cancel-${orderId}`, 'cancelOrder', [orderId], L(`Đã hủy đơn ${code(orderId)}, ký quỹ ròng hoàn về Người mua.`, `Order ${code(orderId)} cancelled; Net Escrow refunded to the Buyer.`))

  async function raiseDispute(orderId: bigint, reason: string) {
    // raiseDispute la payable: nguoi mo (buyer hoac shipper) phai gui dung disputeBond(orderId).
    let bond: bigint
    try {
      bond = await publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'disputeBond',
        args: [orderId],
      })
    } catch (error) {
      setNotice({ kind: 'error', message: getErrorMessage(error) })
      return false
    }
    return write(
      `dispute-${orderId}`,
      'raiseDispute',
      [orderId, reason],
      L(`Đã mở tranh chấp đơn ${code(orderId)} với tiền bảo chứng ${formatEther(bond)} ETH.`, `Dispute raised on order ${code(orderId)} with a ${formatEther(bond)} ETH bond.`),
      bond,
    )
  }

  const submitEvidence = (orderId: bigint, evidenceHash: string) =>
    write(`evidence-${orderId}`, 'submitEvidence', [orderId, evidenceHash], L(`Đã nộp tham chiếu chứng cứ cho đơn ${code(orderId)}.`, `Evidence Reference submitted for order ${code(orderId)}.`))

  const resolveDispute = (orderId: bigint, favorBuyer: boolean) =>
    write(
      `resolve-${orderId}`,
      'resolveDispute',
      [orderId, favorBuyer],
      favorBuyer
        ? L(`Đã phán quyết Người mua thắng (đơn ${code(orderId)}).`, `Ruled for the Buyer (order ${code(orderId)}).`)
        : L(`Đã phán quyết Người giao hàng thắng (đơn ${code(orderId)}).`, `Ruled for the Shipper (order ${code(orderId)}).`),
    )

  const claimDisputeTimeout = (orderId: bigint) =>
    write(`disputeTimeout-${orderId}`, 'claimDisputeTimeout', [orderId], L(`Đã chia ký quỹ 50/50 do tranh chấp quá hạn (đơn ${code(orderId)}).`, `Escrow split 50/50 after the dispute expired (order ${code(orderId)}).`))

  const withdraw = () => write('withdraw', 'withdraw', [], L('Đã rút toàn bộ số dư có thể rút về ví.', 'Withdrawable Balance sent to your wallet.'))

  useEffect(() => {
    safeRefresh()
    readWalletChain().catch(() => undefined)
    // Tu ket noi lai neu vi da cap quyen tu truoc (khong bat popup).
    window.ethereum
      ?.request({ method: 'eth_accounts' })
      .then((accounts) => {
        const active = (accounts as string[])[0] ?? ''
        if (active) {
          walletRef.current = active
          setWalletAddress(active)
          safeRefresh(active)
        }
      })
      .catch(() => undefined)
  }, [safeRefresh])

  // Dong ho cho dem nguoc va tu dong bo du lieu chain dinh ky.
  useEffect(() => {
    const clock = window.setInterval(() => setTick(Math.floor(Date.now() / 1000)), 1000)
    const poll = window.setInterval(() => safeRefresh(), 15000)
    return () => {
      window.clearInterval(clock)
      window.clearInterval(poll)
    }
  }, [safeRefresh])

  useEffect(() => {
    if (!window.ethereum?.on) return
    const handleAccountsChanged = (accounts: unknown) => {
      const next = Array.isArray(accounts) ? String(accounts[0] ?? '') : ''
      walletRef.current = next
      setWalletAddress(next)
      safeRefresh(next)
    }
    const handleChainChanged = (chainIdHex: unknown) => {
      setWalletChainId(Number.parseInt(String(chainIdHex), 16))
      safeRefresh()
    }
    window.ethereum.on('accountsChanged', handleAccountsChanged)
    window.ethereum.on('chainChanged', handleChainChanged)
    return () => {
      window.ethereum?.removeListener?.('accountsChanged', handleAccountsChanged)
      window.ethereum?.removeListener?.('chainChanged', handleChainChanged)
    }
  }, [safeRefresh])

  return {
    walletAddress,
    walletChainId,
    walletNetworkName: walletChainId === null ? L('Chưa xác định', 'Unknown') : chainLabel(walletChainId),
    hasWallet: typeof window !== 'undefined' && Boolean(window.ethereum),
    connectError,
    dismissConnectError: () => setConnectError(null),
    contractError,
    wrongNetwork,
    contractReachable,
    dataStatus,
    lastSyncedAt,
    writeBlocked,
    notice,
    dismissNotice,
    busyAction,
    platformFeeRate,
    paused,
    withdrawable,
    ownerAddress,
    nowSec,
    allOrders,
    buyerOrders,
    sellerOrders,
    shipperOrders,
    disputedOrders,
    connectWallet,
    switchNetwork,
    refresh: () => safeRefresh(),
    createOrder,
    assignShipper,
    acceptAssignment,
    markDelivered,
    confirmDelivery,
    claimTimeout,
    cancelOrder,
    raiseDispute,
    submitEvidence,
    resolveDispute,
    claimDisputeTimeout,
    withdraw,
  }
}
