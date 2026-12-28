import type { DeliveryHook, OrderDetails } from '../hooks/useDeliveryContract'
import type { ReactNode } from 'react'
import { EVIDENCE_WINDOW, OrderStatus } from '../hooks/useDeliveryContract'
import { formatDateTime, formatDuration, formatEth, formatShortDateTime, orderCode, shortAddress, formatPercentBps } from '../lib/format'
import {
  branchNote,
  deadlineRows,
  disputeOpenedAt,
  grossAmount,
  hadDispute,
  initiatorRole,
  isSettled,
  lifecycleStep,
  lifecycleSteps,
  orderActions,
  roleLabels,
  settlement,
  statusMeta,
  timeline,
  type Role,
  expectedBond,
} from '../lib/orderModel'
import { cx } from '../lib/cx'
import { L, term } from '../lib/i18n'
import { useOrderActionDialog } from '../hooks/useOrderActionDialog'
import { useSettledAt } from '../hooks/useSettledAt'
import { Button, Card, EvidenceRef, Mono, Row, StatusBadge } from './ui'

/** Truc trang thai: cac buoc da qua kem moc thoi gian that; re nhanh thi buoc cuoi la ket cuc thuc te. */
export function LifecycleRail({ order }: { order: OrderDetails }) {
  const settledAt = useSettledAt(order)
  const step = lifecycleStep(order)
  const branch = branchNote(order)
  const times = [order.createdAt, order.assignedAt, order.pickupTime, order.deliveredAt]
  const labels = lifecycleSteps()
  type Node = { label: string; at: bigint | null; state: 'done' | 'current' | 'todo' | 'branch' }
  const nodes: Node[] = branch
    ? [
        ...labels.slice(0, step).map((label, i): Node => ({ label, at: times[i], state: 'done' })),
        {
          label: statusMeta(order).label,
          at: order.status === OrderStatus.DISPUTED ? disputeOpenedAt(order) : settledAt,
          state: order.status === OrderStatus.COMPLETED ? 'done' : 'branch',
        },
      ]
    : labels.map((label, i): Node => ({
        label,
        at: i === 4 ? (step === 5 ? settledAt : 0n) : i < step ? times[i] : 0n,
        state: i + 1 < step || step === 5 ? 'done' : i + 1 === step ? 'current' : 'todo',
      }))
  const line = { done: 'bg-success', current: 'bg-primary', todo: 'bg-border', branch: 'bg-error' }
  const text = { done: 'text-on-surface', current: 'text-primary font-semibold', todo: 'text-on-surface-muted', branch: 'text-error font-semibold' }
  return (
    <Card title={L('Tiến trình đơn hàng', 'Order progress')}>
      <ol className="flex flex-col gap-3 @min-[620px]:flex-row @min-[620px]:gap-sm">
        {nodes.map((n, i) => (
          <li key={n.label} aria-current={n.state === 'current' ? 'step' : undefined} className="flex items-stretch gap-3 @min-[620px]:flex-1 @min-[620px]:flex-col @min-[620px]:gap-2 min-w-0">
            <span aria-hidden="true" className={cx('shrink-0 rounded-sm w-1 @min-[620px]:w-full @min-[620px]:h-1', line[n.state])} />
            <span className="flex-1 min-w-0 flex justify-between gap-sm @min-[620px]:flex-col @min-[620px]:gap-0.5">
              <span className={cx('font-body text-label-md', text[n.state])}>
                {i + 1}. {n.label}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums whitespace-nowrap">{n.at === null || n.at > 0n ? (n.at === null ? '—' : formatShortDateTime(n.at)) : ''}</span>
            </span>
          </li>
        ))}
      </ol>
      {branch ? <p className="font-body text-body-md text-on-surface-muted">{branch}</p> : null}
    </Card>
  )
}

/** So cai: trai la phep tinh tu tien nap ra ky quy rong, phai la tien dang o dau / da ghi co cho ai. */
export function EscrowLedger({ order }: { order: OrderDetails }) {
  const s = settlement(order)
  const settled = isSettled(order)
  const disputed = hadDispute(order)
  const who = initiatorRole(order)
  const line = 'flex items-baseline justify-between gap-md py-2'
  return (
    <Card title={L('Sổ cái ký quỹ', 'Escrow ledger')}>
      <div className="grid gap-md @min-[620px]:grid-cols-2 @min-[620px]:gap-xl">
        <dl className="m-0 font-body text-body-md">
          <div className={line}>
            <dt className="text-on-surface-muted">{L('Người mua nạp (phí dịch vụ giao hàng)', 'Buyer deposit (Delivery Service Fee)')}</dt>
            <dd className="m-0 font-mono text-mono-md whitespace-nowrap">{formatEth(grossAmount(order))}</dd>
          </div>
          <div className={line}>
            <dt className="text-on-surface-muted">{L('Phí nền tảng, không hoàn lại', 'Platform Fee, non-refundable')}</dt>
            <dd className="m-0 font-mono text-mono-md whitespace-nowrap">−{formatEth(order.platformFee)}</dd>
          </div>
          <div className={cx(line, 'border-t border-border-strong text-on-surface font-semibold')}>
            <dt>{term.netEscrow}</dt>
            <dd className="m-0 font-mono text-[16px] leading-6 whitespace-nowrap">{formatEth(order.amount)}</dd>
          </div>
          {disputed ? (
            <div className={line}>
              <dt className="text-on-surface-muted">{L(`Tiền bảo chứng, ${who ? roleLabels[who] : ''} nộp`, `Dispute Bond, posted by the ${who ? roleLabels[who] : ''}`)}</dt>
              <dd className="m-0 font-mono text-mono-md whitespace-nowrap">+{formatEth(order.disputeBond)}</dd>
            </div>
          ) : null}
        </dl>
        <div className={cx('rounded-sm border p-md flex flex-col gap-2 justify-center', settled ? 'bg-success-container border-success/25' : 'bg-background border-border')}>
          <span className="font-body text-label-md text-on-surface-muted">{settled ? L('Kết quả quyết toán', 'Settlement result') : L('Trạng thái khoản tiền', 'Where the money is')}</span>
          {settled ? (
            <>
              {([['shipper', s.shipper], ['buyer', s.buyer]] as [Role, bigint][])
                .filter(([, v]) => v > 0n)
                .map(([r, v]) => (
                  <div key={r} className="flex items-baseline justify-between gap-md">
                    <span className="font-body text-body-md text-on-surface">{L(`Ghi có cho ${roleLabels[r]}`, `Credited to the ${roleLabels[r]}`)}</span>
                    <span className="font-mono text-[16px] leading-6 font-medium text-success whitespace-nowrap">{formatEth(v)}</span>
                  </div>
                ))}
              <p className="font-body text-body-sm text-on-surface-muted">{L('Đã vào số dư có thể rút. Tiền chỉ về ví khi bên nhận bấm Rút.', 'Added to the Withdrawable Balance. Funds reach the wallet only when the recipient withdraws.')}</p>
            </>
          ) : (
            <>
              <span className="font-mono text-headline-md text-on-surface">{formatEth(order.amount + (disputed ? order.disputeBond : 0n))}</span>
              <p className="font-body text-body-sm text-on-surface-muted">
                {s.text}. {L('Chưa ghi có cho bên nào.', 'Not credited to anyone yet.')}
              </p>
            </>
          )}
        </div>
      </div>
    </Card>
  )
}

/** Tieu de ho so: ma don, mo ta va mot so tien chinh theo goc nhin cua vai tro. */
export function OrderHeading({ order, amountLabel, amount }: { order: OrderDetails; amountLabel: string; amount: bigint }) {
  return (
    <div className="flex flex-col gap-3 @min-[620px]:flex-row @min-[620px]:items-end @min-[620px]:justify-between">
      <div className="min-w-0 flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <span className="font-mono text-mono-md text-on-surface-muted">{orderCode(order.orderId)}</span>
          <StatusBadge order={order} size="md" />
        </div>
        <h2 className="font-body text-headline-md text-on-surface break-words">{order.metadataURI || '—'}</h2>
      </div>
      <div className="shrink-0 flex items-baseline justify-between gap-md @min-[620px]:flex-col @min-[620px]:items-end @min-[620px]:gap-0">
        <span className="font-body text-body-sm text-on-surface-muted">{amountLabel}</span>
        <span className="font-mono text-headline-md text-on-surface tabular-nums">{formatEth(amount)}</span>
      </div>
    </div>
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
          <Row key={r.label} label={r.label} tone={cx('font-body text-body-md tabular-nums', toneCls[r.tone])}>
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
    <Card title={L('Lịch sử đơn hàng', 'Order history')}>
      <ol className="divide-y divide-border">
        {timeline(order, settledAt).map((row) => (
          <li key={`${row.at}-${row.text}`} className="py-2 first:pt-0 last:pb-0 flex flex-col gap-0.5">
            <Mono className="text-on-surface-muted">{row.at === null ? '—' : formatDateTime(row.at)}</Mono>
            <span className="font-body text-body-md text-on-surface break-words">{row.text}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** Doi chieu hai ben: cung mot hang la cung mot loai thong tin (subgrid giu thang hang). */
export function DisputeComparison({ order }: { order: OrderDetails }) {
  if (!hadDispute(order)) return null
  const who = initiatorRole(order)
  const cell = 'flex flex-col gap-1 py-3 border-t border-border font-body text-body-md min-w-0'
  const label = 'font-body text-body-sm text-on-surface-muted'
  const side = (role: 'buyer' | 'shipper') => {
    const addr = role === 'buyer' ? order.buyer : order.shipper
    const opened = who === role
    return (
      <article key={role} className="px-md lg:px-5 grid content-start @min-[620px]:row-span-4 @min-[620px]:grid-rows-subgrid gap-y-0 min-w-0">
        <div className="py-3 flex items-baseline justify-between gap-sm">
          <h4 className="font-body text-title-lg text-on-surface">{roleLabels[role]}</h4>
          <Mono className="text-on-surface-muted" title={addr}>
            {shortAddress(addr)}
          </Mono>
        </div>
        <div className={cell}>
          <span className={label}>{L('Vị thế trong tranh chấp', 'Position in the dispute')}</span>
          <span>{opened ? L(`Bên mở tranh chấp, đã nộp bảo chứng ${formatEth(order.disputeBond)}`, `Raised the dispute, posted a ${formatEth(order.disputeBond)} bond`) : L('Bên phản hồi', 'Responding party')}</span>
        </div>
        <div className={cell}>
          <span className={label}>{opened ? L('Lý do mở tranh chấp', 'Dispute reason') : role === 'shipper' ? L('Chứng cứ khi giao hàng', 'Delivery evidence') : L('Nội dung trình bày', 'Statement')}</span>
          {opened ? <span className="break-words">{order.disputeReason}</span> : role === 'shipper' ? <EvidenceRef value={order.proofHash} /> : <span className="text-on-surface-muted">{L('Chỉ trình bày qua chứng cứ', 'Submitted through evidence only')}</span>}
        </div>
        <div className={cell}>
          <span className={label}>{L('Chứng cứ tranh chấp', 'Dispute evidence')}</span>
          <EvidenceRef value={role === 'buyer' ? order.buyerEvidenceHash : order.shipperEvidenceHash} />
          {opened && role === 'shipper' && order.proofHash ? (
            <span className="font-body text-body-sm text-on-surface-muted">
              {L('Chứng cứ khi giao hàng: ', 'Delivery evidence: ')}
              <Mono className="text-on-surface">{order.proofHash}</Mono>
            </span>
          ) : null}
        </div>
      </article>
    )
  }
  return (
    <section className="bg-surface border border-border rounded-md overflow-hidden">
      <div className="px-md lg:px-5 pt-md lg:pt-5 pb-1 flex flex-wrap items-baseline justify-between gap-x-md gap-y-1">
        <h3 className="font-body text-title-lg text-on-surface">{L('Đối chiếu hai bên', 'Both sides')}</h3>
        <span className="font-body text-body-sm text-on-surface-muted">{L('Chứng cứ do các bên tự khai, hệ thống không xác thực.', 'Evidence is self-declared and not verified by the system.')}</span>
      </div>
      <div className="grid grid-cols-1 @min-[620px]:grid-cols-2 @min-[620px]:divide-x divide-border pb-1">{[side('buyer'), side('shipper')]}</div>
    </section>
  )
}

/** Ba chang cua mot tranh chap, theo dung moc 24 gio va 72 gio cua hop dong. */
export function DisputePhases({ order, now }: { order: OrderDetails; now: bigint }) {
  const opened = disputeOpenedAt(order)
  const rulingAt = opened + EVIDENCE_WINDOW
  const end = order.disputeDeadline
  const open = order.status === OrderStatus.DISPUTED
  const phase = !open ? -1 : now < rulingAt ? 0 : now <= end ? 1 : 2
  const cells = [
    { t: L('Nộp chứng cứ', 'Evidence'), d: L(`24 giờ đầu, đến ${formatShortDateTime(rulingAt)}`, `First 24 hours, until ${formatShortDateTime(rulingAt)}`), left: rulingAt - now },
    { t: L('Quản trị viên phân xử', 'Owner ruling'), d: L(`${formatShortDateTime(rulingAt)} đến ${formatShortDateTime(end)}`, `${formatShortDateTime(rulingAt)} to ${formatShortDateTime(end)}`), left: end - now },
    { t: L('Quá hạn: chia 50/50', 'Expired: 50/50 split'), d: L(`Từ ${formatShortDateTime(end)}`, `From ${formatShortDateTime(end)}`), left: 0n },
  ]
  if (!open) return null
  return (
    <ol className="grid grid-cols-1 @min-[620px]:grid-cols-[1fr_2fr_1fr] gap-sm" aria-label={L('Thời hạn phân xử', 'Ruling timeline')}>
      {cells.map((c, i) => (
        <li key={c.t} aria-current={i === phase ? 'step' : undefined} className={cx('border-l-4 @min-[620px]:border-l-0 @min-[620px]:border-t-4 pl-3 @min-[620px]:pl-0 @min-[620px]:pt-2', i < phase ? 'border-muted-steel' : i === phase ? 'border-primary' : 'border-border')}>
          <span className={cx('block font-body text-label-md', i === phase ? 'text-primary font-semibold' : 'text-on-surface-muted')}>
            {c.t}
            {i === phase && c.left > 0n ? <span className="text-warning"> · {L(`còn ${formatDuration(c.left)}`, `${formatDuration(c.left)} left`)}</span> : null}
          </span>
          <span className="block font-body text-body-sm text-on-surface-muted tabular-nums">{c.d}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Viec can lam: ngay duoi tieu de ho so tren man hinh rong, dinh day man hinh tren dien thoai.
 * Thao tac chua den han hien thanh dong chu nho de khong tranh cho voi thao tac dung duoc.
 */
export function ActionPanel({ contract, order, role, hint, children }: { contract: DeliveryHook; order: OrderDetails; role: Role; hint: string; children?: ReactNode }) {
  const { open, dialog } = useOrderActionDialog(contract)
  const actions = orderActions(order, role, { wallet: contract.walletAddress, now: contract.nowSec })
  const ready = actions.filter((a) => !a.disabledReason)
  const later = actions.filter((a) => a.disabledReason)
  const urgent = ready.some((a) => a.variant === 'primary')
  return (
    <section
      aria-label={L('Thao tác khả dụng', 'Available actions')}
      className={cx(
        'bg-surface border-border-strong max-md:order-last max-md:sticky max-md:bottom-0 max-md:z-20 max-md:-mx-md max-md:-mb-md max-md:mt-auto max-md:border-t max-md:px-md max-md:py-3 md:rounded-md md:border md:p-md lg:p-5 flex flex-col gap-3',
        urgent && 'md:border-l-4 md:border-l-primary',
      )}
    >
      <div className="flex flex-col gap-3 @min-[620px]:flex-row @min-[620px]:items-center @min-[620px]:justify-between">
        <div className="min-w-0">
          <h3 className="font-body text-title-lg text-on-surface max-md:hidden">
            {ready.length > 0 ? L('Việc bạn có thể làm', 'What you can do now') : L('Chưa có việc cần làm', 'Nothing to do right now')}
          </h3>
          <p className="font-body text-body-md max-md:text-body-sm text-on-surface-muted">{hint}</p>
        </div>
        {ready.length > 0 ? (
          <div className="flex flex-col-reverse @min-[620px]:flex-row gap-sm shrink-0">
            {[...ready].reverse().map((a) => (
              <Button key={a.kind} variant={a.variant === 'destructive' ? 'destructiveOutline' : a.variant} disabled={contract.writeBlocked} onClick={() => open(order, a)}>
                {a.label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      {children}
      {later.map((a) => (
        <button key={a.kind} type="button" disabled className="text-left font-body text-body-sm text-on-surface-muted border-t border-border pt-2">
          {a.label}. {a.disabledReason}.
        </button>
      ))}
      {dialog}
    </section>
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
