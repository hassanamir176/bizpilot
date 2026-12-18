import { Radio } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useLocale } from '../context/LocaleContext'
import { LocaleToggle } from './LocaleToggle'
import { ThemeToggle } from './ThemeToggle'

export function Header() {
  const { view, liveContext, posConfig } = useData()
  const { user } = useAuth()
  const { t } = useLocale()

  const titles = {
    chat: t('chat'),
    insights: t('insights'),
    operations: t('operations'),
    pnl: t('pnl'),
    settings: t('settings'),
  } as const

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-3 overflow-visible border-b border-bp-border bg-bp-panel/80 px-5 backdrop-blur-xl">
      <div className="min-w-0">
        <h1 className="truncate font-display text-lg font-semibold tracking-tight text-bp-heading">
          {titles[view]}
        </h1>
        {user && (
          <p className="truncate text-[11px] font-medium text-bp-muted">
            {user.storeName} · {user.city}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <LocaleToggle />
        <ThemeToggle />
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${
            liveContext
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500 shadow-[0_0_20px_rgba(34,197,94,0.12)]'
              : 'border-bp-border bg-bp-deep text-slate-400'
          }`}
          title={posConfig.liveFeed ? `${posConfig.shopName} live feed active` : 'Context ready'}
        >
          <span className="relative flex h-2 w-2">
            {liveContext && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            )}
            <Radio className={`relative h-3.5 w-3.5 ${liveContext ? 'animate-pulse-live' : ''}`} />
          </span>
          {t('liveContext')}
        </div>
      </div>
    </header>
  )
}
