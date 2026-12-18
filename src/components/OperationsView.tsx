import { Activity, Loader2, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useData } from '../context/DataContext'
import { useLocale } from '../context/LocaleContext'
import { PosAnalyticsPanels } from './PosAnalyticsPanels'

export function OperationsView() {
  const { data, setPosModalOpen, loadGrocerySample } = useData()
  const { t } = useLocale()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 700)
    return () => window.clearTimeout(timer)
  }, [data.posTransactions.length, data.mode])

  if (loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center animate-fade-in">
        <div className="relative">
          <div className="absolute inset-0 animate-ping rounded-full bg-indigo-500/20" />
          <Loader2 className="relative h-10 w-10 animate-spin text-indigo-400" />
        </div>
        <div>
          <p className="text-lg font-semibold text-bp-heading">{t('loadingOps')}</p>
          <p className="mt-1 text-sm text-bp-muted">Peak hours · velocity · payments · hygiene · what-if</p>
        </div>
      </div>
    )
  }

  if (!data.posTransactions.length) {
    return (
      <div className="flex h-full items-center justify-center p-6 animate-fade-in">
        <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-bp-border bg-bp-panel p-8 text-center shadow-2xl shadow-indigo-950/30">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-500/15 blur-3xl" />
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-300">
            <Activity className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-semibold text-bp-heading">{t('operations')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-bp-muted">
            Connect a grocery POS feed or load the sample dataset to unlock peak hours, cashier
            throughput, item velocity & Pareto, basket pairing, payment/Udhaar mix, discount hygiene,
            and the what-if price simulator.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => loadGrocerySample()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5 text-sm font-semibold text-white text-on-accent shadow-lg shadow-indigo-500/20 hover:brightness-110"
            >
              <Store className="h-4 w-4" />
              {t('loadSample')}
            </button>
            <button
              type="button"
              onClick={() => setPosModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-bp-border px-4 py-2.5 text-sm font-medium text-bp-text hover:border-indigo-500/40 hover:text-bp-heading"
            >
              {t('connectPos')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 animate-fade-in">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-400/80">
            POS Operations
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-bp-heading">
            {t('operations')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-bp-muted">
            Standard retail fields only — missing columns are adapted or flagged in Data Quality.
          </p>
        </div>
        <div className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-400">
          {data.posTransactions.length} POS lines in context
        </div>
      </div>

      <PosAnalyticsPanels transactions={data.posTransactions} />
    </div>
  )
}
