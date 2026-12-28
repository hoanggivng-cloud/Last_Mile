import type { DeliveryHook, OrderDetails } from '../hooks/useDeliveryContract'
import { formatDateTime, formatEth, formatPercentBps, shortAddress } from '../lib/format'
import {
  branchNote,
  deadlineRows,
  expectedBond,
  grossAmount,
  hadDispute,
  initiatorRole,
  isSettled,
  lifecycleStep,
  lifecycleSteps,
  orderActions,
  roleLabels,
  settlement,
  timeline,
  type Role,
} from '../lib/orderModel'
import { cx } from '../lib/cx'
import { L, term } from '../lib/i18n'
import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { useSettledAt } from '../hooks/useSettledAt'
import { Button, Card, EvidenceRef, Mono, Row } from './ui'

export function LifecycleRail({ order }: { order: OrderDetails }) {
  const step = lifecycleStep(order)
  const branch = branchNote(order)
  return (
    <Card
      title={L('Trục trạng thái đơn hàng', 'Order lifecycle')}
      aside={branch ? L('Đã rẽ khỏi luồng chính', 'Branched from the main flow') : L('Luồng chính: 5 giai đoạn', 'Main flow: 5 stages')}
    >
      <ol className="grid grid-cols-5 gap-xs pt-xs">
        {lifecycleSteps().map((label, idx) => {
          const n = idx + 1
          let cls = 'border-border text-on-surface-muted'
          if (!branch && step === 5) cls = n === 5 ? 'border-success text-success font-semibold' : 'border-success text-success'
          else if (!branch && n < step) cls = 'border-success text-success'
          else if (!branch && n === step) cls = 'border-primary text-primary font-semibold'
          else if (branch && n <= step) cls = 'border-muted-steel text-on-surface-muted'
          return (
            <li key={label} className={cx('pt-1.5 border-t-2', cls)}>
              <span className="font-body text-label-md block">
                {n}. {label}
              </span>
            </li>
          )
        })}
      </ol>
      {branch ? (
        <div className="mt-xs p-sm rounded-sm border border-border bg-surface-muted flex flex-col sm:flex-row sm:items-center gap-xs sm:gap-md">
          <span className="font-body text-label-md text-on-surface shrink-0">{L('Nhánh rẽ trạng thái:', 'Branch:')}</span>
          <span className="font-body text-body-sm text-on-surface-muted">{branch}</span>
        </div>
      ) : null}
    </Card>
  )
}

export function EscrowFlow({ order, feeRate }: { order: OrderDetails; feeRate?: bigint }) {
  const s = settlement(order)
  const disputed = hadDispute(order)
  const credit =
    s.buyer > 0n && s.shipper > 0n
      ? `${formatEth(s.buyer)} / ${formatEth(s.shipper)}`
      : s.buyer > 0n
        ? formatEth(s.buyer)
        : s.shipper > 0n
          ? formatEth(s.shipper)
          : formatEth(0n)
  const cells: [string, string, string][] = [
    [`1. ${term.serviceFee}`, formatEth(grossAmount(order)), L('Số tiền Người mua nạp', 'Deposited by the Buyer')],
    [`2. ${term.platformFee}`, `−${formatEth(order.platformFee)}`, L('Chốt lúc tạo đơn, không hoàn lại', 'Fixed at creation, non-refundable')],
    [
      `3. ${term.netEscrow}`,
      formatEth(order.amount),
      isSettled(order) ? L('Đã quyết toán, không còn khóa', 'Settled, no longer locked') : L('Khóa trong hợp đồng', 'Locked in the contract'),
    ],
    [
      `4. ${term.bond}`,
      disputed ? formatEth(order.disputeBond) : formatEth(0n),
      disputed ? L('Đã nộp', 'Posted') : L(`${formatEth(expectedBond(order))} nếu mở`, `${formatEth(expectedBond(order))} if raised`),
    ],
    [`5. ${term.settlement}`, credit, s.buyer > 0n && s.shipper > 0n ? `${s.text} (${L('Mua / Giao', 'Buyer / Shipper')})` : s.text],
  ]
  return (
    <Card
      title={L('Sổ cái ký quỹ', 'Escrow ledger')}
      aside={feeRate !== undefined ? L(`Phí nền tảng hiện hành ${formatPercentBps(feeRate)}`, `Current Platform Fee ${formatPercentBps(feeRate)}`) : L('Phí nền tảng không hoàn lại', 'Platform Fee is non-refundable')}
    >
      <div className="grid grid-cols-2 md:grid-cols-5 gap-sm items-stretch">
        {cells.map(([t, v, sub]) => (
          <div key={t} className="p-sm rounded-sm bg-background border border-border flex flex-col justify-between gap-1">
            <span className="font-body text-label-md text-on-surface-muted">{t}</span>
            <Mono className="text-mono-md text-on-surface break-words">{v}</Mono>
            <span className="font-body text-body-sm text-on-surface-muted">{sub}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

export function Participants({ order, you }: { order: OrderDetails; you: Role }) {
  const rows: [Role, string][] = [
    ['buyer', order.buyer],
    ['seller', order.seller],
    ['shipper', order.shipper],
  ]
  return (
    <Card title={L('Các bên tham gia', 'Parties')}>
      <div className="divide-y divide-border font-body text-body-md">
        {rows.map(([role, addr]) => (
          <Row key={role} label={`${roleLabels[role]}${role === you ? L(' (bạn)', ' (you)') : ''}`}>
            <Mono title={addr}>{role === 'shipper' && /^0x0{40}$/i.test(addr) ? L('Chưa phân công', 'Not assigned') : shortAddress(addr)}</Mono>
          </Row>
        ))}
      </div>
    </Card>
  )
}

const toneCls = {
  normal: 'text-on-surface',
  warning: 'text-warning',
  muted: 'text-on-surface-muted',
  success: 'text-success',
}

export function Deadlines({ order, now }: { order: OrderDetails; now: bigint }) {
  return (
    <Card title={L('Thời hạn', 'Deadlines')}>
      <div className="divide-y divide-border font-body text-body-md">
        {deadlineRows(order, now).map((r) => (
          <Row key={r.label} label={r.label} tone={cx('font-mono text-mono-sm tabular-nums', toneCls[r.tone])}>
            {r.value}
          </Row>
        ))}
      </div>
    </Card>
  )
}

export function TimelineTable({ order }: { order: OrderDetails }) {
  const settledAt = useSettledAt(order)
  return (
    <section className="bg-surface border border-border rounded-md overflow-hidden">
      <div className="px-md py-sm border-b border-border bg-surface-muted">
        <h3 className="font-body text-title-md text-on-surface">{L('Lịch sử đơn hàng', 'Order history')}</h3>
      </div>
      <table className="w-full text-left border-collapse">
        <tbody className="divide-y divide-border">
          {timeline(order, settledAt).map((row) => (
            <tr key={`${row.at}-${row.text}`}>
              <td className="px-md py-2 w-44 align-top">
                <Mono className="text-on-surface-muted">{row.at === null ? '—' : formatDateTime(row.at)}</Mono>
              </td>
              <td className="px-md py-2 font-body text-body-md text-on-surface">{row.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function DisputeSubmissions({ order }: { order: OrderDetails }) {
  if (!hadDispute(order)) return null
  const who = initiatorRole(order)
  const side = (role: 'buyer' | 'shipper') => {
    const addr = role === 'buyer' ? order.buyer : order.shipper
    const evidence = role === 'buyer' ? order.buyerEvidenceHash : order.shipperEvidenceHash
    return (
      <article key={role} className="bg-surface border border-border rounded-md p-md flex flex-col gap-sm">
        <div className="flex items-center justify-between pb-sm border-b border-border">
          <h4 className="font-body text-title-md text-on-surface">{L(`Trình bày của ${roleLabels[role]}`, `${roleLabels[role]} submission`)}</h4>
          <Mono className="text-on-surface-muted" title={addr}>
            {shortAddress(addr)}
          </Mono>
        </div>
        <p className="font-body text-body-md text-on-surface">
          {who === role ? (
            <>
              <span className="text-on-surface-muted">{L('Lý do mở tranh chấp: ', 'Dispute reason: ')}</span>
              {order.disputeReason}
            </>
          ) : (
            <span className="text-on-surface-muted">{L('Bên phản hồi — trình bày qua tham chiếu chứng cứ.', 'Responding party — submits through an Evidence Reference.')}</span>
          )}
        </p>
        <div className="p-sm rounded-sm bg-background border border-border flex flex-col gap-1">
          <span className="font-body text-label-md text-on-surface-muted">
            {L('Tham chiếu chứng cứ (do bên gửi tự khai, không được xác thực tự động)', 'Evidence Reference (self-declared, not verified automatically)')}
          </span>
          <EvidenceRef value={evidence} />
        </div>
      </article>
    )
  }
  return <section className="grid grid-cols-1 lg:grid-cols-2 gap-md">{[side('buyer'), side('shipper')]}</section>
}

export function ActionDock({
  contract,
  order,
  role,
  hint,
}: {
  contract: DeliveryHook
  order: OrderDetails
  role: Role
  hint: string
}) {
  const { open, dialog } = useOrderActionDialog(contract)
  const actions = orderActions(order, role, { wallet: contract.walletAddress, now: contract.nowSec })
  return (
    // Dinh day man hinh de thao tac luon trong tam tay; nen dac de noi dung cuon phia sau khong lan vao.
    <div className="sticky bottom-0 z-20 mt-auto -mx-md -mb-md lg:-mx-lg lg:-mb-lg px-md lg:px-lg py-sm bg-surface border-t border-border-strong">
      <section aria-label={L('Thao tác khả dụng', 'Available actions')} className="flex flex-wrap items-center justify-between gap-x-md gap-y-sm">
        <div className="flex flex-col min-w-0 flex-1 basis-[16rem]">
          <span className="font-body text-title-md text-on-surface">{L('Thao tác khả dụng', 'Available actions')}</span>
          <span className="font-body text-body-sm text-on-surface-muted">{hint}</span>
        </div>
        <div className="flex flex-wrap items-center gap-sm w-full sm:w-auto">
          {actions.length === 0 ? (
            <span className="font-body text-body-sm text-on-surface-muted">
              {L('Không có thao tác nào cho vai trò của bạn ở trạng thái này.', 'No actions for your role in this state.')}
            </span>
          ) : (
            actions.map((a) => (
              <Button
                key={a.kind}
                variant={a.variant}
                className="flex-1 min-h-11 sm:flex-none sm:min-h-0"
                disabled={Boolean(a.disabledReason) || contract.writeBlocked}
                title={a.disabledReason}
                onClick={() => open(order, a)}
              >
                {a.label}
                {a.disabledReason ? <span className="font-normal text-body-sm">({a.disabledReason})</span> : null}
              </Button>
            ))
          )}
        </div>
        {dialog}
      </section>
    </div>
  )
}
