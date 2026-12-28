import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { cx } from '../lib/cx'
import { useMemo, useState, type ReactNode } from 'react'
import { EVIDENCE_WINDOW, OrderStatus, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { formatDateTime, formatDuration, formatEth, orderCode, shortAddress } from '../lib/format'
import { disputeOpenedAt, grossAmount, hadDispute, initiatorRole, orderActions, resolveWindow, roleLabels } from '../lib/orderModel'
import { Deadlines, DisputeSubmissions, LifecycleRail, TimelineTable } from '../components/OrderPanels'
import { Button, Dialog, EmptyState, Mono, StatusBadge } from '../components/ui'
import { L, term } from '../lib/i18n'

export function OwnerDisputeWorkstation({ contract }: { contract: DeliveryHook }) {
  const cases = useMemo(
    () =>
      contract.allOrders
        .filter(hadDispute)
        .sort((a, b) => {
          // Dang tranh chap len truoc, trong nhom sap theo han gan nhat.
          const pa = a.status === OrderStatus.DISPUTED ? 0 : 1
          const pb = b.status === OrderStatus.DISPUTED ? 0 : 1
          if (pa !== pb) return pa - pb
          return Number(pa === 0 ? a.disputeDeadline - b.disputeDeadline : b.disputeDeadline - a.disputeDeadline)
        }),
    [contract.allOrders],
  )
  const pending = cases.filter((o) => o.status === OrderStatus.DISPUTED)
  const [selectedId, setSelectedId] = useState<bigint | null>(null)
  const selected = cases.find((o) => o.orderId === selectedId) ?? cases[0]

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <aside className="lg:w-[320px] shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-border flex flex-col">
        <div className="p-md border-b border-border flex items-center justify-between">
          <h1 className="font-body text-title-lg text-on-surface">{L('Hàng đợi tranh chấp', 'Dispute queue')}</h1>
          <Mono className={pending.length ? 'text-error' : 'text-on-surface-muted'}>{L(`${pending.length} chờ xử lý`, `${pending.length} pending`)}</Mono>
        </div>
        <div className="divide-y divide-border overflow-y-auto max-h-[40vh] lg:max-h-none">
          {cases.length === 0 ? (
            <EmptyState>{L('Chưa có tranh chấp nào trên hợp đồng.', 'No disputes on the contract yet.')}</EmptyState>
          ) : (
            cases.map((o) => {
              const who = initiatorRole(o)
              const open = o.status === OrderStatus.DISPUTED
              return (
                <button
                  key={o.orderId.toString()}
                  type="button"
                  onClick={() => setSelectedId(o.orderId)}
                  className={cx(
                    'w-full text-left p-md flex flex-col gap-1',
                    selected?.orderId === o.orderId ? 'bg-surface-muted border-l-2 border-l-primary' : 'bg-surface hover:bg-background',
                  )}
                >
                  <div className="flex items-center justify-between gap-sm">
                    <span className="font-mono text-title-md text-on-surface">{orderCode(o.orderId)}</span>
                    <StatusBadge order={o} />
                  </div>
                  <span className="font-body text-body-sm text-on-surface-muted">
                    {L('Mở bởi', 'Raised by')}: {who ? roleLabels[who] : '—'} · {formatEth(o.amount)}
                  </span>
                  <Mono className={open ? 'text-warning' : 'text-on-surface-muted'}>
                    {open ? `${L('Hạn', 'Deadline')}: ${formatDateTime(o.disputeDeadline)}` : L('Đã quyết toán', 'Settled')}
                  </Mono>
                </button>
              )
            })
          )}
        </div>
      </aside>

      <main className="flex-1 bg-background p-md lg:p-lg flex flex-col gap-md overflow-y-auto">
        {selected ? <CaseReview key={selected.orderId.toString()} contract={contract} order={selected} /> : (
          <section className="bg-surface border border-border rounded-md">
            <EmptyState>
              {L(
                'Không có hồ sơ để xem. Tranh chấp xuất hiện khi Người mua hoặc Người giao hàng mở tranh chấp trong 48 giờ sau khi giao.',
                'Nothing to review. Disputes appear when the Buyer or Shipper raises one within 48 hours of delivery.',
              )}
            </EmptyState>
          </section>
        )}
      </main>
    </div>
  )
}

function CaseReview({ contract, order }: { contract: DeliveryHook; order: OrderDetails }) {
  const [verdict, setVerdict] = useState<'buyer' | 'shipper'>('buyer')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { open, dialog } = useOrderActionDialog(contract)
  const now = contract.nowSec
  const who = initiatorRole(order)
  const isOpen = order.status === OrderStatus.DISPUTED
  const resolveState = resolveWindow(order, now)
  const busy = contract.busyAction !== null
  const payout = order.amount + order.disputeBond
  const winnerAddr = verdict === 'buyer' ? order.buyer : order.shipper
  const winnerLabel = verdict === 'buyer' ? L('Người mua thắng', 'Rule for the Buyer') : L('Người giao hàng thắng', 'Rule for the Shipper')
  const otherActions = orderActions(order, 'owner', { wallet: contract.walletAddress, now })

  const metaCells: [string, ReactNode][] = [
    [L('Hồ sơ tranh chấp', 'Dispute case'), <span className="font-mono text-title-lg text-on-surface">{orderCode(order.orderId)}</span>],
    [L('Bên mở tranh chấp', 'Raised by'), <Mono className="text-on-surface">{who ? `${roleLabels[who]} (${shortAddress(order.disputeInitiator)})` : '—'}</Mono>],
    [term.netEscrow, <Mono className="text-mono-md text-on-surface">{formatEth(order.amount)}</Mono>],
    [term.bond, <Mono className="text-mono-md text-on-surface">{formatEth(order.disputeBond)}</Mono>],
    [
      L('Điều kiện phán quyết', 'Ruling window'),
      <span className={cx('font-body text-body-sm', resolveState.ok ? 'text-success' : 'text-warning')}>
        {!isOpen
          ? L('Đã quyết toán', 'Settled')
          : resolveState.ok
            ? L(`Đang mở (còn ${formatDuration(order.disputeDeadline - now)})`, `Open (${formatDuration(order.disputeDeadline - now)} left)`)
            : now > order.disputeDeadline
              ? L('Đã quá hạn 72 giờ', 'Past the 72-hour deadline')
              : L(
                  `Chưa mở (còn ${formatDuration(disputeOpenedAt(order) + EVIDENCE_WINDOW - now)})`,
                  `Not open yet (${formatDuration(disputeOpenedAt(order) + EVIDENCE_WINDOW - now)} left)`,
                )}
      </span>,
    ],
  ]

  const resolve = async () => {
    const ok = await contract.resolveDispute(order.orderId, verdict === 'buyer')
    if (ok) setConfirmOpen(false)
  }

  return (
    <>
      <section className="bg-surface border border-border rounded-md p-md grid grid-cols-2 md:grid-cols-5 gap-md">
        {metaCells.map(([label, value]) => (
          <div key={label}>
            <span className="font-body text-label-md text-on-surface-muted block">{label}</span>
            {value}
          </div>
        ))}
      </section>

      <DisputeSubmissions order={order} />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-md">
        <div className="lg:col-span-5 flex flex-col gap-md">
          <Deadlines order={order} now={now} />
        </div>
        <div className="lg:col-span-7 bg-surface border border-border rounded-md p-md flex flex-col gap-sm">
          <h3 className="font-body text-title-md text-on-surface">{L('Quyết toán dự kiến', 'Projected settlement')}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-sm">
            {(
              [
                [term.serviceFee, grossAmount(order)],
                [term.platformFee, order.platformFee],
                [term.netEscrow, order.amount],
                [term.bond, order.disputeBond],
              ] as [string, bigint][]
            ).map(([t, v]) => (
              <div key={t} className="p-sm rounded-sm bg-background border border-border">
                <span className="font-body text-label-md text-on-surface-muted block">{t}</span>
                <Mono className="text-mono-md break-words">{formatEth(v)}</Mono>
              </div>
            ))}
          </div>
          {isOpen ? (
            <p className="p-sm rounded-sm bg-surface-muted border border-border font-body text-body-md text-on-surface">
              {L('Xem trước phán quyết', 'Ruling preview')} <strong>{winnerLabel}</strong>:{' '}
              {L(
                `ghi có ${formatEth(payout)} (${formatEth(order.amount)} ký quỹ ròng + ${formatEth(order.disputeBond)} tiền bảo chứng) cho ${roleLabels[verdict]} (${shortAddress(winnerAddr)}). Tiền bảo chứng ${who === verdict ? 'được hoàn cho bên mở tranh chấp' : 'bị chuyển từ bên mở tranh chấp sang bên thắng'}.`,
                `${formatEth(payout)} (${formatEth(order.amount)} Net Escrow + ${formatEth(order.disputeBond)} Dispute Bond) credited to the ${roleLabels[verdict]} (${shortAddress(winnerAddr)}). The bond is ${who === verdict ? 'returned to the initiator' : 'forfeited by the initiator to the winner'}.`,
              )}
            </p>
          ) : null}
        </div>
      </section>

      {isOpen ? (
        <section className="bg-surface border border-border-strong rounded-md p-md flex flex-col gap-md">
          <h3 className="font-body text-title-md text-on-surface">
            {L('Phán quyết (chọn một trong hai kết quả toàn phần)', 'Verdict (choose one of two full outcomes)')}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
            {(['buyer', 'shipper'] as const).map((v) => (
              <label
                key={v}
                className={cx(
                  'p-sm rounded-sm cursor-pointer flex items-start gap-sm',
                  verdict === v ? 'border-2 border-primary bg-surface-muted' : 'border border-border bg-surface hover:bg-background',
                )}
              >
                <input type="radio" name="verdict" checked={verdict === v} onChange={() => setVerdict(v)} className="mt-0.5 accent-primary" />
                <div>
                  <span className="font-body text-title-md text-on-surface block">
                    {v === 'buyer'
                      ? L('Người mua thắng (đơn chuyển sang Đã hủy)', 'Rule for the Buyer (order becomes Cancelled)')
                      : L('Người giao hàng thắng (đơn chuyển sang Hoàn thành)', 'Rule for the Shipper (order becomes Completed)')}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-muted">
                    {L(
                      `Ghi có ${formatEth(order.amount)} ký quỹ ròng + ${formatEth(order.disputeBond)} tiền bảo chứng cho ${roleLabels[v]}.`,
                      `Credits ${formatEth(order.amount)} Net Escrow + ${formatEth(order.disputeBond)} Dispute Bond to the ${roleLabels[v]}.`,
                    )}
                  </span>
                </div>
              </label>
            ))}
          </div>
          {!resolveState.ok ? <p className="font-body text-body-sm text-warning">{resolveState.reason}</p> : null}
          <div className="flex flex-wrap justify-end gap-sm">
            {otherActions.map((a) => (
              <Button
                key={a.kind}
                variant="secondary"
                disabled={Boolean(a.disabledReason) || contract.writeBlocked}
                title={a.disabledReason}
                onClick={() => open(order, a)}
              >
                {a.label}
              </Button>
            ))}
            <Button disabled={!resolveState.ok || contract.writeBlocked} onClick={() => setConfirmOpen(true)}>
              {L('Ghi nhận phán quyết', 'Record verdict')}
            </Button>
          </div>
        </section>
      ) : null}

      <LifecycleRail order={order} />

      <TimelineTable order={order} />

      <Dialog
        open={confirmOpen}
        title={L(`Xác nhận phán quyết cho ${orderCode(order.orderId)}`, `Confirm verdict for ${orderCode(order.orderId)}`)}
        onClose={() => setConfirmOpen(false)}
        width="max-w-[28rem]"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              {L('Quay lại', 'Back')}
            </Button>
            <Button disabled={contract.writeBlocked} onClick={resolve}>
              {busy ? term.sending : L('Ký và gửi giao dịch', 'Sign and send transaction')}
            </Button>
          </>
        }
      >
        <p className="font-body text-body-md text-on-surface">
          {L('Bạn chọn:', 'You selected:')} <strong>{winnerLabel}</strong>.{' '}
          {L(
            `${formatEth(payout)} sẽ được ghi vào số dư có thể rút của ${shortAddress(winnerAddr)}. Phán quyết được ghi lên hợp đồng và không thể thay đổi.`,
            `${formatEth(payout)} will be credited to the Withdrawable Balance of ${shortAddress(winnerAddr)}. The verdict is written to the contract and cannot be changed.`,
          )}
        </p>
      </Dialog>
      {dialog}
    </>
  )
}
