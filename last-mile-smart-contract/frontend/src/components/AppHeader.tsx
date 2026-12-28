import type { ReactNode } from 'react'
import type { RoleState } from '../hooks/useRole'
import { roleLabels } from '../lib/orderModel'
import { cx } from '../lib/cx'
import { L } from '../lib/i18n'
import { LangSwitch } from './LangSwitch'

export function Chip({ children, dot }: { children: ReactNode; dot?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className="flex items-center gap-xs md:px-sm md:py-1 rounded-sm md:bg-deep-navy md:border border-muted-steel whitespace-nowrap">
      {dot ? (
        <span
          aria-hidden="true"
          className={cx('w-1.5 h-1.5 rounded-full', dot === 'ok' ? 'bg-success-container' : dot === 'warn' ? 'bg-warning-container' : 'bg-error-container')}
        />
      ) : null}
      {children}
    </div>
  )
}

export function AppHeader({ roles, right }: { roles: RoleState | null; right?: ReactNode }) {
  return (
    <header className="bg-ink-navy text-on-ink px-md lg:px-lg pt-1.5 md:pt-0 md:h-14 flex flex-wrap md:flex-nowrap items-center justify-between gap-x-md shrink-0 z-30">
      <div className="contents md:flex md:items-center md:gap-lg md:min-w-0 md:h-full">
        <div className="flex items-center gap-sm shrink-0 min-h-11">
          <span className="w-6 h-6 rounded-sm bg-primary text-on-primary flex items-center justify-center font-mono text-mono-sm">DE</span>
          <span className="font-body text-title-lg text-on-ink md:max-lg:sr-only">DeliveryEscrow</span>
        </div>
        {roles ? (
          <nav className="order-3 grid grid-cols-4 w-full md:flex md:gap-xs md:w-auto md:h-full" aria-label={L('Chuyển đổi vai trò', 'Switch role')}>
            {roles.access.map((a) => {
              const active = roles.activeRole === a.role
              return (
                <button
                  key={a.role}
                  type="button"
                  disabled={!a.allowed}
                  title={a.allowed ? undefined : a.reason}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => roles.setActiveRole(a.role)}
                  className={cx(
                    'px-1 min-h-11 border-b-2 font-body text-label-md md:text-label-lg text-center leading-4 md:px-3 md:h-full md:whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-soft-steel',
                    active ? 'border-soft-steel text-on-ink font-semibold' : a.allowed ? 'border-transparent text-soft-steel hover:text-on-ink' : 'border-transparent text-soft-steel/55',
                  )}
                >
                  {roleLabels[a.role]}
                </button>
              )
            })}
          </nav>
        ) : null}
      </div>
      <div className="flex items-center gap-sm shrink-0">
        {right}
        <LangSwitch tone="dark" />
      </div>
    </header>
  )
}
