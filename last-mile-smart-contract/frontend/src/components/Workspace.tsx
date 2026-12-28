import type { ReactNode } from 'react'
import type { DeliveryHook } from '../hooks/useDeliveryContract'
import { cx } from '../lib/cx'
import { formatEthOrDash } from '../lib/format'
import { L, term } from '../lib/i18n'
import { Button } from './ui'

/** Thanh dau khong gian lam viec: tieu de, vai so lieu nghiep vu va thao tac chinh cua vai tro. */
export function WorkspaceBar({ title, note, facts, action, hideOnPhone, children }: { title: string; hideOnPhone?: boolean; note?: string; facts?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className={cx('bg-surface border-b border-border shrink-0', hideOnPhone && 'max-md:hidden')}>
      <div className="px-md lg:px-lg py-3 flex flex-wrap items-center gap-x-xl gap-y-3">
        <div className="min-w-0 mr-auto">
          <h1 className="font-body text-headline-lg text-on-surface">{title}</h1>
          {note ? <p className="font-body text-body-sm text-on-surface-muted">{note}</p> : null}
        </div>
        {facts ? <dl className="order-3 md:order-none w-full md:w-auto grid grid-cols-[auto_minmax(0,1fr)] md:flex gap-x-lg gap-y-sm">{facts}</dl> : null}
        {action}
      </div>
      {children}
    </div>
  )
}

export function Fact({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 md:pl-lg md:border-l md:border-border md:first:border-l-0 md:first:pl-0">
      <div className="min-w-0">
        <dt className="font-body text-body-sm text-on-surface-muted md:whitespace-nowrap">{label}</dt>
        <dd className="m-0 font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">{children}</dd>
      </div>
      {action}
    </div>
  )
}

/** So du co the rut kem nut Rut; chua doc duoc thi hien gach, bang 0 thi khong co nut. */
export function WithdrawFact({ contract, label }: { contract: DeliveryHook; label?: string }) {
  const value = contract.withdrawable
  return (
    <Fact
      label={label ?? term.withdrawable}
      action={
        value !== null && value > 0n ? (
          <Button variant="secondary" size="sm" disabled={contract.writeBlocked} onClick={() => contract.withdraw()}>
            {contract.busyAction === 'withdraw' ? term.sending : L('Rút', 'Withdraw')}
          </Button>
        ) : null
      }
    >
      {formatEthOrDash(value)}
    </Fact>
  )
}

export function Tabs<K extends string>({ items, value, onChange, label, className }: { items: { key: K; label: string; count?: number; alert?: boolean }[]; value: K; onChange: (k: K) => void; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cx('flex gap-3 md:gap-lg overflow-x-auto', className)}>
      {items.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cx(
            'min-h-11 shrink-0 whitespace-nowrap border-b-2 font-body text-label-md md:text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
            value === t.key ? 'border-primary text-on-surface font-semibold' : 'border-transparent text-on-surface-muted hover:text-on-surface',
          )}
        >
          {t.label}
          {t.count !== undefined ? <span className={cx('ml-1 font-mono text-mono-sm', t.alert && t.count > 0 ? 'text-error' : 'text-on-surface-muted')}>{t.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

/**
 * Danh sach + chi tiet. Tu 768px: hai cot cuon doc lap.
 * Duoi 768px: moi lan mot man hinh, showDetail quyet dinh dang o danh sach hay chi tiet.
 */
export function MasterDetail({
  list,
  detail,
  showDetail,
  onBack,
  backLabel,
  widths = 'md:grid-cols-[304px_minmax(0,1fr)] lg:grid-cols-[336px_minmax(0,1fr)] 2xl:grid-cols-[400px_minmax(0,1fr)]',
}: {
  list: ReactNode
  detail: ReactNode
  showDetail: boolean
  onBack: () => void
  backLabel: string
  widths?: string
}) {
  return (
    <div className={cx('flex-1 min-h-0 md:grid', widths)}>
      <aside className={cx('bg-surface md:border-r border-border md:flex md:flex-col md:min-h-0', showDetail ? 'hidden' : 'flex flex-col')}>{list}</aside>
      <main className={cx('relative min-w-0 md:block md:min-h-0 md:overflow-y-auto', showDetail ? 'block' : 'hidden')}>
        <button type="button" onClick={onBack} className="md:hidden min-h-11 px-md font-body text-label-lg text-primary underline underline-offset-4">
          ← {backLabel}
        </button>
        {detail}
      </main>
    </div>
  )
}

/** Khung noi dung chi tiet: @container de bo cuc theo be rong that cua cot, khong theo man hinh. */
export function DetailBody({ children, dock }: { children: ReactNode; dock?: boolean }) {
  return <div className={cx('@container px-md pb-md md:p-lg 2xl:px-xl mx-auto w-full max-w-[1360px] flex flex-col gap-md lg:gap-5', dock && 'max-md:pb-56')}>{children}</div>
}
