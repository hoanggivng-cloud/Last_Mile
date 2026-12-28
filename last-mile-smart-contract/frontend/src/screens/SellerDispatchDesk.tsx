import { useMemo, useState } from 'react'
import { isAddress } from 'viem'
import { OrderListItem } from '../components/OrderListItem'
import { ActionPanel, Deadlines, DisputeComparison, LifecycleRail, OrderHeading, TimelineTable } from '../components/OrderPanels'
import { DetailBody, Fact, MasterDetail, Tabs, WorkspaceBar } from '../components/Workspace'
import { Button, Card, EmptyState, Mono, Row, StatusBadge, TextField } from '../components/ui'
import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { OrderStatus, isZeroAddress, sameAddress, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { cx } from '../lib/cx'
import { formatDate, formatEth, orderCode, shortAddress } from '../lib/format'
import { L, term } from '../lib/i18n'
import { grossAmount, isActive, orderActions, orderHint, statusLabel } from '../lib/orderModel'
import { deadlineBrief, needsAttention } from '../lib/workspaceModel'

type View = 'dispatch' | 'disputed' | 'closed' | 'all'
const COLUMNS: number[] = [OrderStatus.CREATED, OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED]
const VIEW_MATCH: Record<View, (o: OrderDetails) => boolean> = {
  dispatch: (o) => COLUMNS.includes(o.status),
  disputed: (o) => o.status === OrderStatus.DISPUTED,
  closed: (o) => !isActive(o),
  all: () => true,
}

export function SellerDispatchDesk({ contract }: { contract: DeliveryHook }) {
  const orders = useMemo(() => [...contract.sellerOrders].sort((a, b) => Number(b.orderId - a.orderId)), [contract.sellerOrders])
  const [view, setView] = useState<View>('dispatch')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<bigint | null>(null)
  const [showDetail, setShowDetail] = useState(false)

  const ctx = { wallet: contract.walletAddress, now: contract.nowSec }
  const q = query.trim().toLowerCase()
  const items = orders.filter(
    (o) =>
      VIEW_MATCH[view](o) &&
      (!q || orderCode(o.orderId).toLowerCase().includes(q) || o.buyer.toLowerCase().includes(q) || o.shipper.toLowerCase().includes(q) || o.metadataURI.toLowerCase().includes(q)),
  )
  // Mac dinh mo don can phan cong truoc, roi den don qua han xu ly duoc.
  const selected = items.find((o) => o.orderId === selectedId) ?? items.find((o) => needsAttention(o, 'seller', ctx)) ?? items[0]
  const count = (v: View) => orders.filter(VIEW_MATCH[v]).length
  const pick = (o: OrderDetails) => {
    setSelectedId(o.orderId)
    setShowDetail(true)
  }
  const item = (o: OrderDetails, card?: boolean) => (
    <OrderListItem
      key={o.orderId.toString()}
      order={o}
      now={contract.nowSec}
      amount={grossAmount(o)}
      active={selected?.orderId === o.orderId}
      attention={o.status !== OrderStatus.CREATED && needsAttention(o, 'seller', ctx)}
      note={o.status === OrderStatus.CREATED ? undefined : `${term.shipper}: ${shortAddress(o.shipper)}`}
      hideStatus={card}
      className={card ? 'xl:bg-surface xl:border xl:border-border xl:rounded-sm' : undefined}
      onClick={() => pick(o)}
    />
  )

  return (
    <>
      <WorkspaceBar
        hideOnPhone={showDetail && Boolean(selected)}
        title={L('Bàn điều phối', 'Dispatch desk')}
        note={L('Người bán phân công giao hàng và không nhận phí dịch vụ giao hàng.', 'The Seller assigns deliveries and does not receive the Delivery Service Fee.')}
        facts={
          <>
            <Fact label={L('Cần phân công', 'To assign')}>{orders.filter((o) => o.status === OrderStatus.CREATED).length}</Fact>
            <Fact label={L('Quá hạn, có thể xử lý', 'Overdue, actionable')}>{orders.filter((o) => o.status !== OrderStatus.CREATED && needsAttention(o, 'seller', ctx)).length}</Fact>
          </>
        }
      >
        <div className="px-md lg:px-lg flex flex-wrap items-center justify-between gap-x-lg">
          <Tabs<View>
            label={L('Nhóm đơn', 'Order groups')}
            value={view}
            onChange={(v) => {
              setView(v)
              setSelectedId(null)
              setShowDetail(false)
            }}
            items={[
              { key: 'dispatch', label: L('Điều phối', 'Dispatch'), count: count('dispatch') },
              { key: 'disputed', label: L('Tranh chấp', 'Disputed'), count: count('disputed') },
              { key: 'closed', label: L('Đã kết thúc', 'Closed'), count: count('closed') },
              { key: 'all', label: L('Tất cả', 'All'), count: count('all') },
            ]}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={L('Tìm đơn hàng', 'Search orders')}
            placeholder={L('Tìm mã đơn, ví, mô tả', 'Search ID, wallet, description')}
            className="w-full md:w-72 min-h-11 md:min-h-9 mb-2 px-3 rounded-sm bg-surface border border-border-strong font-body text-body-md placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </div>
      </WorkspaceBar>
      <MasterDetail
        showDetail={showDetail}
        onBack={() => setShowDetail(false)}
        backLabel={L('Bàn điều phối', 'Dispatch desk')}
        widths="md:grid-cols-[304px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_480px]"
        list={
          view === 'dispatch' ? (
              <div className="flex-1 md:min-h-0 md:overflow-y-auto xl:overflow-visible xl:grid xl:grid-cols-4 xl:gap-md xl:p-lg xl:bg-background">
                {COLUMNS.map((c) => {
                  const queue = items.filter((o) => o.status === c)
                  const first = c === OrderStatus.CREATED
                  return (
                    <section key={c} aria-label={statusLabel(c)} className="min-w-0 xl:flex xl:flex-col xl:min-h-0">
                      <h2 className={cx('flex items-baseline justify-between px-md py-2 bg-surface-muted font-body text-title-md xl:px-0 xl:pt-0 xl:mb-3 xl:bg-transparent xl:border-b-2', first && queue.length > 0 ? 'text-on-surface xl:border-primary' : 'text-on-surface-muted xl:border-border-strong')}>
                        {statusLabel(c)}
                        <span className="font-mono text-mono-md">{queue.length}</span>
                      </h2>
                      <div className="divide-y divide-border xl:divide-y-0 xl:flex-1 xl:min-h-0 xl:overflow-y-auto xl:flex xl:flex-col xl:gap-sm">
                        {queue.length === 0 ? <p className="p-md xl:p-0 font-body text-body-sm text-on-surface-muted">{L('Không có đơn.', 'No orders.')}</p> : queue.map((o) => item(o, true))}
                      </div>
                    </section>
                  )
                })}
              </div>
          ) : items.length === 0 ? (
            <EmptyState>{L('Không có đơn hàng phù hợp.', 'No matching orders.')}</EmptyState>
          ) : (
            <>
              <div className="xl:hidden flex-1 md:min-h-0 md:overflow-y-auto divide-y divide-border">{items.map((o) => item(o))}</div>
              <div className="hidden xl:block flex-1 min-h-0 overflow-auto">
                <table className="w-full text-left border-collapse font-body text-body-md">
                  <thead className="sticky top-0 bg-surface-muted">
                    <tr>
                      {[L('Mã đơn', 'Order'), L('Mô tả', 'Description'), term.buyer, term.shipper, L('Trạng thái', 'Status'), L('Thời hạn', 'Deadline'), term.serviceFee].map((h, i) => (
                        <th key={h} scope="col" className={cx('px-3 first:pl-lg last:pr-lg py-2.5 font-medium text-label-md text-on-surface-muted whitespace-nowrap', i === 6 && 'text-right')}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {items.map((o) => (
                      <tr key={o.orderId.toString()} onClick={() => pick(o)} className={cx('cursor-pointer', selected?.orderId === o.orderId ? 'bg-surface-muted' : 'hover:bg-background')}>
                        <td className="pl-lg pr-3 py-3">
                          <button type="button" className="font-mono text-mono-sm text-primary underline-offset-4 hover:underline">
                            {orderCode(o.orderId)}
                          </button>
                        </td>
                        <td className="px-3 py-3">{o.metadataURI || '—'}</td>
                        <td className="px-3 py-3 font-mono text-mono-sm">{shortAddress(o.buyer)}</td>
                        <td className="px-3 py-3 font-mono text-mono-sm">{shortAddress(o.shipper)}</td>
                        <td className="px-3 py-3"><StatusBadge order={o} /></td>
                        <td className="px-3 py-3 text-on-surface-muted whitespace-nowrap">{deadlineBrief(o, contract.nowSec)?.text ?? formatDate(o.createdAt)}</td>
                        <td className="pl-3 pr-lg py-3 font-mono text-mono-sm text-right whitespace-nowrap">{formatEth(grossAmount(o))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        }
        detail={
          selected ? (
            <DispatchPanel key={selected.orderId.toString()} contract={contract} order={selected} onAssigned={() => pick({ ...selected, status: OrderStatus.ASSIGNED })} />
          ) : (
            <EmptyState>{L('Chọn một đơn để xem hồ sơ điều phối.', 'Select an order to open its dispatch file.')}</EmptyState>
          )
        }
      />
    </>
  )
}

function DispatchPanel({ contract, order, onAssigned }: { contract: DeliveryHook; order: OrderDetails; onAssigned: () => void }) {
  const [shipper, setShipper] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const { open, dialog } = useOrderActionDialog(contract)
  const isCreated = order.status === OrderStatus.CREATED
  const actions = orderActions(order, 'seller', { wallet: contract.walletAddress, now: contract.nowSec })
  // Vi giao hang da tung duoc chinh Nguoi ban nay phan cong, doc tu cac don tren hop dong.
  const known = [...new Set(contract.sellerOrders.map((o) => o.shipper).filter((a) => !isZeroAddress(a) && !sameAddress(a, order.buyer)))].slice(0, 4)

  const shipperError = !isAddress(shipper.trim())
    ? L('Địa chỉ ví không hợp lệ.', 'Invalid wallet address.')
    : sameAddress(shipper.trim(), order.buyer)
      ? L('Người giao hàng phải khác Người mua.', 'The Shipper must be different from the Buyer.')
      : undefined

  const assign = async () => {
    setSubmitted(true)
    if (shipperError) return
    const ok = await contract.assignShipper(order.orderId, shipper.trim())
    if (ok) {
      setShipper('')
      setSubmitted(false)
      onAssigned()
    }
  }

  return (
    <DetailBody>
      <OrderHeading order={order} amountLabel={term.serviceFee} amount={grossAmount(order)} />
      {isCreated ? (
        <section className="bg-surface border border-border-strong border-l-4 border-l-primary rounded-md p-md lg:p-5 flex flex-col gap-3">
          <h3 className="font-body text-title-lg text-on-surface">{L('Phân công Người giao hàng', 'Assign Shipper')}</h3>
          <TextField label={L('Địa chỉ ví Người giao hàng', 'Shipper wallet address')} mono value={shipper} onChange={setShipper} placeholder="0x..." error={submitted ? shipperError : undefined} />
          {known.length > 0 ? (
            <div className="flex flex-wrap items-center gap-sm">
              <span className="font-body text-body-sm text-on-surface-muted">{L('Đã từng phân công:', 'Assigned before:')}</span>
              {known.map((a) => (
                <button key={a} type="button" title={a} onClick={() => setShipper(a)} className="min-h-11 md:min-h-8 px-2 rounded-sm border border-border-strong font-mono text-mono-sm text-primary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {shortAddress(a)}
                </button>
              ))}
            </div>
          ) : null}
          <Button size="lg" onClick={assign} disabled={contract.writeBlocked || contract.paused}>
            {contract.busyAction === `assign-${order.orderId}` ? term.sending : L('Xác nhận phân công', 'Confirm assignment')}
          </Button>
          <p className="font-body text-body-sm text-on-surface-muted">
            {contract.paused
              ? L('Hợp đồng đang tạm dừng nên chưa thể phân công.', 'The contract is paused, so assignment is unavailable.')
              : L('Người giao hàng có 24 giờ để nhận việc. Không đổi được sau khi phân công.', 'The Shipper has 24 hours to accept. This cannot be changed after assignment.')}
          </p>
        </section>
      ) : (
        <ActionPanel contract={contract} order={order} role="seller" hint={orderHint(order, 'seller')} />
      )}
      <LifecycleRail order={order} />
      <Card title={L('Thông tin giao nhận', 'Delivery details')}>
        <div className="divide-y divide-border font-body text-body-md">
          <Row label={term.buyer}><Mono title={order.buyer}>{shortAddress(order.buyer)}</Mono></Row>
          <Row label={term.shipper}>{isCreated ? L('Chưa phân công', 'Not assigned') : <Mono title={order.shipper}>{shortAddress(order.shipper)}</Mono>}</Row>
          <Row label={L('Người giao hàng được hưởng', 'Payable to the Shipper')}><Mono>{formatEth(order.amount)}</Mono></Row>
        </div>
      </Card>
      {isCreated ? null : <Deadlines order={order} now={contract.nowSec} />}
      <DisputeComparison order={order} />
      <TimelineTable order={order} />
      {isCreated
        ? actions.map((a) => (
            <Button key={a.kind} variant="destructiveOutline" className="self-start" disabled={Boolean(a.disabledReason) || contract.writeBlocked} onClick={() => open(order, a)}>
              {a.label}
            </Button>
          ))
        : null}
      {dialog}
    </DetailBody>
  )
}
