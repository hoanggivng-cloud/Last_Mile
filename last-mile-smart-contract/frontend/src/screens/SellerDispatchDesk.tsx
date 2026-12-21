import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { cx } from '../lib/cx'
import { useMemo, useState } from 'react'
import { isAddress } from 'viem'
import { OrderStatus, sameAddress, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { formatDateTime, formatEth, orderCode, shortAddress } from '../lib/format'
import { grossAmount, orderActions, statusLabel } from '../lib/orderModel'
import { L, term } from '../lib/i18n'
import { Deadlines } from '../components/OrderPanels'
import { Button, EmptyState, Mono, Row, StatusBadge, TextField } from '../components/ui'

type Stage = 'CREATED' | 'ASSIGNED' | 'IN_TRANSIT' | 'DELIVERED' | 'ARCHIVE'

const STAGES: { key: Stage; label: () => string; match: (o: OrderDetails) => boolean }[] = [
  { key: 'CREATED', label: () => statusLabel(OrderStatus.CREATED), match: (o) => o.status === OrderStatus.CREATED },
  { key: 'ASSIGNED', label: () => statusLabel(OrderStatus.ASSIGNED), match: (o) => o.status === OrderStatus.ASSIGNED },
  { key: 'IN_TRANSIT', label: () => statusLabel(OrderStatus.IN_TRANSIT), match: (o) => o.status === OrderStatus.IN_TRANSIT },
  { key: 'DELIVERED', label: () => statusLabel(OrderStatus.DELIVERED), match: (o) => o.status === OrderStatus.DELIVERED },
  {
    key: 'ARCHIVE',
    label: () => L('Hoàn thành & ngoại lệ', 'Completed & exceptions'),
    match: (o) => ([OrderStatus.CONFIRMED, OrderStatus.COMPLETED, OrderStatus.DISPUTED, OrderStatus.CANCELLED, OrderStatus.SPLIT] as number[]).includes(o.status),
  },
]

export function SellerDispatchDesk({ contract }: { contract: DeliveryHook }) {
  const orders = useMemo(() => [...contract.sellerOrders].sort((a, b) => Number(b.orderId - a.orderId)), [contract.sellerOrders])
  const [chosenStage, setStage] = useState<Stage | null>(null)
  // Mac dinh mo giai doan dau tien con viec can xu ly.
  const stage: Stage = chosenStage ?? STAGES.find((s) => s.key !== 'ARCHIVE' && orders.some(s.match))?.key ?? 'CREATED'
  const [view, setView] = useState<'queue' | 'table'>('queue')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<bigint | null>(null)

  const stageDef = STAGES.find((s) => s.key === stage)!
  const q = query.trim().toLowerCase()
  const items = orders.filter(
    (o) =>
      stageDef.match(o) &&
      (!q ||
        orderCode(o.orderId).toLowerCase().includes(q) ||
        o.buyer.toLowerCase().includes(q) ||
        o.shipper.toLowerCase().includes(q) ||
        o.metadataURI.toLowerCase().includes(q)),
  )
  const selected = items.find((o) => o.orderId === selectedId) ?? items[0]

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="bg-surface border-b border-border px-md py-sm flex flex-wrap items-center justify-between gap-md">
        <div className="flex flex-wrap items-center gap-xs" role="tablist" aria-label={L('Hàng đợi theo giai đoạn', 'Queue by stage')}>
          {STAGES.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={stage === s.key}
              onClick={() => {
                setStage(s.key)
                setSelectedId(null)
              }}
              className={cx(
                'px-sm py-1.5 rounded-sm font-body text-label-md',
                stage === s.key ? 'bg-primary text-on-primary' : 'bg-surface-muted text-on-surface hover:bg-border',
              )}
            >
              {s.label()} ({orders.filter(s.match).length})
            </button>
          ))}
        </div>
        <div className="flex items-center gap-sm">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L('Tìm mã đơn hoặc ví…', 'Search order ID or wallet…')}
            className="px-3 py-1 rounded-sm bg-background border border-border font-body text-body-md w-52 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <div className="flex border border-border rounded-sm overflow-hidden">
            {(['queue', 'table'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cx('px-sm py-1 font-body text-label-md', view === v ? 'bg-primary text-on-primary' : 'bg-surface text-on-surface hover:bg-surface-muted')}
              >
                {v === 'queue' ? L('Hàng đợi', 'Queue') : L('Bảng dữ liệu', 'Table')}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <main className="flex-1 p-md overflow-y-auto">
          {items.length === 0 ? (
            <div className="bg-surface border border-border rounded-md">
              <EmptyState>{L(`Không có đơn nào ở giai đoạn “${stageDef.label()}”.`, `No orders in “${stageDef.label()}”.`)}</EmptyState>
            </div>
          ) : view === 'queue' ? (
            <div className="flex flex-col gap-sm">
              {items.map((o) => (
                <button
                  key={o.orderId.toString()}
                  type="button"
                  onClick={() => setSelectedId(o.orderId)}
                  className={cx(
                    'w-full text-left bg-surface border rounded-md p-md flex items-center justify-between gap-md hover:bg-surface-muted/50',
                    selected?.orderId === o.orderId ? 'border-primary' : 'border-border',
                  )}
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-sm">
                      <span className="font-mono text-title-md text-on-surface">{orderCode(o.orderId)}</span>
                      <StatusBadge order={o} />
                    </div>
                    <span className="font-body text-body-md text-on-surface truncate">{o.metadataURI || '—'}</span>
                    <Mono className="text-on-surface-muted">
                      {term.buyer}: {shortAddress(o.buyer)} · {term.shipper}:{' '}
                      {o.status === OrderStatus.CREATED ? L('Chưa phân công', 'Not assigned') : shortAddress(o.shipper)}
                    </Mono>
                  </div>
                  <div className="text-right shrink-0">
                    <Mono className="text-mono-md text-on-surface block">{formatEth(grossAmount(o))}</Mono>
                    <Mono className="text-on-surface-muted">{formatDateTime(o.createdAt)}</Mono>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-surface border border-border rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    {[L('Mã đơn hàng', 'Order ID'), term.buyer, term.shipper, L('Trạng thái', 'Status'), term.serviceFee].map((h, i) => (
                      <th key={h} className={cx('px-md py-2.5 font-body text-label-md text-on-surface-muted', i === 4 && 'text-right')}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((o) => (
                    <tr
                      key={o.orderId.toString()}
                      onClick={() => setSelectedId(o.orderId)}
                      className={cx('cursor-pointer', selected?.orderId === o.orderId ? 'bg-surface-muted' : 'hover:bg-background')}
                    >
                      <td className="px-md py-2.5 font-mono text-mono-md">{orderCode(o.orderId)}</td>
                      <td className="px-md py-2.5 font-mono text-mono-sm">{shortAddress(o.buyer)}</td>
                      <td className="px-md py-2.5 font-mono text-mono-sm">{o.status === OrderStatus.CREATED ? '—' : shortAddress(o.shipper)}</td>
                      <td className="px-md py-2.5">
                        <StatusBadge order={o} />
                      </td>
                      <td className="px-md py-2.5 font-mono text-mono-md text-right tabular-nums">{formatEth(grossAmount(o))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>

        <aside className="lg:w-[440px] shrink-0 bg-surface border-t lg:border-t-0 lg:border-l border-border p-lg flex flex-col gap-md overflow-y-auto">
          {selected ? (
            <DispatchPanel
              key={selected.orderId.toString()}
              contract={contract}
              order={selected}
              onAssigned={() => {
                setStage('ASSIGNED')
                setSelectedId(selected.orderId)
              }}
            />
          ) : <EmptyState>{L('Chọn một đơn để xem hồ sơ điều phối.', 'Select an order to open its dispatch file.')}</EmptyState>}
        </aside>
      </div>
    </div>
  )
}

function DispatchPanel({ contract, order, onAssigned }: { contract: DeliveryHook; order: OrderDetails; onAssigned: () => void }) {
  const [shipper, setShipper] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const { open, dialog } = useOrderActionDialog(contract)
  const isCreated = order.status === OrderStatus.CREATED
  const busy = contract.busyAction !== null
  const actions = orderActions(order, 'seller', { wallet: contract.walletAddress, now: contract.nowSec })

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
    <>
      <div className="flex flex-col gap-md">
        <div className="flex items-center justify-between pb-sm border-b border-border">
          <div>
            <span className="font-body text-label-md text-on-surface-muted">{L('Hồ sơ điều phối', 'Dispatch file')}</span>
            <h2 className="font-mono text-headline-md text-on-surface">{orderCode(order.orderId)}</h2>
          </div>
          <StatusBadge order={order} size="md" />
        </div>

        <div className="divide-y divide-border font-body text-body-md">
          <Row label={term.buyer}>
            <Mono title={order.buyer}>{shortAddress(order.buyer)}</Mono>
          </Row>
          <Row label={L('Ngày tạo', 'Created')}>
            <Mono>{formatDateTime(order.createdAt)}</Mono>
          </Row>
          <Row label={term.serviceFee}>
            <Mono className="text-mono-md">{formatEth(grossAmount(order))}</Mono>
          </Row>
          <Row label={L('Ký quỹ ròng cho Người giao hàng', 'Net Escrow for the Shipper')}>
            <Mono className="text-on-surface-muted">{formatEth(order.amount)}</Mono>
          </Row>
          <div className="py-2 flex flex-col gap-1">
            <span className="text-on-surface-muted">{L('Mô tả giao nhận', 'Delivery description')}</span>
            <span className="text-on-surface break-all">{order.metadataURI || '—'}</span>
          </div>
        </div>

        {isCreated ? (
          <div className="p-md rounded-sm bg-background border border-border flex flex-col gap-sm">
            <h3 className="font-body text-title-md text-on-surface">{L('Phân công Người giao hàng', 'Assign Shipper')}</h3>
            <TextField label={L('Địa chỉ ví Người giao hàng', 'Shipper wallet address')} mono value={shipper} onChange={setShipper} placeholder="0x..." error={submitted ? shipperError : undefined} />
            <p className="font-body text-body-sm text-on-surface-muted">
              {L(
                'Người bán không nhận phí dịch vụ giao hàng. Sau khi phân công, Người giao hàng có 24 giờ để nhận việc.',
                'The Seller does not receive the Delivery Service Fee. After assignment, the Shipper has 24 hours to accept.',
              )}
            </p>
            {contract.paused ? (
              <p className="font-body text-body-sm text-warning">{L('Hợp đồng đang tạm dừng — chưa thể phân công.', 'The contract is paused — assignment is unavailable.')}</p>
            ) : null}
          </div>
        ) : (
          <div className="p-md rounded-sm bg-surface-muted border border-border flex flex-col gap-1">
            <span className="font-body text-title-md text-on-surface">{L('Người giao hàng đã phân công', 'Assigned Shipper')}</span>
            <Mono className="text-on-surface" title={order.shipper}>
              {order.shipper}
            </Mono>
            <span className="font-body text-body-sm text-on-surface-muted">
              {L('Không thể đổi Người giao hàng sau khi đơn rời trạng thái Chờ phân công.', 'The Shipper cannot be changed once the order leaves Awaiting assignment.')}
            </span>
          </div>
        )}

        {!isCreated ? <Deadlines order={order} now={contract.nowSec} /> : null}
      </div>

      <div className="pt-md border-t border-border flex flex-col gap-sm">
        {isCreated ? (
          <Button size="lg" className="w-full" onClick={assign} disabled={busy || contract.paused}>
            {contract.busyAction === `assign-${order.orderId}` ? term.sending : L('Xác nhận phân công', 'Confirm assignment')}
          </Button>
        ) : null}
        {actions.map((a) => (
          <Button
            key={a.kind}
            variant={a.variant === 'primary' ? 'primary' : a.variant}
            className="w-full"
            disabled={Boolean(a.disabledReason) || busy}
            title={a.disabledReason}
            onClick={() => open(order, a)}
          >
            {a.label}
            {a.disabledReason ? <span className="text-body-sm">({a.disabledReason})</span> : null}
          </Button>
        ))}
      </div>
      {dialog}
    </>
  )
}
