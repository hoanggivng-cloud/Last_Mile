import { useState } from 'react'
import { sameAddress, type OrderDetails } from './useDeliveryContract'
import type { Role } from '../lib/orderModel'
import { L } from '../lib/i18n'

export type RoleAccess = {
  role: Role
  allowed: boolean
  /** Ly do khoa tab khi vi khong giu vai tro nay (hien trong tooltip). */
  reason: string
  count: number
}

export type RoleState = {
  access: RoleAccess[]
  isOwner: boolean
  activeRole: Role
  setActiveRole: (role: Role) => void
}

// Vai tro suy ra hoan toan tu du lieu on-chain:
// - Nguoi mua: moi vi da ket noi (ai cung co the tao don).
// - Nguoi ban / Nguoi giao hang: vi duoc ghi la seller / shipper trong it nhat mot don.
// - Quan tri vien: vi trung owner() cua hop dong.
export function useRole(
  walletAddress: string,
  ownerAddress: string,
  buyerOrders: OrderDetails[],
  sellerOrders: OrderDetails[],
  shipperOrders: OrderDetails[],
  dataAvailable: boolean,
): RoleState {
  const [preferred, setPreferred] = useState<Role | null>(null)
  const connected = Boolean(walletAddress)
  const isOwner = connected && sameAddress(walletAddress, ownerAddress)

  const unknown = L('Chưa đọc được dữ liệu hợp đồng nên chưa xác định được vai trò.', 'Contract data is unavailable, so this role cannot be determined yet.')

  const access: RoleAccess[] = [
    {
      role: 'buyer',
      allowed: connected,
      reason: L('Kết nối ví để tạo và theo dõi đơn hàng.', 'Connect a wallet to create and track orders.'),
      count: buyerOrders.length,
    },
    {
      role: 'seller',
      allowed: connected && sellerOrders.length > 0,
      reason: !dataAvailable ? unknown : L('Ví này chưa được ghi là Người bán trong đơn nào.', 'This wallet is not the Seller on any order.'),
      count: sellerOrders.length,
    },
    {
      role: 'shipper',
      allowed: connected && shipperOrders.length > 0,
      reason: !dataAvailable ? unknown : L('Ví này chưa được phân công giao đơn nào.', 'This wallet has not been assigned any delivery.'),
      count: shipperOrders.length,
    },
    {
      role: 'owner',
      allowed: isOwner,
      reason: !dataAvailable ? unknown : L('Chỉ ví owner() của hợp đồng mới vào được bàn xét duyệt tranh chấp.', 'Only the contract owner() wallet can open the dispute workstation.'),
      count: 0,
    },
  ]

  const allowedRoles = access.filter((a) => a.allowed).map((a) => a.role)
  // Mac dinh: uu tien vai tro "chuyen biet" ma vi dang giu, cuoi cung la Nguoi mua.
  const fallback: Role =
    (['owner', 'seller', 'shipper', 'buyer'] as Role[]).find((r) => allowedRoles.includes(r)) ?? 'buyer'
  const activeRole = preferred && allowedRoles.includes(preferred) ? preferred : fallback

  return { access, isOwner, activeRole, setActiveRole: setPreferred }
}
