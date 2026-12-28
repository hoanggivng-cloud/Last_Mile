import { useMemo, useState } from 'react'
import { OrderListItem } from '../components/OrderListItem'
import { ActionPanel, Deadlines, DisputeComparison, DisputePhases, EscrowLedger, LifecycleRail, OrderHeading, Participants, TimelineTable } from '../components/OrderPanels'
import { DetailBody, Fact, Tabs, WithdrawFact, WorkspaceBar } from '../components/Workspace'
import { Button, Card, EmptyState, Mono, StatusBadge } from '../components/ui'
import { OrderStatus, sameAddress, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { useSettledAt } from '../hooks/useSettledAt'
import { cx } from '../lib/cx'
import { formatDate, formatEth, formatEthOrDash, orderCode } from '../lib/format'
import { L, term } from '../lib/i18n'
import { isActive, orderHint, settlement } from '../lib/orderModel'
import { needsAttention, totalWithdrawn } from '../lib/workspaceModel'

type Tab = 'task' | 'history' | 'dispute' | 'earnings'
const TASK_STATUSES: number[] = [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED]

export function ShipperMobile({ contract }: { contract: DeliveryHook }) {
  const orders = useMemo(() => [...contract.shipperOrders].sort((a, b) => Number(b.orderId - a.orderId)), [contract.shipperOrders])
  const ctx = { wallet: contract.walletAddress, now: contract.nowSec }
  const attention = (o: OrderDetails) => needsAttention(o, 'shipper', ctx)
  // Viec can lam ngay len dau, con lai giu thu tu moi nhat truoc.
  const byAttention = (list: OrderDetails[]) => [...list.filter(attention), ...list.filter((o) => !attention(o))]
  const tasks = byAttention(orders.filter((o) => TASK_STATUSES.includes(o.status)))
  const disputes = byAttention(orders.filter((o) => o.status === OrderStatus.DISPUTED))
  const history = orders.filter((o) => !isActive(o))
  const active = orders.filter(isActive)
  const locked = active.reduce((sum, o) => sum + o.amount, 0n)
  const [tab, setTab] = useState<Tab>('task')
  const [selectedId, setSelectedId] = useState<bigint | null>(null)

  return (
    <>
      <WorkspaceBar
        title={L('Giao hàng', 'Deliveries')}
        facts={
          <>
            <Fact label={L('Thù lao đang khóa', 'Payout locked')}>{formatEth(locked)}</Fact>
            <WithdrawFact contract={contract} />
          </>
        }
      >
        <Tabs<Tab>
          label={L('Điều hướng Người giao hàng', 'Shipper navigation')}
          className="px-md lg:px-lg max-md:!gap-0 max-md:justify-between"
          value={tab}
          onChange={setTab}
          items={[
            { key: 'task', label: L('Nhiệm vụ', 'Tasks'), count: tasks.length },
            { key: 'dispute', label: L('Tranh chấp', 'Disputes'), count: disputes.length, alert: true },
            { key: 'history', label: L('Lịch sử', 'History') },
            { key: 'earnings', label: L('Thu nhập', 'Earnings') },
          ]}
        />
      </WorkspaceBar>
      {tab === 'task' || tab === 'dispute' ? (
        <WorkBoard
          contract={contract}
          orders={tab === 'task' ? tasks : disputes}
          attention={attention}
          selectedId={selectedId}
          onSelect={setSelectedId}
          empty={
            tab === 'task'
              ? L('Không có nhiệm vụ đang mở. Đơn mới sẽ xuất hiện khi Người bán phân công cho ví này.', 'No open tasks. New orders appear when a Seller assigns this wallet.')
              : L('Không có tranh chấp đang mở.', 'No open disputes.')
          }
        />
      ) : tab === 'history' ? (
        <History orders={history} />
      ) : (
        <Earnings contract={contract} history={history} locked={locked} activeCount={active.length} />
      )}
    </>
  )
}

/** Dien thoai: hang don vuot ngang ngay tren chi tiet, khong them buoc mo. Tu 768px: danh sach ben trai. */
function WorkBoard({ contract, orders, attention, selectedId, onSelect, empty }: { contract: DeliveryHook; orders: OrderDetails[]; attention: (o: OrderDetails) => boolean; selectedId: bigint | null; onSelect: (id: bigint) => void; empty: string }) {
  const selected = orders.find((o) => o.orderId === selectedId) ?? orders[0]
  if (!selected)
    return (
      <main className="flex-1 p-md lg:p-lg">
        <EmptyState>{empty}</EmptyState>
      </main>
    )
  const disputed = selected.status === OrderStatus.DISPUTED
  return (
    <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[304px_minmax(0,1fr)] lg:grid-cols-[336px_minmax(0,1fr)] 2xl:grid-cols-[400px_minmax(0,1fr)]">
      <aside
        aria-label={L('Danh sách nhiệm vụ', 'Task list')}
        className="flex md:block gap-sm overflow-x-auto md:overflow-x-hidden md:overflow-y-auto max-md:px-md max-md:py-3 md:bg-surface md:border-r border-border md:divide-y md:divide-border shrink-0 md:min-h-0"
      >
        {orders.map((o) => (
          <OrderListItem
            key={o.orderId.toString()}
            order={o}
            now={contract.nowSec}
            amount={o.amount}
            attention={attention(o)}
            active={selected.orderId === o.orderId}
            onClick={() => onSelect(o.orderId)}
            className={cx('max-md:w-64 max-md:shrink-0 max-md:bg-surface max-md:rounded-sm max-md:border', selected.orderId === o.orderId ? 'max-md:border-primary max-md:border-l-4' : 'max-md:border-border', orders.length === 1 && 'max-md:hidden')}
          />
        ))}
      </aside>
      <main className="relative min-w-0 max-md:flex-1 max-md:flex md:min-h-0 md:overflow-y-auto">
        <DetailBody key={selected.orderId.toString()}>
          <OrderHeading order={selected} amountLabel={L('Thù lao khi hoàn tất', 'Payout on completion')} amount={selected.amount} />
          <ActionPanel contract={contract} order={selected} role="shipper" hint={orderHint(selected, 'shipper')} />
          {disputed ? (
            <Card title={L('Thời hạn phân xử', 'Ruling timeline')}>
              <DisputePhases order={selected} now={contract.nowSec} />
            </Card>
          ) : (
            <LifecycleRail order={selected} />
          )}
          <DisputeComparison order={selected} />
          <div className="grid gap-md lg:gap-5 @min-[720px]:grid-cols-2 items-start">
            {disputed ? null : <Deadlines order={selected} now={contract.nowSec} />}
            <Participants order={selected} you="shipper" />
            {disputed ? <TimelineTable order={selected} /> : null}
          </div>
          {disputed ? <EscrowLedger order={selected} /> : <TimelineTable order={selected} />}
        </DetailBody>
      </main>
    </div>
  )
}

function History({ orders }: { orders: OrderDetails[] }) {
  return (
    <main className="flex-1 md:min-h-0 md:overflow-y-auto p-md lg:p-lg">
      <div className="mx-auto max-w-[1200px] bg-surface border border-border rounded-md overflow-hidden">
        <h2 className="px-md lg:px-5 pt-md pb-3 font-body text-title-lg">{L('Đơn đã quyết toán', 'Settled orders')}</h2>
        {orders.length === 0 ? (
          <EmptyState>{L('Chưa có đơn nào được quyết toán.', 'No settled orders yet.')}</EmptyState>
        ) : (
          <table className="w-full text-left border-collapse font-body text-body-md max-md:block">
            <thead className="bg-surface-muted max-md:hidden">
              <tr>
                {[L('Mã đơn', 'Order'), L('Mô tả', 'Description'), L('Báo đã giao', 'Delivered'), L('Quyết toán', 'Settled'), L('Kết quả', 'Result'), L('Ghi có cho bạn', 'Credited to you')].map((h, i) => (
                  <th key={h} scope="col" className={cx('px-3 first:pl-5 last:pr-5 py-2.5 font-medium text-label-md text-on-surface-muted', i === 5 && 'text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border max-md:block">
              {orders.map((o) => (
                <HistoryRow key={o.orderId.toString()} order={o} />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  )
}

function HistoryRow({ order }: { order: OrderDetails }) {
  const settledAt = useSettledAt(order)
  const credit = settlement(order).shipper
  return (
    <tr className="max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-md max-md:gap-y-1 max-md:px-md max-md:py-3">
      <td className="md:pl-5 md:pr-3 md:py-3 font-mono text-mono-sm text-on-surface-muted">{orderCode(order.orderId)}</td>
      <td className="md:px-3 md:py-3 max-md:col-span-2 max-md:order-3 max-md:font-semibold">{order.metadataURI || '—'}</td>
      <td className="md:px-3 md:py-3 max-md:hidden whitespace-nowrap">{formatDate(order.deliveredAt)}</td>
      <td className="md:px-3 md:py-3 max-md:order-4 max-md:text-body-sm max-md:text-on-surface-muted whitespace-nowrap">{settledAt === null ? '—' : formatDate(settledAt)}</td>
      <td className="md:px-3 md:py-3 max-md:text-right"><StatusBadge order={order} /></td>
      <td className={cx('md:pl-3 md:pr-5 md:py-3 max-md:order-5 text-right font-mono text-mono-md whitespace-nowrap', credit > 0n ? 'text-success' : 'text-on-surface-muted')}>{credit > 0n ? `+${formatEth(credit)}` : formatEth(0n)}</td>
    </tr>
  )
}

function Earnings({ contract, history, locked, activeCount }: { contract: DeliveryHook; history: OrderDetails[]; locked: bigint; activeCount: number }) {
  // Vi quan tri con duoc ghi co phi nen tang nen khong suy ra duoc khoan da rut.
  const withdrawn = sameAddress(contract.walletAddress, contract.ownerAddress) ? null : totalWithdrawn(contract.allOrders, contract.walletAddress, contract.withdrawable)
  const credited = history.filter((o) => settlement(o).shipper > 0n)
  const figure = (label: string, value: string, note: string, strong?: boolean) => (
    <div className="p-md lg:p-5 flex flex-col gap-1">
      <dt className="font-body text-label-md text-on-surface-muted">{label}</dt>
      <dd className={cx('m-0 font-mono tabular-nums', strong ? 'text-headline-lg text-success' : 'text-headline-md text-on-surface')}>{value}</dd>
      <dd className="m-0 font-body text-body-sm text-on-surface-muted">{note}</dd>
    </div>
  )
  return (
    <main className="flex-1 md:min-h-0 md:overflow-y-auto p-md lg:p-lg">
      <div className="mx-auto max-w-[1200px] flex flex-col gap-md lg:gap-5">
        <section className="bg-surface border border-border rounded-md">
          <dl className="m-0 grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">
            {figure(L('Đang khóa trong đơn', 'Locked in orders'), formatEth(locked), L(`${activeCount} đơn chưa quyết toán`, `${activeCount} unsettled orders`))}
            {figure(term.withdrawable, formatEthOrDash(contract.withdrawable), L('Đã ghi có, chưa về ví', 'Credited, not in your wallet yet'), true)}
            {figure(L('Đã rút về ví', 'Withdrawn to wallet'), formatEthOrDash(withdrawn), L('Tổng đã ghi có trừ số dư còn lại', 'Total credited minus the remaining balance'))}
          </dl>
          <div className="border-t border-border p-md lg:px-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <p className="font-body text-body-md text-on-surface-muted">{L('Rút chuyển toàn bộ số dư có thể rút về ví đang kết nối.', 'Withdrawing sends the full Withdrawable Balance to the connected wallet.')}</p>
            <Button size="lg" disabled={!contract.withdrawable || contract.writeBlocked} onClick={() => contract.withdraw()}>
              {contract.busyAction === 'withdraw' ? term.sending : L(`Rút toàn bộ ${formatEthOrDash(contract.withdrawable)}`, `Withdraw ${formatEthOrDash(contract.withdrawable)}`)}
            </Button>
          </div>
        </section>
        <Card title={L('Các khoản đã ghi có', 'Credited payouts')}>
          {credited.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-muted">{L('Chưa có khoản nào được ghi có.', 'Nothing has been credited yet.')}</p>
          ) : (
            <ul className="divide-y divide-border">
              {credited.map((o) => (
                <li key={o.orderId.toString()} className="py-3 first:pt-0 last:pb-0 flex items-baseline justify-between gap-md">
                  <span className="min-w-0">
                    <span className="block font-body text-body-md text-on-surface">{o.metadataURI || '—'}</span>
                    <span className="block font-body text-body-sm text-on-surface-muted">
                      <Mono>{orderCode(o.orderId)}</Mono> · {settlement(o).text}
                    </span>
                  </span>
                  <span className="font-mono text-mono-md text-success whitespace-nowrap">+{formatEth(settlement(o).shipper)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  )
}
