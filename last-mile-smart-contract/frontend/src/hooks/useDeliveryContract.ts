import { useEffect, useState } from 'react'
import {
  createPublicClient,
  createWalletClient,
  custom,
  formatEther,
  http,
  parseEther,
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

export const orderStatusLabels = [
  'CREATED',
  'ASSIGNED',
  'IN_TRANSIT',
  'DELIVERED',
  'CONFIRMED',
  'COMPLETED',
  'DISPUTED',
  'CANCELLED',
  'SPLIT',
]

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

export type DeliveryForms = {
  createSeller: string
  createMetadata: string
  createAmount: string
  sellerAssignOrderId: string
  sellerShipperAddress: string
  buyerConfirmOrderId: string
  buyerDisputeOrderId: string
  disputeReason: string
  evidenceOrderId: string
  evidenceHash: string
  timeoutOrderId: string
  shipperOrderId: string
  proofHash: string
  adminResolveOrderId: string
  adminLookupOrderId: string
  disputeTimeoutOrderId: string
  cancelOrderId: string
}

export type DeliveryHook = ReturnType<typeof useDeliveryContract>

const publicClient = createPublicClient({
  chain: activeChain,
  transport: http(activeChain.rpcUrls.default.http[0]),
})

function mapOrder(result: Awaited<ReturnType<typeof publicClient.readContract>>): OrderDetails {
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

export function shortAddress(value: string) {
  if (!value || value === '0x0000000000000000000000000000000000000000') return '-'
  return `${value.slice(0, 6)}...${value.slice(-4)}`
}

export function formatDate(value: bigint) {
  if (value === 0n) return '-'
  return new Date(Number(value) * 1000).toLocaleString('vi-VN')
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  return 'Da xay ra loi khong xac dinh.'
}

export function useDeliveryContract() {
  const [walletAddress, setWalletAddress] = useState('')
  const [networkName, setNetworkName] = useState('Chua ket noi')
  const [statusMessage, setStatusMessage] = useState('San sang ket noi contract local.')
  const [loading, setLoading] = useState(false)
  const [totalOrders, setTotalOrders] = useState('0')
  const [platformFeeRate, setPlatformFeeRate] = useState('0')
  const [withdrawableAmount, setWithdrawableAmount] = useState('0')
  const [ownerAddress, setOwnerAddress] = useState('')
  const [allOrders, setAllOrders] = useState<OrderDetails[]>([])
  const [selectedOrder, setSelectedOrder] = useState<OrderDetails | null>(null)
  const [forms, setForms] = useState<DeliveryForms>({
    createSeller: '',
    createMetadata: 'ipfs://metadata-demo',
    createAmount: '0.1',
    sellerAssignOrderId: '1',
    sellerShipperAddress: '',
    buyerConfirmOrderId: '1',
    buyerDisputeOrderId: '1',
    disputeReason: 'Hang co van de',
    evidenceOrderId: '1',
    evidenceHash: 'ipfs://evidence-demo',
    timeoutOrderId: '1',
    shipperOrderId: '1',
    proofHash: 'ipfs://proof-demo',
    adminResolveOrderId: '1',
    adminLookupOrderId: '1',
    disputeTimeoutOrderId: '1',
    cancelOrderId: '1',
  })

  const buyerOrders = allOrders.filter(
    (order) => walletAddress && order.buyer.toLowerCase() === walletAddress.toLowerCase(),
  )
  const shipperOrders = allOrders.filter(
    (order) => walletAddress && order.shipper.toLowerCase() === walletAddress.toLowerCase(),
  )
  const sellerOrders = allOrders.filter(
    (order) => walletAddress && order.seller.toLowerCase() === walletAddress.toLowerCase(),
  )
  const disputedOrders = allOrders.filter((order) => order.status === OrderStatus.DISPUTED)

  function setField<K extends keyof DeliveryForms>(field: K, value: DeliveryForms[K]) {
    setForms((current) => ({ ...current, [field]: value }))
  }

  async function loadAllOrders(count: bigint) {
    if (count === 0n) {
      setAllOrders([])
      return
    }

    const requests = Array.from({ length: Number(count) }, (_, index) =>
      publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'getOrder',
        args: [BigInt(index + 1)],
      }),
    )

    const results = await Promise.all(requests)
    setAllOrders(results.map(mapOrder))
  }

  async function refreshContractState(activeAddress?: string) {
    const [ordersCount, feeRate, owner] = await Promise.all([
      publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'totalOrders',
      }),
      publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'platformFeeRate',
      }),
      publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'owner',
      }),
    ])

    setTotalOrders(String(ordersCount))
    setPlatformFeeRate(String(feeRate))
    setOwnerAddress(owner)
    await loadAllOrders(ordersCount)

    if (activeAddress) {
      const pending = await publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'pendingWithdrawals',
        args: [activeAddress as `0x${string}`],
      })
      setWithdrawableAmount(formatEther(pending))
    } else {
      setWithdrawableAmount('0')
    }
  }

  async function connectWallet() {
    if (!window.ethereum) {
      setStatusMessage('Can MetaMask hoac vi EVM inject vao trinh duyet.')
      return
    }

    try {
      setLoading(true)
      const accounts = (await window.ethereum.request({
        method: 'eth_requestAccounts',
      })) as string[]
      const chainId = (await window.ethereum.request({
        method: 'eth_chainId',
      })) as string

      const active = accounts[0] ?? ''
      setWalletAddress(active)
      setNetworkName(
        chainId === '0x7a69'
          ? 'Hardhat Local (31337)'
          : chainId === '0xaa36a7'
            ? 'Sepolia (11155111)'
            : `Chain ${chainId}`,
      )
      await refreshContractState(active)
      setStatusMessage('Da ket noi MetaMask va dong bo du lieu contract.')
    } catch (error) {
      setStatusMessage(getErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  async function runWriteAction(
    callback: (walletClient: ReturnType<typeof createWalletClient>) => Promise<void>,
    successMessage: string,
  ) {
    if (!window.ethereum || !walletAddress) {
      setStatusMessage('Hay ket noi MetaMask truoc khi gui transaction.')
      return
    }

    try {
      setLoading(true)
      const walletClient = createWalletClient({
        chain: activeChain,
        transport: custom(window.ethereum),
      })

      await callback(walletClient)
      await refreshContractState(walletAddress)

      if (forms.adminLookupOrderId.trim()) {
        await lookupOrder(forms.adminLookupOrderId)
      }

      setStatusMessage(successMessage)
    } catch (error) {
      setStatusMessage(getErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  async function lookupOrder(orderIdValue = forms.adminLookupOrderId) {
    if (!orderIdValue.trim()) {
      setStatusMessage('Nhap order id de truy van.')
      return
    }

    try {
      setLoading(true)
      const result = await publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'getOrder',
        args: [BigInt(orderIdValue)],
      })

      setSelectedOrder(mapOrder(result))
      setStatusMessage(`Da tai thong tin order #${orderIdValue}.`)
    } catch (error) {
      setSelectedOrder(null)
      setStatusMessage(getErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  async function createOrder() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'createOrder',
        args: [forms.createSeller as `0x${string}`, forms.createMetadata],
        value: parseEther(forms.createAmount),
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Buyer da tao order thanh cong.')
  }

  async function assignShipper() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'assignShipper',
        args: [BigInt(forms.sellerAssignOrderId), forms.sellerShipperAddress as `0x${string}`],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Seller da gan shipper cho order.')
  }

  async function confirmDelivery() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'confirmDelivery',
        args: [BigInt(forms.buyerConfirmOrderId)],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Buyer da xac nhan nhan hang.')
  }

  async function claimTimeout() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'claimTimeout',
        args: [BigInt(forms.timeoutOrderId)],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Da claim timeout cho order da qua 48 gio.')
  }

  async function raiseDispute() {
    await runWriteAction(async (walletClient) => {
      const orderId = BigInt(forms.buyerDisputeOrderId)
      // raiseDispute la payable: nguoi mo tranh chap (buyer HOAC shipper) phai dat coc
      // dung bang disputeBond(orderId) (10% gia tri don), bi tich thu neu tranh chap vo can cu.
      const bond = await publicClient.readContract({
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'disputeBond',
        args: [orderId],
      })

      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'raiseDispute',
        args: [orderId, forms.disputeReason],
        value: bond,
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Da mo tranh chap va dat coc (se bi tich thu neu tranh chap vo can cu).')
  }

  async function submitEvidence() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'submitEvidence',
        args: [BigInt(forms.evidenceOrderId), forms.evidenceHash],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Da nop bang chung cho dispute.')
  }

  async function acceptAssignment() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'acceptAssignment',
        args: [BigInt(forms.shipperOrderId)],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Shipper da nhan don.')
  }

  async function markDelivered() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'markDelivered',
        args: [BigInt(forms.shipperOrderId), forms.proofHash],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Shipper da cap nhat trang thai giao hang.')
  }

  async function resolveDispute(favorBuyer: boolean) {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'resolveDispute',
        args: [BigInt(forms.adminResolveOrderId), favorBuyer],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, favorBuyer ? 'Admin da hoan tien cho buyer.' : 'Admin da giai ngan cho shipper.')
  }

  async function claimDisputeTimeout() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'claimDisputeTimeout',
        args: [BigInt(forms.disputeTimeoutOrderId)],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Da claim dispute timeout va hoan tien cho buyer.')
  }

  // v1.1: CREATED (buyer/seller), ASSIGNED sau 24h, IN_TRANSIT sau 7 ngay - tien hoan ve buyer.
  async function cancelOrder() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'cancelOrder',
        args: [BigInt(forms.cancelOrderId)],
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Da huy don va hoan tien cho buyer.')
  }

  async function withdraw() {
    await runWriteAction(async (walletClient) => {
      const hash = await walletClient.writeContract({
        account: walletAddress as `0x${string}`,
        chain: activeChain,
        address: contractAddress,
        abi: deliveryAbi,
        functionName: 'withdraw',
      })

      await publicClient.waitForTransactionReceipt({ hash })
    }, 'Da gui lenh withdraw thanh cong.')
  }

  useEffect(() => {
    refreshContractState().catch(() => {
      setStatusMessage('Khong doc duoc contract local. Hay mo node Hardhat (npx hardhat node) hoac Anvil.')
    })
  }, [])

  useEffect(() => {
    if (!window.ethereum?.on) return

    const handleAccountsChanged = (accounts: unknown) => {
      const nextAccount = Array.isArray(accounts) ? String(accounts[0] ?? '') : ''
      setWalletAddress(nextAccount)
      refreshContractState(nextAccount).catch(() => undefined)
    }

    const handleChainChanged = () => {
      connectWallet().catch(() => undefined)
    }

    window.ethereum.on('accountsChanged', handleAccountsChanged)
    window.ethereum.on('chainChanged', handleChainChanged)

    return () => {
      window.ethereum?.removeListener?.('accountsChanged', handleAccountsChanged)
      window.ethereum?.removeListener?.('chainChanged', handleChainChanged)
    }
  }, [])

  return {
    walletAddress,
    networkName,
    statusMessage,
    loading,
    totalOrders,
    platformFeeRate,
    withdrawableAmount,
    ownerAddress,
    allOrders,
    buyerOrders,
    sellerOrders,
    shipperOrders,
    disputedOrders,
    selectedOrder,
    forms,
    setField,
    connectWallet,
    refreshContractState,
    lookupOrder,
    createOrder,
    assignShipper,
    confirmDelivery,
    claimTimeout,
    raiseDispute,
    submitEvidence,
    acceptAssignment,
    markDelivered,
    resolveDispute,
    claimDisputeTimeout,
    cancelOrder,
    withdraw,
  }
}
