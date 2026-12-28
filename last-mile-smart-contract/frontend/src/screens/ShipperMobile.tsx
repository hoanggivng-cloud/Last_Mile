import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { cx } from '../lib/cx'
import { useMemo, useState } from 'react'
import { OrderStatus, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { formatDate, formatDateTime, formatEth, formatEthOrDash, formatShortDateTime, orderCode, shortAddress } from '../lib/format'
import { L, term } from '../lib/i18n'
import { deadlineRows, isActive, lifecycleStep, lifecycleSteps, nextDeadline, orderActions, settlement, statusMeta } from '../lib/orderModel'
import { Button, EmptyState, EvidenceRef, Mono, Row, StatusBadge } from '../components/ui'

type Tab = 'task' | 'history' | 'dispute' | 'earnings'

const TABS: { key: Tab; label: () => string }[] = [
  { key: 'task', label: () => L('Nhiệm vụ', 'Tasks') },
  { key: 'history', label: () => L('Lịch sử', 'History') },
  { key: 'dispute', label: () => L('Tranh chấp', 'Disputes') },
  { key: 'earnings', label: () => L('Thu nhập', 'Earnings') },
]

const TASK_STATUSES: number[] = [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED]

export function ShipperMobile({ contract }: { contract: DeliveryHook }) {
  const orders = useMemo(() => [...contract.shipperOrders].sort((a, b) => Number(b.orderId - a.orderId)), [contract.shipperOrders])
  const tasks = orders.filter((o) => TASK_STATUSES.includes(o.status))
  const disputes = orders.filter((o) => o.status === OrderStatus.DISPUTED)
  const history = orders.filter((o) => !isActive(o))
  const locked = orders.filter(isActive).reduce((sum, o) => sum + o.amount, 0n)

  const [tab, setTab] = useState<Tab>('task')
  const [taskId, setTaskId] = useState<bigint | null>(null)
  const task = tasks.find((o) => o.orderId === taskId) ?? tasks[0]
  const { open, dialog } = useOrderActionDialog(contract)
  const busy = contract.busyAction !== null

  const taskActions = task ? orderActions(task, 'shipper', { wallet: contract.walletAddress, now: contract.nowSec }) : []
  const dominant = taskActions.find((a) => a.variant === 'primary')
  const secondary = taskActions.filter((a) => a !== dominant)

  return (
    <div className="flex-1 w-full max-w-[480px] mx-auto flex flex-col bg-background sm:border-x border-border">
      <nav className="bg-surface border-b border-border grid grid-cols-4" aria-label={L('Điều hướng Người giao hàng', 'Shipper navigation')}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cx('py-2.5 font-body text-label-md', tab === t.key ? 'text-primary border-b-2 border-primary' : 'text-on-surface-muted')}
          >
            {t.label()}
            {t.key === 'dispute' && disputes.length > 0 ? <span className="ml-1 text-error">({disputes.length})</span> : null}
          </button>
        ))}
      </nav>

      {tab === 'task' ? (
        <main className="flex-1 p-md flex flex-col gap-md pb-36">
          {tasks.length === 0 ? (
            <section className="bg-surface border border-border rounded-md">
              <EmptyState>
                {L(
                  'Không có nhiệm vụ đang mở. Đơn mới sẽ xuất hiện khi Người bán phân công cho ví này.',
                  'No open tasks. New orders appear when a Seller assigns this wallet.',
                )}
              </EmptyState>
            </section>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-xs">
                {tasks.map((o) => (
                  <button
                    key={o.orderId.toString()}
                    type="button"
                    onClick={() => setTaskId(o.orderId)}
                    className={cx(
                      'p-sm rounded-sm text-left',
                      task?.orderId === o.orderId ? 'bg-primary text-on-primary' : 'bg-surface border border-border text-on-surface',
                    )}
                  >
                    <span className="font-mono text-mono-sm block">{orderCode(o.orderId)}</span>
                    <span className="font-body text-label-md">{statusMeta(o).label}</span>
                  </button>
                ))}
              </div>

              {task ? (
                <>
                  <section className="bg-surface border border-border rounded-md p-md flex flex-col gap-sm">
                    <div className="flex items-center justify-between">
                      <h1 className="font-mono text-title-lg text-on-surface">{orderCode(task.orderId)}</h1>
                      <StatusBadge order={task} size="md" />
                    </div>
                    <p className="font-body text-body-md text-on-surface break-all">{task.metadataURI || '—'}</p>
                    <div className="pt-sm border-t border-border divide-y divide-border font-body text-body-sm">
                      <Row label={L('Ký quỹ ròng (thù lao)', 'Net Escrow (payout)')}>
                        <Mono className="text-mono-md text-on-surface">{formatEth(task.amount)}</Mono>
                      </Row>
                      {deadlineRows(task, contract.nowSec).slice(0, 1).map((r) => (
                        <Row key={r.label} label={r.label}>
                          <Mono className="text-warning">{r.value}</Mono>
                        </Row>
                      ))}
                      <Row label={term.buyer}>
                        <Mono title={task.buyer}>{shortAddress(task.buyer)}</Mono>
                      </Row>
                      <Row label={L('Người bán phân công', 'Assigned by Seller')}>
                        <Mono title={task.seller}>{shortAddress(task.seller)}</Mono>
                      </Row>
                    </div>
                  </section>

                  <section className="bg-surface border border-border rounded-md p-md flex flex-col gap-sm">
                    <h2 className="font-body text-title-md text-on-surface">{L('Tiến trình giao hàng', 'Delivery progress')}</h2>
                    <ol className="flex flex-col gap-sm pl-2 border-l-2 border-border">
                      {lifecycleSteps().map((label, idx) => {
                        const n = idx + 1
                        const step = lifecycleStep(task)
                        const times = [task.createdAt, task.assignedAt, task.pickupTime, task.deliveredAt, 0n]
                        return (
                          <li key={label} className="pl-3">
                            <span
                              className={cx(
                                'font-body text-label-md block',
                                n < step ? 'text-success' : n === step ? 'text-primary font-semibold' : 'text-on-surface-muted',
                              )}
                            >
                              {n}. {label}
                              {n === step ? L(' (hiện tại)', ' (current)') : ''}
                            </span>
                            {n <= step && times[idx] > 0n ? <Mono className="text-on-surface-muted">{formatShortDateTime(times[idx])}</Mono> : null}
                          </li>
                        )
                      })}
                    </ol>
                  </section>

                  {task.status === OrderStatus.DELIVERED ? (
                    <section className="bg-surface border border-border rounded-md p-md flex flex-col gap-1">
                      <span className="font-body text-label-md text-on-surface-muted">{L('Tham chiếu chứng cứ giao hàng đã nộp', 'Submitted delivery Evidence Reference')}</span>
                      <EvidenceRef value={task.proofHash} />
                    </section>
                  ) : null}

                  {secondary.length > 0 ? (
                    <div className="flex flex-col gap-sm">
                      {secondary.map((a) => (
                        <Button
                          key={a.kind}
                          variant="secondary"
                          className="w-full min-h-11"
                          disabled={Boolean(a.disabledReason) || contract.writeBlocked}
                          title={a.disabledReason}
                          onClick={() => open(task, a)}
                        >
                          {a.label}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}
            </>
          )}

          {task ? (
            <footer className="fixed bottom-0 inset-x-0 z-20">
              <div className="max-w-[480px] mx-auto bg-surface border-t border-border p-sm">
                {dominant ? (
                  <Button size="lg" className="w-full" disabled={Boolean(dominant.disabledReason) || contract.writeBlocked} onClick={() => open(task, dominant)}>
                    {busy ? term.sending : dominant.label}
                  </Button>
                ) : (
                  <Button size="lg" className="w-full" disabled>
                    {task.status === OrderStatus.DELIVERED
                      ? L(`Chờ Người mua xác nhận đến ${formatShortDateTime(nextDeadline(task))}`, `Awaiting Buyer confirmation until ${formatShortDateTime(nextDeadline(task))}`)
                      : L('Không có thao tác chính', 'No primary action')}
                  </Button>
                )}
              </div>
            </footer>
          ) : null}
        </main>
      ) : null}

      {tab === 'history' ? (
        <main className="flex-1 p-md flex flex-col gap-sm pb-20">
          <h1 className="font-body text-title-lg text-on-surface">{L('Lịch sử giao hàng', 'Delivery history')}</h1>
          <div className="bg-surface border border-border rounded-md divide-y divide-border">
            {history.length === 0 ? (
              <EmptyState>{L('Chưa có đơn nào được quyết toán.', 'No settled orders yet.')}</EmptyState>
            ) : (
              history.map((o) => <HistoryRow key={o.orderId.toString()} order={o} />)
            )}
          </div>
        </main>
      ) : null}

      {tab === 'dispute' ? (
        <main className="flex-1 p-md flex flex-col gap-md pb-20">
          <h1 className="font-body text-title-lg text-on-surface">{L('Tranh chấp cần phản hồi', 'Disputes to respond to')}</h1>
          {disputes.length === 0 ? (
            <section className="bg-surface border border-border rounded-md">
              <EmptyState>{L('Không có tranh chấp đang mở.', 'No open disputes.')}</EmptyState>
            </section>
          ) : (
            disputes.map((o) => {
              const acts = orderActions(o, 'shipper', { wallet: contract.walletAddress, now: contract.nowSec })
              return (
                <section key={o.orderId.toString()} className="bg-surface border border-border rounded-md p-md flex flex-col gap-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-title-md">{orderCode(o.orderId)}</span>
                    <StatusBadge order={o} size="md" />
                  </div>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {term.netEscrow}: {formatEth(o.amount)} · {L('Hạn', 'Deadline')}: {formatDateTime(o.disputeDeadline)}
                  </p>
                  <p className="font-body text-body-md text-on-surface">
                    <span className="text-on-surface-muted">{L('Lý do: ', 'Reason: ')}</span>
                    {o.disputeReason}
                  </p>
                  <div className="p-sm rounded-sm bg-background border border-border flex flex-col gap-1">
                    <span className="font-body text-label-md text-on-surface-muted">{L('Tham chiếu chứng cứ của bạn', 'Your Evidence Reference')}</span>
                    <EvidenceRef value={o.shipperEvidenceHash} />
                  </div>
                  {acts.map((a) => (
                    <Button
                      key={a.kind}
                      size="lg"
                      variant={a.variant}
                      className="w-full"
                      disabled={Boolean(a.disabledReason) || contract.writeBlocked}
                      title={a.disabledReason}
                      onClick={() => open(o, a)}
                    >
                      {a.label}
                      {a.disabledReason ? <span className="text-body-sm">({a.disabledReason})</span> : null}
                    </Button>
                  ))}
                </section>
              )
            })
          )}
        </main>
      ) : null}

      {tab === 'earnings' ? (
        <main className="flex-1 p-md flex flex-col gap-md pb-20">
          <h1 className="font-body text-title-lg text-on-surface">{L('Thu nhập & rút tiền', 'Earnings & withdrawal')}</h1>
          <section className="bg-surface border border-border rounded-md p-md flex flex-col gap-md">
            <div className="flex justify-between items-baseline">
              <span className="font-body text-body-md text-on-surface-muted">{L('Ký quỹ đang khóa', 'Escrow locked')}</span>
              <Mono className="text-mono-md">{formatEth(locked)}</Mono>
            </div>
            <div className="flex justify-between items-baseline pt-sm border-t border-border">
              <span className="font-body text-title-md text-on-surface">{term.withdrawable}</span>
              <Mono className="text-headline-md text-success text-right break-words min-w-0">{formatEthOrDash(contract.withdrawable)}</Mono>
            </div>
            <Button size="lg" className="w-full" disabled={!contract.withdrawable || contract.writeBlocked} onClick={() => contract.withdraw()}>
              {contract.busyAction === 'withdraw' ? term.sending : L(`Rút toàn bộ ${formatEthOrDash(contract.withdrawable)}`, `Withdraw ${formatEthOrDash(contract.withdrawable)}`)}
            </Button>
          </section>
        </main>
      ) : null}

      {dialog}
    </div>
  )
}

function HistoryRow({ order }: { order: OrderDetails }) {
  const credit = settlement(order).shipper
  return (
    <div className="p-md flex items-center justify-between gap-sm">
      <div>
        <span className="font-mono text-title-md block">{orderCode(order.orderId)}</span>
        <span className="font-body text-body-sm text-on-surface-muted">
          {formatDate(order.createdAt)} · {statusMeta(order).label}
        </span>
      </div>
      <Mono className={cx('text-mono-md', credit > 0n ? 'text-success' : 'text-on-surface-muted')}>
        {credit > 0n ? `+${formatEth(credit)}` : formatEth(0n)}
      </Mono>
    </div>
  )
}
