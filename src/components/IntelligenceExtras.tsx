import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  Newspaper,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useData } from '../context/DataContext'
import { useLocale } from '../context/LocaleContext'
import { formatPkr } from '../lib/analytics'
import { computeCashFlow } from '../lib/cashFlow'
import { chartTickFill, chartTooltipStyle } from '../lib/chartTheme'
import { comparePeriods, type ComparePeriod } from '../lib/comparisonEngine'
import { buildDailyBriefing } from '../lib/dailyBriefing'
import type { AppDataState } from '../types'

function Delta({ value }: { value: number }) {
  const up = value >= 0
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${up ? 'text-emerald-500' : 'text-rose-500'}`}>
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {up ? '+' : ''}
      {value}%
    </span>
  )
}

export function IntelligenceExtras({ dataOverride }: { dataOverride?: AppDataState }) {
  const { data: raw } = useData()
  const data = dataOverride ?? raw
  const { t, isUr } = useLocale()
  const [period, setPeriod] = useState<ComparePeriod>('7d')

  const cash = useMemo(() => computeCashFlow(data, 30), [data])
  const briefing = useMemo(() => buildDailyBriefing(data, isUr), [data, isUr])
  const comparison = useMemo(() => comparePeriods(data, period), [data, period])

  return (
    <div className="mt-6 space-y-4">
      {/* Daily briefing */}
      <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <div className="rounded-lg bg-amber-500/10 p-2 text-amber-500">
            <Newspaper className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-bp-heading">{t('dailyBriefing')}</h3>
            <p className="text-xs text-bp-muted">Automated owner report from local datasets</p>
          </div>
        </div>
        <p className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 px-4 py-3 text-sm font-medium leading-relaxed text-bp-heading">
          {briefing.headline}
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase tracking-wide text-bp-muted">Yesterday / latest day</p>
            <p className="mt-1 text-lg font-semibold text-bp-heading">{formatPkr(briefing.yesterdayRevenue)}</p>
            <Delta value={briefing.revenueChangePct} />
          </div>
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase tracking-wide text-bp-muted">Best / worst</p>
            <p className="mt-1 text-sm font-semibold text-emerald-500">{briefing.bestProduct}</p>
            <p className="text-sm font-medium text-rose-500">{briefing.worstProduct}</p>
          </div>
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase tracking-wide text-bp-muted">Top branch</p>
            <p className="mt-1 text-lg font-semibold text-bp-heading">{briefing.topBranch}</p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-bp-muted">Unusual</p>
            <ul className="space-y-1 text-xs text-bp-text">
              {briefing.unusual.map((u) => (
                <li key={u} className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-2 py-1.5">
                  {u}
                </li>
              ))}
              {!briefing.unusual.length && <li className="text-bp-muted">No unusual flags.</li>}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-bp-muted">Inventory warnings</p>
            <ul className="space-y-1 text-xs text-bp-text">
              {briefing.inventoryWarnings.map((u) => (
                <li key={u} className="rounded-lg border border-bp-border bg-bp-deep px-2 py-1.5">
                  {u}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-bp-muted">Recommendations</p>
            <ul className="space-y-1 text-xs text-bp-text">
              {briefing.recommendations.map((u) => (
                <li key={u} className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-2 py-1.5">
                  {u}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Cash flow */}
      <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-500">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-bp-heading">{t('cashFlow')}</h3>
            <p className="text-xs text-bp-muted">30-day local forecast from collection patterns</p>
          </div>
        </div>
        <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase text-bp-muted">Starting cash (est.)</p>
            <p className="text-lg font-semibold text-bp-heading">{formatPkr(cash.startingCash)}</p>
          </div>
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase text-bp-muted">Projected inflows</p>
            <p className="text-lg font-semibold text-bp-heading">{formatPkr(cash.projectedInflows)}</p>
          </div>
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase text-bp-muted">Cash needs</p>
            <p className="text-lg font-semibold text-bp-heading">{formatPkr(cash.projectedNeeds)}</p>
          </div>
          <div className="rounded-lg border border-bp-border bg-bp-deep p-3">
            <p className="text-[10px] uppercase text-bp-muted">Outstanding / expected collect</p>
            <p className="text-sm font-semibold text-bp-heading">
              {formatPkr(cash.outstandingTotal)} → {formatPkr(cash.expectedCollections)}
            </p>
            <Delta value={cash.collectionTrendPct} />
          </div>
        </div>
        <div
          className={`mb-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
            cash.shortageDay != null && cash.shortageDay <= 20
              ? 'border-rose-500/30 bg-rose-500/5 text-rose-600'
              : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{cash.shortageMessage}</span>
        </div>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={cash.days}>
              <XAxis dataKey="label" tick={{ fill: chartTickFill(), fontSize: 10 }} interval={3} />
              <YAxis tick={{ fill: chartTickFill(), fontSize: 10 }} width={56} />
              <Tooltip
                formatter={(v) => formatPkr(Number(v ?? 0))}
                contentStyle={chartTooltipStyle()}
              />
              <Area type="monotone" dataKey="cumulative" name="Cash position" stroke="#6366f1" fill="#6366f133" />
              <Area type="monotone" dataKey="inflow" name="Inflow" stroke="#22c55e" fill="transparent" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* What changed */}
      <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-violet-500/10 p-2 text-violet-500">
              <CalendarRange className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-bp-heading">{t('whatChanged')}</h3>
              <p className="text-xs text-bp-muted">
                {comparison.labelA} vs {comparison.labelB}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {([
              ['7d', '7 days'],
              ['14d', '14 days'],
              ['30d', '30 days'],
              ['all_half', 'Data halves'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPeriod(id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  period === id
                    ? 'bg-indigo-500/20 text-bp-indigo'
                    : 'border border-bp-border text-bp-muted hover:text-bp-heading'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-3 space-y-1.5">
          {comparison.narrative.map((n) => (
            <p key={n} className="rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-xs leading-relaxed text-bp-text">
              {n}
            </p>
          ))}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-bp-muted">Products gained / lost</p>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-bp-border text-bp-muted">
                  <th className="px-2 py-1">Product</th>
                  <th className="px-2 py-1">A</th>
                  <th className="px-2 py-1">B</th>
                  <th className="px-2 py-1">Δ%</th>
                </tr>
              </thead>
              <tbody>
                {comparison.products.slice(0, 6).map((p) => (
                  <tr key={p.name} className="border-b border-bp-border/60 text-bp-text">
                    <td className="px-2 py-1">{p.name}</td>
                    <td className="px-2 py-1">{formatPkr(p.periodA)}</td>
                    <td className="px-2 py-1">{formatPkr(p.periodB)}</td>
                    <td className={`px-2 py-1 font-semibold ${p.delta >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {p.deltaPct >= 0 ? '+' : ''}
                      {p.deltaPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-bp-muted">Branches</p>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-bp-border text-bp-muted">
                  <th className="px-2 py-1">Branch</th>
                  <th className="px-2 py-1">A</th>
                  <th className="px-2 py-1">B</th>
                  <th className="px-2 py-1">Δ%</th>
                </tr>
              </thead>
              <tbody>
                {comparison.branches.slice(0, 6).map((p) => (
                  <tr key={p.name} className="border-b border-bp-border/60 text-bp-text">
                    <td className="px-2 py-1">{p.name}</td>
                    <td className="px-2 py-1">{formatPkr(p.periodA)}</td>
                    <td className="px-2 py-1">{formatPkr(p.periodB)}</td>
                    <td className={`px-2 py-1 font-semibold ${p.delta >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {p.deltaPct >= 0 ? '+' : ''}
                      {p.deltaPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-bp-muted">Stopped purchasing</p>
                <p className="text-xs text-bp-text">{comparison.customersLost.join(', ') || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-bp-muted">New / returning</p>
                <p className="text-xs text-bp-text">{comparison.customersGained.join(', ') || '—'}</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
