// Mo hinh nghiep vu phia giao dien: nhan trang thai, han chot, thao tac hop le theo role.
// Moi dieu kien o day phan chieu dung cac `require` trong contracts/DeliveryContract.sol (v1.1);
// file nay KHONG thay doi hanh vi hop dong, chi quyet dinh nut nao hien/khoa tren UI.
import {
  ACCEPT_TIMEOUT,
  DELIVERY_TIMEOUT,
  DISPUTE_TIMEOUT,
  EVIDENCE_WINDOW,
  OrderStatus,
  isZeroAddress,
  sameAddress,
  type OrderDetails,
} from '../hooks/useDeliveryContract'
import { formatDateTime, formatDuration, formatEth, shortAddress } from './format'
import { L, term } from './i18n'

export type Role = 'buyer' | 'seller' | 'shipper' | 'owner'

export const roleLabels: Record<Role, string> = {
  get buyer() {
    return term.buyer
  },
  get seller() {
    return term.seller
  },
  get shipper() {
    return term.shipper
  },
  get owner() {
    return term.owner
  },
}

type StatusMeta = { label: string; badge: string }

const STATUS_BADGE: Record<number, string> = {
  [OrderStatus.CREATED]: 'bg-surface-muted text-on-surface-muted',
  [OrderStatus.ASSIGNED]: 'bg-info-container text-on-info-container',
  [OrderStatus.IN_TRANSIT]: 'bg-info-container text-on-info-container',
  [OrderStatus.DELIVERED]: 'bg-warning-container text-on-warning-container',
  [OrderStatus.CONFIRMED]: 'bg-success-container text-on-success-container',
  [OrderStatus.COMPLETED]: 'bg-success-container text-on-success-container',
  [OrderStatus.DISPUTED]: 'bg-error-container text-on-error-container',
  [OrderStatus.CANCELLED]: 'bg-surface-muted text-on-surface-muted',
  [OrderStatus.SPLIT]: 'bg-warning-container text-on-warning-container',
}

export function statusLabel(status: number): string {
  const vi = ['Chờ phân công', 'Chờ nhận việc', 'Đang giao hàng', 'Chờ xác nhận', 'Đã xác nhận', 'Hoàn thành', 'Đang tranh chấp', 'Đã hủy', 'Đã chia ký quỹ 50/50']
  const en = ['Awaiting assignment', 'Awaiting acceptance', 'In transit', 'Awaiting confirmation', 'Confirmed', 'Completed', 'Disputed', 'Cancelled', 'Split 50/50']
  return L(vi, en)[status] ?? L(`Trạng thái ${status}`, `Status ${status}`)
}

export function hadDispute(order: OrderDetails) {
  return !isZeroAddress(order.disputeInitiator)
}

export function disputeOpenedAt(order: OrderDetails) {
  return order.disputeDeadline === 0n ? 0n : order.disputeDeadline - DISPUTE_TIMEOUT
}

export function statusMeta(order: OrderDetails): StatusMeta {
  // resolveDispute(favorBuyer=true) dua don ve CANCELLED, favorBuyer=false dua ve COMPLETED.
  if (order.status === OrderStatus.CANCELLED && hadDispute(order)) {
    return { label: L('Hoàn tiền (phán quyết)', 'Refunded (ruling)'), badge: 'bg-surface-muted text-on-surface-muted' }
  }
  if (order.status === OrderStatus.COMPLETED && hadDispute(order)) {
    return { label: L('Hoàn thành (phán quyết)', 'Completed (ruling)'), badge: 'bg-success-container text-on-success-container' }
  }
  return { label: statusLabel(order.status), badge: STATUS_BADGE[order.status] ?? 'bg-surface-muted text-on-surface-muted' }
}

export const statusFilterOptions = (): { value: number; label: string }[] => [
  OrderStatus.CREATED,
  OrderStatus.ASSIGNED,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DELIVERED,
  OrderStatus.DISPUTED,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
  OrderStatus.SPLIT,
].map((value) => ({ value, label: statusLabel(value) }))

export const ACTIVE_STATUSES: number[] = [
  OrderStatus.CREATED,
  OrderStatus.ASSIGNED,
  OrderStatus.IN_TRANSIT,
  OrderStatus.DELIVERED,
  OrderStatus.DISPUTED,
]

export function isActive(order: OrderDetails) {
  return ACTIVE_STATUSES.includes(order.status)
}

export function grossAmount(order: OrderDetails) {
  return order.amount + order.platformFee
}

export function initiatorRole(order: OrderDetails): Role | null {
  if (!hadDispute(order)) return null
  return sameAddress(order.disputeInitiator, order.buyer) ? 'buyer' : 'shipper'
}

// ---------- Truc trang thai ----------

export const lifecycleSteps = () => [0, 1, 2, 3, 5].map(statusLabel)

export function lifecycleStep(order: OrderDetails) {
  switch (order.status) {
    case OrderStatus.CREATED:
      return 1
    case OrderStatus.ASSIGNED:
      return 2
    case OrderStatus.IN_TRANSIT:
      return 3
    case OrderStatus.DELIVERED:
    case OrderStatus.DISPUTED:
    case OrderStatus.SPLIT:
      return 4
    case OrderStatus.COMPLETED:
    case OrderStatus.CONFIRMED:
      return hadDispute(order) ? 4 : 5
    case OrderStatus.CANCELLED:
      if (hadDispute(order)) return 4
      if (order.pickupTime > 0n) return 3
      if (order.assignedAt > 0n) return 2
      return 1
    default:
      return 1
  }
}

/** Mo ta nhanh re khoi luong chinh (tranh chap / huy / chia), null neu don dang o luong chinh. */
export function branchNote(order: OrderDetails): string | null {
  const bond = formatEth(order.disputeBond)
  const net = formatEth(order.amount)
  const who = initiatorRole(order)
  const whoLabel = who ? roleLabels[who] : ''
  switch (order.status) {
    case OrderStatus.DISPUTED:
      return L(
        `Đang tranh chấp — do ${whoLabel} mở (tiền bảo chứng ${bond}). Chờ Quản trị viên phán quyết hoặc quá hạn 72 giờ.`,
        `Disputed — raised by the ${whoLabel} (Dispute Bond ${bond}). Awaiting the Owner's ruling or the 72-hour deadline.`,
      )
    case OrderStatus.SPLIT:
      return L(
        `Tranh chấp quá hạn — ký quỹ ròng chia đều cho Người mua và Người giao hàng; tiền bảo chứng ${bond} hoàn cho ${whoLabel}.`,
        `Dispute expired — Net Escrow split equally between Buyer and Shipper; Dispute Bond ${bond} returned to the ${whoLabel}.`,
      )
    case OrderStatus.CANCELLED:
      if (hadDispute(order))
        return L(
          `Phán quyết: Người mua thắng — hoàn ký quỹ ròng ${net} và tiền bảo chứng ${bond} cho Người mua.`,
          `Ruling: Buyer wins — Net Escrow ${net} and Dispute Bond ${bond} credited to the Buyer.`,
        )
      return L(
        `Đã hủy — hoàn ký quỹ ròng ${net} cho Người mua (phí nền tảng ${formatEth(order.platformFee)} không hoàn lại).`,
        `Cancelled — Net Escrow ${net} refunded to the Buyer (Platform Fee ${formatEth(order.platformFee)} is non-refundable).`,
      )
    case OrderStatus.COMPLETED:
      if (hadDispute(order))
        return L(
          `Phán quyết: Người giao hàng thắng — ghi có ${net} và tiền bảo chứng ${bond} cho Người giao hàng.`,
          `Ruling: Shipper wins — ${net} and Dispute Bond ${bond} credited to the Shipper.`,
        )
      return null
    default:
      return null
  }
}

// ---------- Phan bo ky quy ----------

export type Settlement = { buyer: bigint; shipper: bigint; text: string }

export function settlement(order: OrderDetails): Settlement {
  const disputed = hadDispute(order)
  const bond = order.disputeBond
  switch (order.status) {
    case OrderStatus.COMPLETED:
      return {
        buyer: 0n,
        shipper: order.amount + (disputed ? bond : 0n),
        text: disputed
          ? L('Ký quỹ + tiền bảo chứng ghi có cho Người giao hàng', 'Escrow + bond credited to Shipper')
          : L('Giải ngân cho Người giao hàng', 'Released to Shipper'),
      }
    case OrderStatus.CANCELLED:
      return {
        buyer: order.amount + (disputed ? bond : 0n),
        shipper: 0n,
        text: disputed
          ? L('Ký quỹ + tiền bảo chứng hoàn cho Người mua', 'Escrow + bond refunded to Buyer')
          : L('Hoàn trả cho Người mua', 'Refunded to Buyer'),
      }
    case OrderStatus.SPLIT: {
      const shipperShare = order.amount / 2n
      const buyerShare = order.amount - shipperShare
      const buyerIsInitiator = sameAddress(order.disputeInitiator, order.buyer)
      return {
        buyer: buyerShare + (buyerIsInitiator ? bond : 0n),
        shipper: shipperShare + (buyerIsInitiator ? 0n : bond),
        text: L('Chia 50/50, hoàn tiền bảo chứng cho bên mở tranh chấp', '50/50 split, bond returned to the initiator'),
      }
    }
    case OrderStatus.DISPUTED:
      return { buyer: 0n, shipper: 0n, text: L('Đóng băng chờ phán quyết', 'Frozen pending ruling') }
    case OrderStatus.CREATED:
      return { buyer: 0n, shipper: 0n, text: L('Khóa chờ phân công Người giao hàng', 'Locked until a Shipper is assigned') }
    case OrderStatus.DELIVERED:
      return { buyer: 0n, shipper: 0n, text: L('Khóa chờ Người mua xác nhận', 'Locked until the Buyer confirms') }
    default:
      return { buyer: 0n, shipper: 0n, text: L('Khóa trong hợp đồng', 'Locked in the contract') }
  }
}

// ---------- Han chot ----------

export type DeadlineRow = { label: string; value: string; tone: 'normal' | 'warning' | 'muted' | 'success' }

function remaining(at: bigint, now: bigint) {
  return at > now ? L(`còn ${formatDuration(at - now)}`, `${formatDuration(at - now)} left`) : L(`đã quá ${formatDuration(now - at)}`, `${formatDuration(now - at)} overdue`)
}

const notYet = (at: bigint, now: bigint) => L(`Chưa đến hạn (${remaining(at, now)})`, `Not yet (${remaining(at, now)})`)

export function deadlineRows(order: OrderDetails, now: bigint): DeadlineRow[] {
  switch (order.status) {
    case OrderStatus.CREATED:
      return [
        { label: L('Hủy đơn', 'Cancellation'), value: L('Người mua/Người bán hủy được trước khi phân công', 'Buyer or Seller may cancel before assignment'), tone: 'muted' },
        { label: L('Điều kiện quá hạn', 'Timeout rule'), value: L('Không áp dụng', 'Not applicable'), tone: 'muted' },
      ]
    case OrderStatus.ASSIGNED: {
      const at = order.assignedAt + ACCEPT_TIMEOUT
      return [
        { label: L('Hạn Người giao hàng nhận việc (24 giờ)', 'Shipper acceptance deadline (24 hours)'), value: formatDateTime(at), tone: at > now ? 'warning' : 'normal' },
        { label: L('Điều kiện hủy quá hạn', 'Timeout cancellation'), value: at > now ? notYet(at, now) : L('Đã đủ điều kiện hủy', 'Cancellation available'), tone: at > now ? 'muted' : 'success' },
      ]
    }
    case OrderStatus.IN_TRANSIT: {
      const at = order.pickupTime + DELIVERY_TIMEOUT
      return [
        { label: L('Hạn giao hàng (7 ngày)', 'Delivery deadline (7 days)'), value: formatDateTime(at), tone: at > now ? 'warning' : 'normal' },
        { label: L('Điều kiện hủy quá hạn', 'Timeout cancellation'), value: at > now ? notYet(at, now) : L('Đã đủ điều kiện hủy', 'Cancellation available'), tone: at > now ? 'muted' : 'success' },
      ]
    }
    case OrderStatus.DELIVERED: {
      const at = order.confirmationDeadline
      return [
        { label: L('Hạn xác nhận / khiếu nại (48 giờ)', 'Confirm / dispute deadline (48 hours)'), value: formatDateTime(at), tone: at > now ? 'warning' : 'normal' },
        { label: L('Quyết toán quá hạn 48 giờ', '48-hour timeout settlement'), value: now > at ? L('Đã đủ điều kiện', 'Available') : notYet(at, now), tone: now > at ? 'success' : 'muted' },
      ]
    }
    case OrderStatus.DISPUTED: {
      const opensAt = disputeOpenedAt(order) + EVIDENCE_WINDOW
      const at = order.disputeDeadline
      return [
        { label: L('Mở phán quyết từ (+24 giờ)', 'Ruling opens at (+24 hours)'), value: formatDateTime(opensAt), tone: opensAt > now ? 'warning' : 'muted' },
        { label: L('Hạn nộp chứng cứ / phán quyết (+72 giờ)', 'Evidence / ruling deadline (+72 hours)'), value: formatDateTime(at), tone: at > now ? 'warning' : 'normal' },
        { label: L('Quyết toán quá hạn 72 giờ', '72-hour timeout settlement'), value: now > at ? L('Đã đủ điều kiện (chia 50/50)', 'Available (50/50 split)') : notYet(at, now), tone: now > at ? 'success' : 'muted' },
      ]
    }
    default:
      return [{ label: L('Thời hạn', 'Deadlines'), value: L('Đơn đã quyết toán', 'Order settled'), tone: 'muted' }]
  }
}

/** Han gan nhat dang ap dung (dung cho danh sach). */
export function nextDeadline(order: OrderDetails): bigint {
  switch (order.status) {
    case OrderStatus.ASSIGNED:
      return order.assignedAt + ACCEPT_TIMEOUT
    case OrderStatus.IN_TRANSIT:
      return order.pickupTime + DELIVERY_TIMEOUT
    case OrderStatus.DELIVERED:
      return order.confirmationDeadline
    case OrderStatus.DISPUTED:
      return order.disputeDeadline
    default:
      return 0n
  }
}

// ---------- Nhat ky ----------

/** Don da ket thuc: ky quy khong con bi khoa. */
export function isSettled(order: OrderDetails) {
  return order.status === OrderStatus.COMPLETED || order.status === OrderStatus.CANCELLED || order.status === OrderStatus.SPLIT
}

/** at = null: buoc da xay ra nhung chua doc duoc thoi diem. */
export type TimelineEntry = { at: bigint | null; text: string }

function settlementText(order: OrderDetails, settledAt: bigint | null): string {
  const s = settlement(order)
  const toShipper = formatEth(s.shipper)
  const toBuyer = formatEth(s.buyer)
  const disputed = hadDispute(order)
  if (order.status === OrderStatus.SPLIT)
    return L(
      `Quá hạn phán quyết 72 giờ — ghi có ${toBuyer} cho Người mua và ${toShipper} cho Người giao hàng`,
      `72-hour ruling deadline passed — ${toBuyer} credited to the Buyer and ${toShipper} to the Shipper`,
    )
  if (order.status === OrderStatus.COMPLETED) {
    const credit = L(`ghi có ${toShipper} cho Người giao hàng`, `${toShipper} credited to the Shipper`)
    if (disputed) return L(`${term.owner} phán quyết Người giao hàng thắng — ${credit}`, `${term.owner} ruled for the Shipper — ${credit}`)
    if (settledAt === null) return L(`Đơn hoàn thành — ${credit}`, `Order completed — ${credit}`)
    // confirmDelivery chi hop le den het han 48 gio, claimTimeout chi hop le sau do.
    return settledAt <= order.confirmationDeadline
      ? L(`Người mua xác nhận đã nhận hàng — ${credit}`, `Buyer confirmed receipt — ${credit}`)
      : L(`Quá hạn xác nhận 48 giờ, đơn tự hoàn thành — ${credit}`, `48-hour confirmation deadline passed, order completed — ${credit}`)
  }
  const refund = L(`hoàn ${toBuyer} cho Người mua`, `${toBuyer} refunded to the Buyer`)
  if (disputed) return L(`${term.owner} phán quyết Người mua thắng — ${refund}`, `${term.owner} ruled for the Buyer — ${refund}`)
  if (order.assignedAt === 0n) return L(`Đơn bị hủy trước khi phân công — ${refund}`, `Order cancelled before assignment — ${refund}`)
  if (order.pickupTime === 0n)
    return L(`Đơn bị hủy do Người giao hàng không nhận việc trong 24 giờ — ${refund}`, `Order cancelled: not accepted within 24 hours — ${refund}`)
  return L(`Đơn bị hủy do không giao trong 7 ngày — ${refund}`, `Order cancelled: not delivered within 7 days — ${refund}`)
}

export function timeline(order: OrderDetails, settledAt: bigint | null): TimelineEntry[] {
  const rows: { at: bigint; text: string }[] = [
    {
      at: order.createdAt,
      text: L(
        `Người mua tạo đơn và nạp ${formatEth(grossAmount(order))} (phí nền tảng ${formatEth(order.platformFee)})`,
        `Buyer created the order and deposited ${formatEth(grossAmount(order))} (Platform Fee ${formatEth(order.platformFee)})`,
      ),
    },
  ]
  if (order.assignedAt > 0n) {
    rows.push({ at: order.assignedAt, text: L(`Người bán phân công Người giao hàng ${shortAddress(order.shipper)}`, `Seller assigned Shipper ${shortAddress(order.shipper)}`) })
  }
  if (order.pickupTime > 0n) {
    rows.push({ at: order.pickupTime, text: L('Người giao hàng nhận việc và bắt đầu giao', 'Shipper accepted and started delivery') })
  }
  if (order.deliveredAt > 0n) {
    rows.push({
      at: order.deliveredAt,
      text: L(`Người giao hàng báo cáo đã giao (tham chiếu chứng cứ: ${order.proofHash || '—'})`, `Shipper reported delivery (Evidence Reference: ${order.proofHash || '—'})`),
    })
  }
  if (hadDispute(order)) {
    const who = initiatorRole(order)
    rows.push({
      at: disputeOpenedAt(order),
      text: L(
        `${who ? roleLabels[who] : ''} mở tranh chấp kèm tiền bảo chứng ${formatEth(order.disputeBond)}`,
        `${who ? roleLabels[who] : ''} raised a dispute with a Dispute Bond of ${formatEth(order.disputeBond)}`,
      ),
    })
  }
  const history: TimelineEntry[] = rows.sort((a, b) => (a.at === b.at ? 0 : a.at > b.at ? -1 : 1))
  // Quyet toan luon la buoc cuoi cung cua don.
  return isSettled(order) ? [{ at: settledAt, text: settlementText(order, settledAt) }, ...history] : history
}

// ---------- Thao tac hop le theo role ----------

export type ActionKind =
  | 'cancel'
  | 'accept'
  | 'deliver'
  | 'confirm'
  | 'dispute'
  | 'claimTimeout'
  | 'evidence'
  | 'disputeTimeout'

export type OrderAction = {
  kind: ActionKind
  label: string
  variant: 'primary' | 'secondary' | 'destructive'
  disabledReason?: string
  input?: { label: string; placeholder: string; defaultValue: string; multiline?: boolean }
  confirm: string
}

type Ctx = { wallet: string; now: bigint }

/** Bang disputeBond(orderId) cua hop dong: DISPUTE_BOND_BPS (10%) tren ky quy rong. */
export function expectedBond(order: OrderDetails) {
  return (order.amount * 1000n) / 10_000n
}

const opensFrom = (at: bigint) => L(`Mở từ ${formatDateTime(at)}`, `Opens ${formatDateTime(at)}`)

export function orderActions(order: OrderDetails, role: Role, ctx: Ctx): OrderAction[] {
  const { now } = ctx
  const net = formatEth(order.amount)
  const bond = formatEth(expectedBond(order))
  const actions: OrderAction[] = []
  const isBuyer = role === 'buyer' && sameAddress(order.buyer, ctx.wallet)
  const isSeller = role === 'seller' && sameAddress(order.seller, ctx.wallet)
  const isShipper = role === 'shipper' && sameAddress(order.shipper, ctx.wallet)

  const cancelAction = (label: string, availableAt: bigint | null): OrderAction => ({
    kind: 'cancel',
    label,
    variant: 'destructive',
    disabledReason: availableAt !== null && now <= availableAt ? opensFrom(availableAt + 1n) : undefined,
    confirm: L(
      `Hủy đơn và hoàn ${net} ký quỹ ròng cho Người mua? Phí nền tảng ${formatEth(order.platformFee)} không được hoàn lại.`,
      `Cancel the order and refund ${net} Net Escrow to the Buyer? The Platform Fee of ${formatEth(order.platformFee)} is non-refundable.`,
    ),
  })

  switch (order.status) {
    case OrderStatus.CREATED:
      if (isBuyer || isSeller) actions.push(cancelAction(L(`Hủy đơn hàng (hoàn ${net})`, `Cancel order (refund ${net})`), null))
      break
    case OrderStatus.ASSIGNED:
      if (isShipper) {
        actions.push({
          kind: 'accept',
          label: L('Nhận việc giao hàng', 'Accept delivery task'),
          variant: 'primary',
          confirm: L(
            `Nhận việc đơn này? Sau khi nhận, bạn có 7 ngày để giao và nhận ${net} khi hoàn tất.`,
            `Accept this order? You will have 7 days to deliver and receive ${net} on completion.`,
          ),
        })
      }
      if (isBuyer || isSeller)
        actions.push(cancelAction(L('Hủy do Người giao hàng chưa nhận việc sau 24 giờ', 'Cancel: not accepted within 24 hours'), order.assignedAt + ACCEPT_TIMEOUT))
      break
    case OrderStatus.IN_TRANSIT:
      if (isShipper) {
        actions.push({
          kind: 'deliver',
          label: L('Báo cáo đã giao hàng', 'Report delivery'),
          variant: 'primary',
          input: {
            label: L('Chứng cứ giao hàng: mã biên bản hoặc đường dẫn', 'Delivery evidence: handover record ID or link'),
            placeholder: L('ipfs://… hoặc mã biên bản bàn giao', 'ipfs://… or handover record ID'),
            defaultValue: '',
          },
          confirm: L('Báo cáo đã giao? Người mua sẽ có 48 giờ để xác nhận hoặc mở tranh chấp.', 'Report delivery? The Buyer will have 48 hours to confirm or raise a dispute.'),
        })
      }
      if (isBuyer || isSeller)
        actions.push(cancelAction(L('Hủy do quá hạn giao 7 ngày', 'Cancel: 7-day delivery deadline passed'), order.pickupTime + DELIVERY_TIMEOUT))
      break
    case OrderStatus.DELIVERED: {
      const open = now <= order.confirmationDeadline
      if (isBuyer && open) {
        actions.push({
          kind: 'confirm',
          label: L('Xác nhận đã nhận hàng', 'Confirm receipt'),
          variant: 'primary',
          confirm: L(
            `Xác nhận đã nhận hàng và giải ngân ${net} cho Người giao hàng? Thao tác không thể hoàn tác.`,
            `Confirm receipt and release ${net} to the Shipper? This cannot be undone.`,
          ),
        })
      }
      if ((isBuyer || isShipper) && open) {
        actions.push({
          kind: 'dispute',
          label: L(`Mở tranh chấp (bảo chứng ${bond})`, `Raise dispute (bond ${bond})`),
          variant: 'secondary',
          input: {
            label: L('Lý do tranh chấp', 'Dispute reason'),
            placeholder: L('Mô tả ngắn gọn vấn đề', 'Briefly describe the issue'),
            defaultValue: '',
            multiline: true,
          },
          confirm: L(
            `Mở tranh chấp cần nộp tiền bảo chứng ${bond} (10% ký quỹ ròng). Nếu bạn thua phán quyết, khoản này chuyển cho bên thắng.`,
            `Raising a dispute requires a Dispute Bond of ${bond} (10% of Net Escrow). If you lose the ruling, it goes to the winner.`,
          ),
        })
      }
      if (!open && (isBuyer || isSeller || isShipper)) {
        actions.push({
          kind: 'claimTimeout',
          label: L('Quyết toán quá hạn 48 giờ (giải ngân cho Người giao hàng)', 'Settle after 48 hours (release to Shipper)'),
          variant: 'primary',
          confirm: L(
            `Đã hết 48 giờ mà không có xác nhận hay tranh chấp: giải ngân ${net} cho Người giao hàng?`,
            `48 hours passed with no confirmation or dispute: release ${net} to the Shipper?`,
          ),
        })
      }
      break
    }
    case OrderStatus.DISPUTED: {
      const open = now <= order.disputeDeadline
      if ((isBuyer || isShipper) && open) {
        const current = isBuyer ? order.buyerEvidenceHash : order.shipperEvidenceHash
        actions.push({
          kind: 'evidence',
          label: current ? L('Cập nhật tham chiếu chứng cứ', 'Update Evidence Reference') : L('Nộp tham chiếu chứng cứ', 'Submit Evidence Reference'),
          variant: 'primary',
          input: { label: term.evidenceRef, placeholder: L('ipfs://… hoặc mã tài liệu', 'ipfs://… or document ID'), defaultValue: current },
          confirm: L(
            'Gửi tham chiếu chứng cứ lên hợp đồng? Lần gửi sau sẽ ghi đè lần trước của bạn.',
            'Submit this Evidence Reference to the contract? A later submission overwrites your previous one.',
          ),
        })
      }
      if (isBuyer || isSeller || isShipper || role === 'owner') {
        actions.push({
          kind: 'disputeTimeout',
          label: L('Quyết toán tranh chấp quá hạn (chia 50/50)', 'Settle expired dispute (50/50 split)'),
          variant: 'secondary',
          disabledReason: open ? opensFrom(order.disputeDeadline + 1n) : undefined,
          confirm: L(
            'Đã quá 72 giờ chưa có phán quyết: chia đều ký quỹ ròng cho Người mua và Người giao hàng, hoàn tiền bảo chứng cho bên mở tranh chấp?',
            'No ruling after 72 hours: split Net Escrow equally between Buyer and Shipper and return the bond to the initiator?',
          ),
        })
      }
      break
    }
    default:
      break
  }
  return actions
}

/** Quan tri vien co the phan quyet ngay luc nay khong (resolveDispute). */
export function resolveWindow(order: OrderDetails, now: bigint): { ok: boolean; reason?: string } {
  if (order.status !== OrderStatus.DISPUTED) return { ok: false, reason: L('Đơn không ở trạng thái tranh chấp.', 'The order is not disputed.') }
  const opensAt = disputeOpenedAt(order) + EVIDENCE_WINDOW
  if (now < opensAt) {
    return {
      ok: false,
      reason: L(
        `Chưa hết 24 giờ nộp chứng cứ — mở phán quyết lúc ${formatDateTime(opensAt)} (${remaining(opensAt, now)}).`,
        `The 24-hour evidence window is still open — ruling opens at ${formatDateTime(opensAt)} (${remaining(opensAt, now)}).`,
      ),
    }
  }
  if (now > order.disputeDeadline) {
    return { ok: false, reason: L('Đã quá hạn 72 giờ — chỉ còn quyết toán quá hạn (chia 50/50).', 'Past the 72-hour deadline — only the timeout settlement (50/50 split) remains.') }
  }
  return { ok: true }
}

// ---------- Goi y theo trang thai ----------

export function orderHint(order: OrderDetails, role: Role): string {
  const s = order.status
  const net = formatEth(order.amount)
  const bond = formatEth(expectedBond(order))
  switch (role) {
    case 'buyer':
      return (
        L(
          [
            `Đơn chưa được Người bán phân công Người giao hàng. Bạn có thể hủy để nhận lại ${net}.`,
            'Chờ Người giao hàng nhận việc. Nếu quá 24 giờ chưa nhận, bạn có thể hủy đơn.',
            'Người giao hàng đang vận chuyển. Nếu quá 7 ngày chưa giao, bạn có thể hủy đơn.',
            `Hãy xác nhận đã nhận hàng hoặc mở tranh chấp (bảo chứng ${bond}) trong 48 giờ.`,
            '',
            'Đơn đã hoàn thành.',
            'Đang xem xét tranh chấp. Bạn có thể bổ sung tham chiếu chứng cứ.',
            'Đơn đã đóng — khoản hoàn (nếu có) đã ghi vào số dư có thể rút.',
            'Tranh chấp đã quyết toán theo quy tắc quá hạn — phần chia đã ghi vào số dư có thể rút.',
          ],
          [
            `The Seller has not assigned a Shipper yet. You can cancel to get ${net} back.`,
            'Waiting for the Shipper to accept. If not accepted within 24 hours, you can cancel.',
            'The Shipper is delivering. If not delivered within 7 days, you can cancel.',
            `Confirm receipt or raise a dispute (bond ${bond}) within 48 hours.`,
            '',
            'The order is completed.',
            'The dispute is under review. You can add an Evidence Reference.',
            'The order is closed — any refund has been added to your Withdrawable Balance.',
            'The dispute was settled by the timeout rule — your share is in your Withdrawable Balance.',
          ],
        )[s] ?? ''
      )
    case 'seller':
      return s === 0
        ? L('Phân công Người giao hàng để bắt đầu giao. Người bán không nhận phí dịch vụ giao hàng.', 'Assign a Shipper to start delivery. The Seller does not receive the Delivery Service Fee.')
        : L(
            'Theo dõi tiến độ. Người bán chỉ hủy được khi đơn quá hạn nhận việc hoặc quá hạn giao.',
            'Track progress. The Seller can only cancel after the acceptance or delivery deadline passes.',
          )
    case 'shipper':
      return (
        L(
          [
            '',
            `Nhận việc để bắt đầu giao — thù lao ${net} khi hoàn tất.`,
            'Giao xong hãy báo cáo kèm tham chiếu chứng cứ.',
            'Chờ Người mua xác nhận trong 48 giờ; quá hạn có thể tự quyết toán.',
            '',
            'Đơn đã hoàn thành — thù lao đã ghi có.',
            'Đang tranh chấp — hãy nộp tham chiếu chứng cứ trước hạn.',
            'Đơn đã đóng.',
            'Tranh chấp đã chia ký quỹ 50/50.',
          ],
          [
            '',
            `Accept to start delivery — ${net} payout on completion.`,
            'After delivering, report it with an Evidence Reference.',
            'Waiting up to 48 hours for the Buyer to confirm; after that you can settle.',
            '',
            'Completed — payout credited.',
            'Disputed — submit your Evidence Reference before the deadline.',
            'The order is closed.',
            'The dispute was split 50/50.',
          ],
        )[s] ?? ''
      )
    default:
      return ''
  }
}
