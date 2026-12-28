// Cac dai luong chi de trinh bay, suy ra tu du lieu da doc tu hop dong. Khong them quy tac nghiep vu moi.
import { OrderStatus, sameAddress, type OrderDetails } from '../hooks/useDeliveryContract'
import { formatDuration, formatShortDateTime } from './format'
import { L } from './i18n'
import { isSettled, nextDeadline, orderActions, settlement, type Role } from './orderModel'

type Ctx = { wallet: string; now: bigint }

/** Don dang cho chinh vai tro nay hanh dong (khong tinh quyen huy tuy y khi don moi tao). */
export function needsAttention(order: OrderDetails, role: Role, ctx: Ctx): boolean {
  if (role === 'seller' && order.status === OrderStatus.CREATED) return true
  return orderActions(order, role, ctx).some((a) => {
    if (a.disabledReason) return false
    if (a.kind === 'cancel') return order.status !== OrderStatus.CREATED
    if (a.kind === 'evidence') return !a.input?.defaultValue
    if (a.kind === 'dispute') return false
    return true
  })
}

/** Dong thoi han ngan cho danh sach: con bao lau hoac da qua han. */
export function deadlineBrief(order: OrderDetails, now: bigint): { text: string; tone: 'muted' | 'warning' | 'error' } | null {
  const at = nextDeadline(order)
  if (at === 0n) return null
  if (now > at) return { text: L(`Quá hạn từ ${formatShortDateTime(at)}`, `Overdue since ${formatShortDateTime(at)}`), tone: 'error' }
  return { text: L(`Còn ${formatDuration(at - now)}`, `${formatDuration(at - now)} left`), tone: at - now < 86_400n ? 'warning' : 'muted' }
}

/** Tong da tung ghi co cho vi (moi vai tro mua/giao). Hop dong khong phat su kien rut nen khong tach duoc theo tung don. */
export function totalCredited(orders: OrderDetails[], wallet: string): bigint {
  return orders.filter(isSettled).reduce((sum, o) => {
    const s = settlement(o)
    return sum + (sameAddress(o.buyer, wallet) ? s.buyer : 0n) + (sameAddress(o.shipper, wallet) ? s.shipper : 0n)
  }, 0n)
}

/** Da rut = da ghi co - con co the rut. null khi khong suy ra duoc chac chan. */
export function totalWithdrawn(orders: OrderDetails[], wallet: string, withdrawable: bigint | null): bigint | null {
  if (withdrawable === null) return null
  const diff = totalCredited(orders, wallet) - withdrawable
  return diff < 0n ? null : diff
}
