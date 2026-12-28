import { useEffect, useRef, type ReactNode } from 'react'
import type { OrderDetails, TxNotice } from '../hooks/useDeliveryContract'
import { statusMeta } from '../lib/orderModel'
import { cx } from '../lib/cx'
import { L } from '../lib/i18n'

export function StatusBadge({ order, size = 'sm' }: { order: OrderDetails; size?: 'sm' | 'md' }) {
  const meta = statusMeta(order)
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-sm border border-border font-body text-label-sm whitespace-nowrap',
        size === 'sm' ? 'px-1.5 py-0.5' : 'px-sm py-1',
        meta.badge,
      )}
    >
      {meta.label}
    </span>
  )
}

type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'destructive' | 'destructiveOutline' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  className?: string
  disabled?: boolean
  title?: string
  type?: 'button' | 'submit'
  onClick?: () => void
  children: ReactNode
}

export function Button({ variant = 'primary', size = 'md', className, disabled, title, type = 'button', onClick, children }: ButtonProps) {
  const base = 'inline-flex items-center justify-center gap-xs rounded-sm font-body text-label-lg transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1'
  const sizes = { sm: 'min-h-11 md:min-h-8 px-3 py-1', md: 'min-h-11 md:min-h-10 px-md py-2', lg: 'min-h-12 px-md py-2.5' }[size]
  const variants = {
    primary: 'bg-primary text-on-primary hover:bg-primary-hover',
    secondary: 'bg-surface border border-border-strong text-on-surface hover:bg-surface-muted',
    destructive: 'bg-error text-on-error hover:opacity-90',
    destructiveOutline: 'bg-surface border border-border-strong text-error hover:bg-error-container',
    ghost: 'text-on-surface-muted hover:text-on-surface hover:bg-surface-muted',
  }
  const disabledCls = 'bg-surface-muted border border-border text-on-surface-muted opacity-70 hover:bg-surface-muted'
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} className={cx(base, sizes, disabled ? disabledCls : variants[variant], className)}>
      {children}
    </button>
  )
}

export function Card({ title, aside, className, children }: { title?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx('bg-surface border border-border rounded-md p-md lg:p-5 flex flex-col gap-3', className)}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-sm">
          {title ? <h3 className="font-body text-title-lg text-on-surface">{title}</h3> : <span />}
          {aside ? <span className="font-body text-body-sm text-on-surface-muted text-right">{aside}</span> : null}
        </div>
      )}
      {children}
    </section>
  )
}

export function Row({ label, children, tone }: { label: ReactNode; children: ReactNode; tone?: string }) {
  return (
    <div className="py-2 flex justify-between items-baseline gap-md">
      <span className="text-on-surface-muted">{label}</span>
      <span className={cx('text-right', tone)}>{children}</span>
    </div>
  )
}

export function Mono({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('font-mono text-mono-sm tabular-nums', className)}>
      {children}
    </span>
  )
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  mono,
  multiline,
  error,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  mono?: boolean
  multiline?: boolean
  error?: string
  autoFocus?: boolean
}) {
  const cls = cx(
    'w-full min-h-11 px-3 py-2 rounded-sm bg-surface border text-on-surface placeholder:text-on-surface-muted/70 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary',
    error ? 'border-error' : 'border-border-strong',
    mono ? 'font-mono text-mono-sm' : 'font-body text-body-md',
  )
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-body text-label-md text-on-surface">{label}</span>
      {multiline ? (
        <textarea rows={3} autoFocus={autoFocus} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cls} />
      ) : (
        <input type="text" autoFocus={autoFocus} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cls} />
      )}
      {error ? <span className="font-body text-body-sm text-error">{error}</span> : null}
    </label>
  )
}

export function Dialog({
  open,
  title,
  onClose,
  footer,
  children,
  width = 'max-w-[32rem]',
}: {
  open: boolean
  title: string
  onClose: () => void
  footer?: ReactNode
  children: ReactNode
  width?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={cx('m-auto rounded-md bg-surface border border-border p-0 w-full shadow-lg', width)}
    >
      <header className="px-lg py-md bg-ink-navy text-on-ink flex items-center justify-between gap-md">
        <h2 className="font-body text-title-lg">{title}</h2>
        <button type="button" onClick={onClose} aria-label={L('Đóng', 'Close')} className="-mr-2 w-11 h-11 md:w-8 md:h-8 text-soft-steel hover:text-on-ink text-[22px] leading-none">
          ×
        </button>
      </header>
      <div className="p-lg flex flex-col gap-md">{children}</div>
      {footer ? <footer className="px-lg py-md bg-surface-muted border-t border-border flex justify-end gap-sm">{footer}</footer> : null}
    </dialog>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="p-lg text-center font-body text-body-md text-on-surface-muted">{children}</div>
}

export function NoticeToast({ notice, onClose }: { notice: TxNotice | null; onClose: () => void }) {
  useEffect(() => {
    if (notice?.kind !== 'success') return
    const t = window.setTimeout(onClose, 6000)
    return () => window.clearTimeout(t)
  }, [notice, onClose])
  if (!notice) return null
  const tone = {
    info: 'bg-info-container text-on-info-container',
    success: 'bg-success-container text-on-success-container',
    error: 'bg-error-container text-on-error-container',
  }[notice.kind]
  return (
    <div role="status" aria-live="polite" className={cx('fixed z-50 inset-x-md top-md sm:left-auto sm:right-md sm:top-16 sm:max-w-[26rem] rounded-sm border border-border shadow-lg px-md py-sm flex items-start gap-sm font-body text-body-md', tone)}>
      <span className="flex-1 break-words">{notice.message}</span>
      <button type="button" onClick={onClose} aria-label={L('Ẩn thông báo', 'Dismiss notification')} className="opacity-70 hover:opacity-100 leading-none text-[18px]">
        ×
      </button>
    </div>
  )
}

/** Tham chieu bang chung: hien dang link neu la URL http(s), con lai hien chuoi tho. */
export function EvidenceRef({ value }: { value: string }) {
  if (!value) return <span className="font-body text-body-sm text-on-surface-muted">{L('Chưa nộp', 'Not submitted')}</span>
  if (/^https?:\/\//i.test(value)) {
    return (
      <a href={value} target="_blank" rel="noopener noreferrer" className="font-mono text-mono-sm text-primary underline break-all">
        {value}
      </a>
    )
  }
  return <span className="font-mono text-mono-sm text-primary break-all">{value}</span>
}
