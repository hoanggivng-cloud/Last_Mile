import type { OrderDetails } from '../hooks/useDeliveryContract'
import { cx } from '../lib/cx'
import { formatDate, formatEth, orderCode } from '../lib/format'
import { L } from '../lib/i18n'
import { deadlineBrief } from '../lib/workspaceModel'
import { Mono, StatusBadge } from './ui'

const TONE = { muted: 'text-on-surface-muted', warning: 'text-warning', error: 'text-error' }

/** Mot dong trong danh sach don, dung chung cho Nguoi mua, Nguoi giao hang va Quan tri vien. */
export function OrderListItem({ order, now, amount, active, attention, note, className, hideStatus, onClick }: { order: OrderDetails; now: bigint; amount: bigint; active: boolean; attention?: boolean; note?: string; className?: string; hideStatus?: boolean; onClick: () => void }) {
  const due = deadlineBrief(order, now)
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cx(
        'w-full text-left px-md py-3 flex flex-col gap-1 border-l-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
        active ? 'md:bg-surface-muted md:border-l-primary border-l-transparent' : 'border-l-transparent hover:bg-background',
        className,
      )}
    >
      <span className="flex items-center justify-between gap-sm">
        <Mono className="text-on-surface-muted whitespace-nowrap">{orderCode(order.orderId)}</Mono>
        {hideStatus ? null : <StatusBadge order={order} />}
      </span>
      <span className="font-body text-title-md text-on-surface line-clamp-2">{order.metadataURI || '—'}</span>
      {note ? <span className="font-body text-body-sm text-on-surface-muted">{note}</span> : null}
      <span className="flex flex-wrap items-baseline justify-between gap-x-sm">
        <span className={cx('font-body text-body-sm tabular-nums whitespace-nowrap', due ? TONE[due.tone] : 'text-on-surface-muted')}>
          {attention ? <strong className="font-semibold text-on-surface">{L('Cần xử lý', 'To do')}{due ? ' · ' : ''}</strong> : null}
          {due ? due.text : attention ? '' : formatDate(order.createdAt)}
        </span>
        <Mono className="ml-auto text-on-surface whitespace-nowrap">{formatEth(amount)}</Mono>
      </span>
    </button>
  )
}
