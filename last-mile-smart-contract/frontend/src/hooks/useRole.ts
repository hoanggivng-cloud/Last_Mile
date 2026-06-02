import type { OrderDetails } from './useDeliveryContract'

export type RoleState = {
  canAccessBuyer: boolean
  canAccessShipper: boolean
  canAccessAdmin: boolean
  buyerOrderCount: number
  shipperOrderCount: number
  isAdmin: boolean
}

export function useRole(
  walletAddress: string,
  ownerAddress: string,
  buyerOrders: OrderDetails[],
  shipperOrders: OrderDetails[],
): RoleState {
  const normalizedWallet = walletAddress.toLowerCase()
  const isAdmin = Boolean(
    walletAddress && ownerAddress && normalizedWallet === ownerAddress.toLowerCase(),
  )

  return {
    canAccessBuyer: Boolean(walletAddress),
    canAccessShipper: Boolean(walletAddress && shipperOrders.length > 0),
    canAccessAdmin: isAdmin,
    buyerOrderCount: buyerOrders.length,
    shipperOrderCount: shipperOrders.length,
    isAdmin,
  }
}
