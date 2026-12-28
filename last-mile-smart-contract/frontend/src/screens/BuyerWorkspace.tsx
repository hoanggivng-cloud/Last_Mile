import { useMemo, useState } from 'react'
import { isAddress, parseEther } from 'viem'
import { sameAddress, type DeliveryHook, type OrderDetails } from '../hooks/useDeliveryContract'
import { formatEth, formatEthOrDash, formatPercentBps, orderCode } from '../lib/format'
import { L, term } from '../lib/i18n'
import { grossAmount, isActive, orderHint, statusFilterOptions } from '../lib/orderModel'
import { ActionPanel, Deadlines, DisputeComparison, EscrowLedger, LifecycleRail, OrderHeading, Participants, TimelineTable } from '../components/OrderPanels'
import { OrderListItem } from '../components/OrderListItem'
import { DetailBody, Fact, MasterDetail, Tabs, WithdrawFact, WorkspaceBar } from '../components/Workspace'
import { Button, Dialog, EmptyState, Mono, TextField } from '../components/ui'
import { needsAttention } from '../lib/workspaceModel'

const MIN_ORDER_WEI = 10_000n

type Group = 'all' | 'attention' | 'active' | 'closed'

export function BuyerWorkspace({ contract, createOpen, setCreateOpen }: { contract: DeliveryHook; createOpen: boolean; setCreateOpen: (v: boolean) => void }) {
  const orders = useMemo(() => [...contract.buyerOrders].sort((a, b) => Number(b.orderId - a.orderId)), [contract.buyerOrders])
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<Group>('all')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedId, setSelectedId] = useState<bigint | 'newest' | null>(null)
  const [showDetail, setShowDetail] = useState(false)

  const ctx = { wallet: contract.walletAddress, now: contract.nowSec }
  const attention = (o: OrderDetails) => needsAttention(o, 'buyer', ctx)
  const inGroup: Record<Group, (o: OrderDetails) => boolean> = { all: () => true, attention, active: isActive, closed: (o) => !isActive(o) }
  const q = query.trim().toLowerCase()
  const filtered = orders.filter(
    (o) =>
      inGroup[group](o) &&
      (statusFilter === 'ALL' || o.status === Number(statusFilter)) &&
      (!q ||
        orderCode(o.orderId).toLowerCase().includes(q) ||
        o.orderId.toString() === q.replace('#', '') ||
        o.metadataURI.toLowerCase().includes(q)),
  )
  // Mac dinh mo don dang cho Nguoi mua hanh dong; vua tao don thi mo don moi nhat.
  const selected = selectedId === 'newest' ? orders[0] : (orders.find((o) => o.orderId === selectedId) ?? filtered.find(attention) ?? filtered[0] ?? orders[0])
  const locked = orders.filter(isActive).reduce((sum, o) => sum + o.amount, 0n)
  const createButton = (
    <Button onClick={() => setCreateOpen(true)} disabled={contract.paused || contract.writeBlocked}>
      {L('Tạo đơn hàng', 'Create order')}
    </Button>
  )

  return (
    <>
      <WorkspaceBar
        hideOnPhone={showDetail && orders.length > 0}
        title={L('Đơn hàng của bạn', 'Your orders')}
        facts={
          <>
            <Fact label={L('Đang ký quỹ', 'In escrow')}>{formatEth(locked)}</Fact>
            <WithdrawFact contract={contract} />
          </>
        }
        action={createButton}
      />
      {orders.length === 0 ? (
        <main className="flex-1 p-md lg:p-xl">
          <section className="mx-auto max-w-[40rem] py-xl flex flex-col items-start gap-md">
            <h2 className="font-body text-headline-md">{L('Bạn chưa có đơn hàng nào', 'You have no orders yet')}</h2>
            <p className="font-body text-body-lg text-on-surface-muted">
              {L(
                'Tạo đơn để nạp phí dịch vụ giao hàng vào ký quỹ. Người bán sẽ phân công Người giao hàng, và tiền chỉ được giải ngân khi bạn xác nhận hoặc theo quy tắc quá hạn.',
                'Create an order to deposit the Delivery Service Fee into escrow. The Seller assigns a Shipper, and funds are released only when you confirm or by the timeout rules.',
              )}
            </p>
            {createButton}
          </section>
        </main>
      ) : (
        <MasterDetail
          showDetail={showDetail}
          onBack={() => setShowDetail(false)}
          backLabel={L('Danh sách đơn', 'All orders')}
          list={
            <>
              <div className="px-md pt-3 border-b border-border flex flex-col gap-1">
                <div className="flex gap-2">
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label={L('Tìm đơn hàng', 'Search orders')}
                    placeholder={L('Tìm mã đơn, mô tả', 'Search orders')}
                    className="flex-1 min-w-0 min-h-11 md:min-h-10 px-3 rounded-sm bg-surface border border-border-strong font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value)
                      setGroup('all')
                    }}
                    aria-label={L('Lọc theo trạng thái', 'Filter by status')}
                    className="w-[8.5rem] shrink-0 min-h-11 md:min-h-10 px-2 rounded-sm bg-surface border border-border-strong font-body text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    <option value="ALL">{L('Mọi trạng thái', 'Any status')}</option>
                    {statusFilterOptions().map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <Tabs<Group>
                  label={L('Lọc đơn hàng', 'Filter orders')}
                  className="!gap-2.5 [&>button]:!text-label-md"
                  value={group}
                  onChange={(g) => {
                    setGroup(g)
                    setStatusFilter('ALL')
                  }}
                  items={[
                    { key: 'all', label: L('Tất cả', 'All'), count: orders.length },
                    { key: 'attention', label: L('Cần xử lý', 'To do'), count: orders.filter(attention).length, alert: true },
                    { key: 'active', label: L('Đang chạy', 'Active') },
                    { key: 'closed', label: L('Đã xong', 'Closed') },
                  ]}
                />
              </div>
              <div className="flex-1 md:min-h-0 md:overflow-y-auto divide-y divide-border">
                {filtered.length === 0 ? <EmptyState>{L('Không có đơn hàng phù hợp.', 'No matching orders.')}</EmptyState> : null}
                {filtered.map((o) => (
                  <OrderListItem
                    key={o.orderId.toString()}
                    order={o}
                    now={contract.nowSec}
                    attention={attention(o)}
                    active={selected?.orderId === o.orderId}
                    amount={grossAmount(o)}
                    onClick={() => {
                      setSelectedId(o.orderId)
                      setShowDetail(true)
                    }}
                  />
                ))}
              </div>
            </>
          }
          detail={
            selected ? (
              <DetailBody key={selected.orderId.toString()}>
                <OrderHeading order={selected} amountLabel={term.serviceFee} amount={grossAmount(selected)} />
                <ActionPanel contract={contract} order={selected} role="buyer" hint={orderHint(selected, 'buyer')} />
                <div className="grid gap-md lg:gap-5 @min-[940px]:grid-cols-[minmax(0,1fr)_320px] items-start">
                  <div className="flex flex-col gap-md lg:gap-5 min-w-0">
                    <LifecycleRail order={selected} />
                    <EscrowLedger order={selected} />
                    <DisputeComparison order={selected} />
                  </div>
                  <div className="flex flex-col gap-md lg:gap-5 min-w-0">
                    <Deadlines order={selected} now={contract.nowSec} />
                    <Participants order={selected} you="buyer" />
                  </div>
                </div>
                <TimelineTable order={selected} />
              </DetailBody>
            ) : null
          }
        />
      )}
      <CreateOrderDialog
        contract={contract}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setSelectedId('newest')
          setGroup('all')
          setStatusFilter('ALL')
          setQuery('')
          setShowDetail(true)
        }}
      />
    </>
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
            ? L('Số tiền quá nhỏ, hợp đồng không chấp nhận.', 'This amount is too small for the contract.')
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
        label={L('Mô tả đơn hàng (công khai trên chuỗi khối)', 'Order description (public on the blockchain)')}
        value={description}
        onChange={setDescription}
        placeholder={L('vd: Giao kiện hồ sơ đến 18 Hai Bà Trưng, Q.1', 'e.g. Document parcel to 18 Hai Ba Trung, District 1')}
        error={submitted ? errors.description : undefined}
      />
      <TextField label={L('Phí dịch vụ giao hàng (ETH), không gồm tiền hàng', 'Delivery Service Fee (ETH), goods value not included')} mono value={amount} onChange={setAmount} error={submitted ? errors.amount : undefined} />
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
