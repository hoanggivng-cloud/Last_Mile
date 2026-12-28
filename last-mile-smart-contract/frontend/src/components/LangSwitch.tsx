import { setLang, useLang, type Lang } from '../lib/i18n'
import { cx } from '../lib/cx'

const OPTIONS: { value: Lang; label: string; name: string }[] = [
  { value: 'vi', label: 'VI', name: 'Tiếng Việt' },
  { value: 'en', label: 'EN', name: 'English' },
]

/** Bo chuyen ngon ngu gon VI/EN. tone="dark" cho nen ink navy, "light" cho nen trang. */
export function LangSwitch({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const lang = useLang()
  const dark = tone === 'dark'
  return (
    <div
      role="group"
      aria-label={lang === 'en' ? 'Interface language' : 'Ngôn ngữ giao diện'}
      className={cx('inline-flex shrink-0 rounded-sm border p-0.5', dark ? 'border-muted-steel bg-deep-navy' : 'border-border bg-surface')}
    >
      {OPTIONS.map((o) => {
        const active = lang === o.value
        return (
          <button
            key={o.value}
            type="button"
            lang={o.value}
            title={o.name}
            aria-pressed={active}
            onClick={() => setLang(o.value)}
            className={cx(
              'min-w-9 min-h-9 md:min-h-7 px-1.5 md:px-2 rounded-sm font-mono text-mono-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-soft-steel',
              active
                ? 'bg-primary text-on-primary'
                : dark
                  ? 'text-soft-steel hover:text-on-ink'
                  : 'text-on-surface-muted hover:text-on-surface',
            )}
          >
            <span aria-hidden="true">{o.label}</span>
            <span className="sr-only">{o.name}</span>
          </button>
        )
      })}
    </div>
  )
}
