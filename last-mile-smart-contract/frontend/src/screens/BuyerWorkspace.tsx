import { cx } from '../lib/cx'
import { useMemo, useState } from 'react'
import { isAddress, parseEther } from 'viem'
import { sameAddress, type DeliveryHook } from '../hooks/useDeliveryContract'
import { formatDate, formatDateTime, formatEth, formatEthOrDash, formatPercentBps, orderCode } from '../lib/format'
import { L, term } from '../lib/i18n'
import { grossAmount, isActive, orderHint, statusFilterOptions } from '../lib/orderModel'
import { ActionDock, Deadlines, DisputeSubmissions, EscrowFlow, LifecycleRail, Participants, TimelineTable } from '../components/OrderPanels'
import { Button, Dialog, EmptyState, Mono, StatusBadge, TextField } from '../components/ui'

const MIN_ORDER_WEI = 10_000n

export function BuyerWorkspace({ contract, createOpen, setCreateOpen }: { contract: DeliveryHook; createOpen: boolean; setCreateOpen: (v: boolean) => void }) {
  const orders = useMemo(() => [...contract.buyerOrders].sort((a, b) => Number(b.orderId - a.orderId)), [contract.buyerOrders])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedId, setSelectedId] = useState<bigint | null>(null)

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== Number(statusFilter)) return false
    const q = query.trim().toLowerCase()
    if (!q) return true
    return orderCode(o.orderId).toLowerCase().includes(q) || o.orderId.toString() === q.replace('#', '') || o.metadataURI.toLowerCase().includes(q)
  })
  const selected = orders.find((o) => o.orderId === selectedId) ?? filtered[0] ?? orders[0]
  const locked = orders.filter(isActive).reduce((sum, o) => sum + o.amount, 0n)

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <aside className="lg:w-[380px] shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-border flex flex-col">
        <div className="p-md border-b border-border flex flex-col gap-sm">
          <div className="flex items-center justify-between">
            <h1 className="font-body text-title-lg text-on-surface">{L('Hồ sơ giao hàng', 'Delivery files')} ({orders.length})</h1>
            <Mono className="text-on-surface-muted">{L('Đang khóa', 'Locked')}: {formatEth(locked)}</Mono>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L('Tìm mã đơn (#DE-0001) hoặc mô tả', 'Search order ID (#DE-0001) or description')}
            className="w-full px-3 py-1.5 rounded-sm bg-background border border-border font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={L('Lọc theo trạng thái', 'Filter by status')}
            className="w-full px-2.5 py-1.5 rounded-sm bg-background border border-border font-body text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          >
            <option value="ALL">{L('Tất cả trạng thái', 'All statuses')}</option>
            {statusFilterOptions().map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 divide-y divide-border overflow-y-auto max-h-[40vh] lg:max-h-none">
          {filtered.length === 0 ? (
            <EmptyState>{orders.length === 0
                ? L('Bạn chưa có đơn nào. Bấm “Tạo đơn hàng” để bắt đầu.', 'You have no orders yet. Click “Create order” to start.')
                : L('Không có đơn hàng phù hợp.', 'No matching orders.')}</EmptyState>
          ) : (
            filtered.map((o) => (
              <button
                key={o.orderId.toString()}
                type="button"
                onClick={() => setSelectedId(o.orderId)}
                className={cx(
                  'w-full text-left p-md flex flex-col gap-1 transition-colors',
                  selected?.orderId === o.orderId ? 'bg-surface-muted border-l-2 border-l-primary' : 'bg-surface hover:bg-background',
                )}
              >
                <div className="flex items-center justify-between gap-sm">
                  <span className="font-mono text-title-md text-on-surface">{orderCode(o.orderId)}</span>
                  <StatusBadge order={o} />
                </div>
                <span className="font-body text-body-sm text-on-surface-muted line-clamp-1">{o.metadataURI || '—'}</span>
                <div className="flex items-center justify-between pt-0.5">
                  <Mono className="text-on-surface-muted">{formatDate(o.createdAt)}</Mono>
                  <Mono className="text-on-surface">{formatEth(grossAmount(o))}</Mono>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Khong dat overflow o day: ActionDock dung sticky theo cuon trang. */}
      <main className="flex-1 min-w-0 bg-background p-md lg:p-lg flex flex-col gap-md">
        {selected ? (
          <>
            <section className="bg-surface border border-border rounded-md p-md flex flex-wrap items-center justify-between gap-md">
              <div className="flex flex-col gap-xs min-w-0">
                <div className="flex items-center gap-sm">
                  <h2 className="font-mono text-headline-md text-on-surface">{orderCode(selected.orderId)}</h2>
                  <StatusBadge order={selected} size="md" />
                </div>
                <p className="font-body text-body-md text-on-surface-muted break-all">{selected.metadataURI || '—'}</p>
              </div>
              <div className="flex items-center gap-lg text-right">
                <div>
                  <span className="font-body text-label-md text-on-surface-muted block">{L('Ngày tạo đơn', 'Created')}</span>
                  <Mono className="text-mono-md text-on-surface">{formatDateTime(selected.createdAt)}</Mono>
                </div>
                <div>
                  <span className="font-body text-label-md text-on-surface-muted block">{term.serviceFee}</span>
                  <Mono className="text-mono-md text-on-surface">{formatEth(grossAmount(selected))}</Mono>
                </div>
              </div>
            </section>
            <LifecycleRail order={selected} />
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-md">
              <Participants order={selected} you="buyer" />
              <Deadlines order={selected} now={contract.nowSec} />
            </section>
            <EscrowFlow order={selected} />
            <DisputeSubmissions order={selected} />
            <TimelineTable order={selected} />
            <ActionDock contract={contract} order={selected} role="buyer" hint={orderHint(selected, 'buyer')} />
          </>
        ) : (
          <section className="bg-surface border border-border rounded-md p-xl flex flex-col items-center gap-md text-center">
            <h2 className="font-body text-title-lg">{L('Chưa có hồ sơ giao hàng', 'No delivery files yet')}</h2>
            <p className="font-body text-body-md text-on-surface-muted max-w-[28rem]">
              {L(
                'Tạo đơn để nạp phí dịch vụ giao hàng vào ký quỹ. Người bán sẽ phân công Người giao hàng, và tiền chỉ được giải ngân khi bạn xác nhận hoặc theo quy tắc quá hạn.',
                'Create an order to deposit the Delivery Service Fee into escrow. The Seller assigns a Shipper, and funds are released only when you confirm or by the timeout rules.',
              )}
            </p>
            <Button onClick={() => setCreateOpen(true)} disabled={contract.paused || contract.writeBlocked}>
              {L('Tạo đơn hàng', 'Create order')}
            </Button>
          </section>
        )}
      </main>

      <CreateOrderDialog contract={contract} open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => setSelectedId(null)} />
    </div>
  )
}

function CreateOrderDialog({ contract, open, onClose, onCreated }: { contract: DeliveryHook; open: boolean; onClose: () => void; onCreated: () => void }) {
  const [seller, setSeller] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('0.01')
  const [submitted, setSubmitted] = useState(false)

  let amountWei: bigint | null = null
  try {
    amountWei = amount.trim() ? parseEther(amount.trim()) : null
  } catch {
    amountWei = null
  }
  // parseEther lam tron phan le qua 18 chu so: tu choi thay vi am tham doi so tien.
  const tooPrecise = /\.\d{19,}$/.test(amount.trim())
  const feeRate = contract.platformFeeRate
  const fee = amountWei !== null && feeRate !== null ? (amountWei * feeRate) / 10_000n : null

  const errors = {
    seller: !isAddress(seller.trim())
      ? L('Địa chỉ ví không hợp lệ.', 'Invalid wallet address.')
      : sameAddress(seller.trim(), contract.walletAddress)
        ? L('Người bán phải khác ví của bạn.', 'The Seller must be a different wallet from yours.')
        : undefined,
    description: description.trim() ? undefined : L('Nhập mô tả hoặc mã tham chiếu đơn.', 'Enter a description or order reference.'),
    amount:
      amountWei === null
        ? L('Số tiền không hợp lệ.', 'Invalid amount.')
        : tooPrecise
          ? L('ETH chỉ có tối đa 18 chữ số thập phân.', 'ETH supports at most 18 decimal places.')
          : amountWei < MIN_ORDER_WEI
            ? L('Dưới mức tối thiểu của hợp đồng (10 000 wei).', 'Below the contract minimum (10,000 wei).')
            : undefined,
  }
  const valid = !errors.seller && !errors.description && !errors.amount
  const busy = contract.busyAction !== null

  const submit = async () => {
    setSubmitted(true)
    if (!valid || amountWei === null) return
    const ok = await contract.createOrder(seller.trim(), description.trim(), amount.trim())
    if (ok) {
      setSeller('')
      setDescription('')
      setSubmitted(false)
      onCreated()
      onClose()
    }
  }

  return (
    <Dialog
      open={open}
      title={L('Tạo đơn giao hàng và nạp ký quỹ', 'Create delivery order and fund escrow')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {L('Quay lại', 'Back')}
          </Button>
          <Button onClick={submit} disabled={contract.writeBlocked || contract.paused}>
            {busy ? term.sending : L(`Nạp ký quỹ ${amountWei !== null ? formatEth(amountWei) : ''}`, `Fund escrow ${amountWei !== null ? formatEth(amountWei) : ''}`)}
          </Button>
        </>
      }
    >
      {contract.paused ? (
        <p className="p-sm rounded-sm bg-warning-container text-on-warning-container border border-border font-body text-body-sm">
          {L('Hợp đồng đang tạm dừng — không thể tạo đơn mới.', 'The contract is paused — new orders cannot be created.')}
        </p>
      ) : null}
      <TextField label={L('Địa chỉ ví Người bán', 'Seller wallet address')} mono value={seller} onChange={setSeller} placeholder="0x..." error={submitted ? errors.seller : undefined} />
      <TextField
        label={L('Mô tả / mã tham chiếu đơn hàng (lưu on-chain dạng metadataURI)', 'Description / order reference (stored on-chain as metadataURI)')}
        value={description}
        onChange={setDescription}
        placeholder={L('vd: Giao kiện hồ sơ đến 18 Hai Bà Trưng, Q.1', 'e.g. Document parcel to 18 Hai Ba Trung, District 1')}
        error={submitted ? errors.description : undefined}
      />
      <TextField label={L('Phí dịch vụ giao hàng (ETH) — không bao gồm tiền hàng COD', 'Delivery Service Fee (ETH) — excludes COD goods value')} mono value={amount} onChange={setAmount} error={submitted ? errors.amount : undefined} />
      <div className="p-sm rounded-sm bg-surface-muted border border-border flex flex-col gap-1 font-body text-body-sm">
        <div className="flex justify-between">
          <span className="text-on-surface-muted">
            {term.platformFee} ({feeRate === null ? '—' : formatPercentBps(feeRate)} — {L('không hoàn lại', 'non-refundable')})
          </span>
          <Mono>{formatEthOrDash(fee)}</Mono>
        </div>
        <div className="flex justify-between text-title-md text-on-surface">
          <span>{term.netEscrow}</span>
          <Mono>{formatEthOrDash(amountWei !== null && fee !== null ? amountWei - fee : null)}</Mono>
        </div>
      </div>
    </Dialog>
  )
}
