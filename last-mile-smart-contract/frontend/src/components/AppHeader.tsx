import type { ReactNode } from 'react'
import type { RoleState } from '../hooks/useRole'
import { roleLabels } from '../lib/orderModel'
import { cx } from '../lib/cx'
import { L } from '../lib/i18n'
import { LangSwitch } from './LangSwitch'

export function Chip({ children, dot }: { children: ReactNode; dot?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className="flex items-center gap-xs px-sm py-1 rounded-sm bg-deep-navy border border-muted-steel whitespace-nowrap">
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
    <header className="bg-ink-navy text-on-ink px-md min-h-12 py-1.5 flex flex-wrap items-center justify-between gap-x-lg gap-y-1.5 border-b border-deep-navy shrink-0 md:sticky md:top-0 z-30">
      <div className="flex flex-wrap items-center gap-x-lg gap-y-1.5 min-w-0 w-full md:w-auto">
        <div className="flex items-center gap-sm shrink-0">
          <span className="w-6 h-6 rounded-sm bg-primary text-on-primary flex items-center justify-center font-mono text-mono-sm">DE</span>
          <span className="font-body text-title-lg text-on-ink">DeliveryEscrow</span>
        </div>
        <div className="ml-auto md:hidden">
          <LangSwitch tone="dark" />
        </div>
        {roles ? (
          <nav className="grid grid-cols-4 gap-xs w-full md:flex md:items-center md:w-auto" aria-label={L('Chuyển đổi vai trò', 'Switch role')}>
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
                    'px-1 min-h-11 rounded-sm font-body text-label-md text-center leading-4 md:px-sm md:py-1 md:min-h-0 md:whitespace-nowrap',
                    active ? 'bg-primary text-on-primary' : a.allowed ? 'text-soft-steel hover:text-on-ink' : 'text-soft-steel/40',
                  )}
                >
                  {roleLabels[a.role]}
                  {a.allowed && a.count > 0 && a.role !== 'owner' ? <span className="ml-1 font-mono text-mono-sm opacity-70">{a.count}</span> : null}
                </button>
              )
            })}
          </nav>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-sm">
        {right}
        <div className="hidden md:block">
          <LangSwitch tone="dark" />
        </div>
      </div>
    </header>
  )
}
