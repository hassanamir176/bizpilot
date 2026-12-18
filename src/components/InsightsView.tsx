import {
  ArrowDownRight,
  ArrowUpRight,
  Lightbulb,
  Loader2,
  Users,
  Wallet,
  CircleDollarSign,
  Package,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useData } from '../context/DataContext'
import { useLocale } from '../context/LocaleContext'
import {
  applyCrossFilter,
  computeAggregates,
  computeKpis,
  formatPkr,
  type CrossFilter,
} from '../lib/analytics'
import { chartTickFill, chartTooltipStyle } from '../lib/chartTheme'
import { DrillThroughModal, type DrillFilter } from './DrillThroughModal'
import { IntelligenceExtras } from './IntelligenceExtras'

const COLORS = ['#6366f1', '#8b5cf6', '#22c55e', '#38bdf8', '#f59e0b', '#f472b6']

function TrendBadge({ value }: { value: number }) {
  const up = value >= 0
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        up ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
      }`}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(value).toFixed(1)}%
    </span>
  )
}

export function InsightsView() {
  const { data, setView } = useData()
  const { t } = useLocale()
  const [loading, setLoading] = useState(true)
  const [crossFilter, setCrossFilter] = useState<CrossFilter | null>(null)
  const [drill, setDrill] = useState<DrillFilter | null>(null)

  useEffect(() => {
    setLoading(true)
    const timer = window.setTimeout(() => setLoading(false), 900)
    return () => window.clearTimeout(timer)
  }, [data.mode, data.datasets.length, data.posTransactions.length, data.sales.length])

  // Reset filter when underlying data source changes
  useEffect(() => {
    setCrossFilter(null)
  }, [data.mode, data.datasets.length])

  const filtered = useMemo(() => applyCrossFilter(data, crossFilter), [data, crossFilter])
  const kpis = useMemo(() => computeKpis(filtered), [filtered])
  const agg = useMemo(() => computeAggregates(filtered), [filtered])
  // City slicer keeps full list so users can switch branches like Power BI
  const cityAgg = useMemo(() => computeAggregates(data).revenueByCity, [data])

  const toggleFilter = (next: CrossFilter) => {
    setCrossFilter((prev) =>
      prev && prev.type === next.type && prev.value === next.value ? null : next,
    )
  }

  if (loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center animate-fade-in">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-400" />
        <div>
          <p className="text-lg font-semibold text-bp-heading">{t('generatingInsights')}</p>
          <p className="mt-1 text-sm text-bp-muted">{t('analyzingDatasets')}</p>
        </div>
      </div>
    )
  }

  const cards = [
    {
      label: t('totalRevenue'),
      value: formatPkr(kpis.totalRevenue),
      trend: kpis.revenueTrend,
      icon: CircleDollarSign,
    },
    {
      label: t('paymentsReceived'),
      value: formatPkr(kpis.paymentsReceived),
      trend: kpis.paymentsTrend,
      icon: Wallet,
    },
    {
      label: t('outstandingBalance'),
      value: formatPkr(kpis.outstandingBalance),
      trend: kpis.outstandingTrend,
      icon: Package,
    },
    {
      label: data.mode === 'grocery' ? t('activeSkus') : t('totalCustomers'),
      value: String(data.mode === 'grocery' ? kpis.activeSkus : kpis.totalCustomers),
      trend: kpis.customersTrend,
      icon: Users,
      sub: data.mode === 'grocery' ? `${kpis.totalCustomers} customers` : `${kpis.activeSkus} SKUs`,
    },
  ]

  const toneClass = {
    positive: 'border-emerald-500/20 bg-emerald-500/5',
    warning: 'border-amber-500/20 bg-amber-500/5',
    info: 'border-indigo-500/20 bg-indigo-500/5',
  } as const

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 animate-fade-in">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-bp-muted">{t('drillHint')}</p>
        {crossFilter && (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-bp-indigo">
            <span>
              {t('filteredTo')}: {crossFilter.type} = {crossFilter.value}
            </span>
            <button
              type="button"
              onClick={() =>
                setDrill({
                  type: crossFilter.type,
                  value: crossFilter.value,
                })
              }
              className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-bp-heading hover:bg-bp-deep"
            >
              {t('viewRows')}
            </button>
            <button
              type="button"
              onClick={() => setCrossFilter(null)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-400 hover:bg-rose-500/10"
            >
              <X className="h-3 w-3" />
              {t('clearFilter')}
            </button>
          </div>
        )}
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-bp-border bg-bp-panel p-4 transition hover:border-indigo-500/30"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-bp-muted">{c.label}</p>
                <p className="mt-2 text-2xl font-semibold text-bp-heading">{c.value}</p>
                {c.sub && <p className="mt-1 text-xs text-bp-muted">{c.sub}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-400">
                  <c.icon className="h-4 w-4" />
                </div>
                <TrendBadge value={c.trend} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <h3 className="mb-3 text-sm font-semibold text-bp-heading">{t('revenueByProduct')}</h3>
            <div className="h-64 cursor-pointer">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agg.revenueByProduct.slice(0, 8)}>
                  <XAxis
                    dataKey="name"
                    tick={{ fill: chartTickFill(), fontSize: 11 }}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis tick={{ fill: chartTickFill(), fontSize: 11 }} width={56} />
                  <Tooltip
                    formatter={(v) => formatPkr(Number(v ?? 0))}
                    contentStyle={chartTooltipStyle()}
                  />
                  <Bar
                    dataKey="value"
                    radius={[6, 6, 0, 0]}
                    cursor="pointer"
                    onClick={(entry) => {
                      const name = (entry as { name?: string })?.name
                      if (name) toggleFilter({ type: 'product', value: name })
                    }}
                  >
                    {agg.revenueByProduct.slice(0, 8).map((row, i) => (
                      <Cell
                        key={i}
                        fill={COLORS[i % COLORS.length]}
                        opacity={
                          crossFilter?.type === 'product' && crossFilter.value !== row.name ? 0.35 : 1
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-bp-border bg-bp-panel p-4">
              <h3 className="mb-3 text-sm font-semibold text-bp-heading">{t('revenueByCity')}</h3>
              <div className="h-56 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={cityAgg}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={3}
                      cursor="pointer"
                      onClick={(_, index) => {
                        const name = cityAgg[index]?.name
                        if (name) toggleFilter({ type: 'city', value: name })
                      }}
                    >
                      {cityAgg.map((row, i) => (
                        <Cell
                          key={i}
                          fill={COLORS[i % COLORS.length]}
                          opacity={
                            crossFilter?.type === 'city' && crossFilter.value !== row.name ? 0.35 : 1
                          }
                          stroke={
                            crossFilter?.type === 'city' && crossFilter.value === row.name
                              ? '#fff'
                              : undefined
                          }
                          strokeWidth={
                            crossFilter?.type === 'city' && crossFilter.value === row.name ? 2 : 0
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v) => formatPkr(Number(v ?? 0))}
                      contentStyle={chartTooltipStyle()}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex flex-wrap gap-2">
                {cityAgg.map((c, i) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => toggleFilter({ type: 'city', value: c.name })}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs transition ${
                      crossFilter?.type === 'city' && crossFilter.value === c.name
                        ? 'bg-indigo-500/15 font-semibold text-bp-indigo'
                        : 'text-bp-muted hover:text-bp-heading'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: COLORS[i % COLORS.length] }}
                    />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-bp-border bg-bp-panel p-4">
              <h3 className="mb-3 text-sm font-semibold text-bp-heading">{t('paymentMethods')}</h3>
              <div className="h-56 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={agg.paymentMethods}>
                    <XAxis dataKey="name" tick={{ fill: chartTickFill(), fontSize: 11 }} />
                    <YAxis tick={{ fill: chartTickFill(), fontSize: 11 }} width={56} />
                    <Tooltip
                      formatter={(v) => formatPkr(Number(v ?? 0))}
                      contentStyle={chartTooltipStyle()}
                    />
                    <Bar
                      dataKey="value"
                      fill="#8b5cf6"
                      radius={[6, 6, 0, 0]}
                      cursor="pointer"
                      onClick={(entry) => {
                        const name = (entry as { name?: string })?.name
                        if (name) toggleFilter({ type: 'payment', value: name })
                      }}
                    >
                      {agg.paymentMethods.map((row, i) => (
                        <Cell
                          key={i}
                          fill="#8b5cf6"
                          opacity={
                            crossFilter?.type === 'payment' && crossFilter.value !== row.name
                              ? 0.35
                              : 1
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        <aside className="rounded-xl border border-bp-border bg-bp-panel p-4">
          <p className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-bp-muted">
            <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
            {t('strategicInsights')}
          </p>
          <div className="space-y-3">
            {agg.insights.map((insight) => (
              <div
                key={insight.id}
                className={`rounded-lg border p-3 ${toneClass[insight.tone]}`}
              >
                <p className="text-sm font-semibold text-bp-heading">{insight.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-bp-muted">{insight.body}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <IntelligenceExtras dataOverride={filtered} />

      <div className="mt-6 rounded-xl border border-indigo-500/20 bg-gradient-to-r from-indigo-500/10 via-transparent to-violet-500/10 px-5 py-4">
        <p className="text-sm font-medium text-bp-heading">
          Looking for peak hours, velocity & what-if pricing?
        </p>
        <p className="mt-1 text-xs text-bp-muted">
          Open the{' '}
          <button
            type="button"
            onClick={() => setView('operations')}
            className="font-semibold text-indigo-300 hover:underline"
          >
            {t('operations')}
          </button>{' '}
          tab for POS-native analytics.
        </p>
      </div>

      <DrillThroughModal filter={drill} onClose={() => setDrill(null)} />
    </div>
  )
}
