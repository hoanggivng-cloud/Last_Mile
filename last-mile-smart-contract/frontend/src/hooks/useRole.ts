import type { OrderDetails } from './useDeliveryContract'

export type RoleState = {
  canAccessBuyer: boolean
  canAccessSeller: boolean
  canAccessShipper: boolean
  canAccessAdmin: boolean
  buyerOrderCount: number
  sellerOrderCount: number
  shipperOrderCount: number
  isAdmin: boolean
}

export function useRole(
  walletAddress: string,
  ownerAddress: string,
  buyerOrders: OrderDetails[],
  sellerOrders: OrderDetails[],
  shipperOrders: OrderDetails[],
): RoleState {
  const normalizedWallet = walletAddress.toLowerCase()
  const isAdmin = Boolean(
    walletAddress && ownerAddress && normalizedWallet === ownerAddress.toLowerCase(),
  )

  return {
    canAccessBuyer: Boolean(walletAddress),
    canAccessSeller: Boolean(walletAddress && sellerOrders.length > 0),
    canAccessShipper: Boolean(walletAddress && shipperOrders.length > 0),
    canAccessAdmin: isAdmin,
    buyerOrderCount: buyerOrders.length,
    sellerOrderCount: sellerOrders.length,
    shipperOrderCount: shipperOrders.length,
    isAdmin,
  }
}
