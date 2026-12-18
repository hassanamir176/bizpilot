import {
  AlertTriangle,
  Clock3,
  GitBranch,
  Percent,
  ShieldCheck,
  ShoppingBasket,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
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
import { useLocale } from '../context/LocaleContext'
import { formatPkr } from '../lib/analytics'
import { chartTickFill, chartTooltipStyle } from '../lib/chartTheme'
import {
  computeBasketPairing,
  computeCashierThroughput,
  computeDataHygiene,
  computeDiscountLeakage,
  computeItemVelocity,
  computePaymentMix,
  computePeakHours,
  detectFieldAvailability,
  simulateWhatIf,
} from '../lib/posAnalytics'
import type { PosTransaction } from '../types'
import { DrillThroughModal, type DrillFilter } from './DrillThroughModal'

const COLORS = ['#6366f1', '#8b5cf6', '#22c55e', '#38bdf8', '#f59e0b', '#f472b6', '#94a3b8']

function Panel({
  title,
  subtitle,
  icon: Icon,
  children,
  unavailable,
}: {
  title: string
  subtitle: string
  icon: typeof Clock3
  children: ReactNode
  unavailable?: string
}) {
  return (
    <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
      <div className="mb-3 flex items-start gap-3">
        <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-400">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>
      {unavailable ? (
        <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200/90">
          {unavailable}
        </p>
      ) : (
        children
      )}
    </section>
  )
}

function MiniTable({
  headers,
  rows,
}: {
  headers: string[]
  rows: (string | number)[][]
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-bp-border text-slate-500">
            {headers.map((h) => (
              <th key={h} className="px-2 py-1.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-bp-border/60 text-slate-300">
              {row.map((cell, j) => (
                <td key={j} className="px-2 py-1.5">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PosAnalyticsPanels({ transactions }: { transactions: PosTransaction[] }) {
  const { t } = useLocale()
  const fields = useMemo(() => detectFieldAvailability(transactions), [transactions])
  const peak = useMemo(() => computePeakHours(transactions), [transactions])
  const cashiers = useMemo(() => computeCashierThroughput(transactions), [transactions])
  const velocity = useMemo(() => computeItemVelocity(transactions), [transactions])
  const pairs = useMemo(() => computeBasketPairing(transactions), [transactions])
  const payment = useMemo(() => computePaymentMix(transactions), [transactions])
  const discounts = useMemo(() => computeDiscountLeakage(transactions), [transactions])
  const hygiene = useMemo(() => computeDataHygiene(transactions), [transactions])

  const [discountTrim, setDiscountTrim] = useState(2)
  const [priceShift, setPriceShift] = useState(3)
  const [extraDiscount, setExtraDiscount] = useState(5)
  const [itemFilter, setItemFilter] = useState('')
  const [simMode, setSimMode] = useState<'discount' | 'price' | 'promo' | 'both'>('promo')
  const [drill, setDrill] = useState<DrillFilter | null>(null)

  const whatIf = useMemo(
    () =>
      simulateWhatIf(transactions, {
        discountTrimPct: simMode === 'discount' || simMode === 'both' ? discountTrim : undefined,
        priceShiftPct: simMode === 'price' || simMode === 'both' ? priceShift : undefined,
        extraDiscountPct: simMode === 'promo' || simMode === 'both' ? extraDiscount : undefined,
        itemFilter: itemFilter || undefined,
      }),
    [transactions, discountTrim, priceShift, extraDiscount, itemFilter, simMode],
  )

  if (!transactions.length) return null

  return (
    <div className="mt-6 space-y-4">
      <p className="text-xs text-bp-muted">{t('drillHint')}</p>
      <div className="flex flex-wrap items-end justify-between gap-2 rounded-2xl border border-bp-border bg-bp-deep/60 px-4 py-3">
        <p className="text-xs text-slate-500">
          Uses only standard POS fields present in your feed. Missing fields are adapted or flagged below.
        </p>
        <div className="text-xs text-slate-400">
          Fields detected:{' '}
          <span className="text-indigo-300">
            {[
              fields.receiptId && 'Receipt ID',
              fields.timestamp && 'Timestamp',
              fields.item && 'Item',
              fields.qty && 'Qty',
              fields.unitPrice && 'Unit Price',
              fields.discount && 'Discount',
              fields.billTotal && 'Bill Total',
              fields.paymentMode && 'Payment',
              fields.cashierId && 'Cashier',
              fields.customerName && 'Customer',
              fields.costPrice && 'Cost Price',
            ]
              .filter(Boolean)
              .join(' · ') || 'none'}
          </span>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Peak Hours & Cashier Throughput"
          subtitle="Receipt ID · Timestamp · Bill Total · Cashier / Terminal ID"
          icon={Clock3}
          unavailable={!peak.available ? peak.missingNote : undefined}
        >
          <div className="h-48 cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={peak.byHour}>
                <XAxis dataKey="label" tick={{ fill: chartTickFill(), fontSize: 10 }} />
                <YAxis tick={{ fill: chartTickFill(), fontSize: 10 }} width={36} />
                <Tooltip
                  contentStyle={chartTooltipStyle()}
                  formatter={(v, name) =>
                    name === 'avgBasket' || name === 'sales'
                      ? formatPkr(Number(v ?? 0))
                      : Number(v ?? 0)
                  }
                />
                <Bar
                  dataKey="receipts"
                  name="Receipts"
                  fill="#6366f1"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const label = (entry as { label?: string })?.label
                    if (label) setDrill({ type: 'hour', value: label })
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {peak.peakHour && (
            <p className="mt-2 text-xs text-slate-400">
              Peak rush at <span className="text-indigo-300">{peak.peakHour.label}</span> ·{' '}
              {peak.peakHour.receipts} checkouts · avg basket {formatPkr(peak.peakHour.avgBasket)}
            </p>
          )}
          {cashiers.available ? (
            <div className="mt-3">
              <p className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <UserRound className="h-3 w-3" /> Counter throughput
              </p>
              <MiniTable
                headers={['Cashier / Terminal', 'Receipts', 'Avg Basket', 'Sales']}
                rows={cashiers.rows.slice(0, 5).map((r) => [
                  r.cashierId,
                  r.receipts,
                  formatPkr(r.avgBasket),
                  formatPkr(r.sales),
                ])}
              />
            </div>
          ) : (
            <p className="mt-2 text-xs text-amber-200/80">{cashiers.missingNote}</p>
          )}
        </Panel>

        <Panel
          title="Item Velocity, Pareto (80/20) & Basket Pairing"
          subtitle="Receipt ID · Item / SKU · Quantity · Line Total"
          icon={ShoppingBasket}
          unavailable={!velocity.available ? velocity.missingNote : undefined}
        >
          <div className="h-44 cursor-pointer">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={velocity.topByQty.slice(0, 6)}>
                <XAxis
                  dataKey="item"
                  tick={{ fill: chartTickFill(), fontSize: 9 }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fill: chartTickFill(), fontSize: 10 }} width={36} />
                <Tooltip contentStyle={chartTooltipStyle()} />
                <Bar
                  dataKey="qty"
                  name="Qty"
                  fill="#8b5cf6"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    const item = (entry as { item?: string })?.item
                    if (item) setDrill({ type: 'product', value: item })
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Pareto: top <span className="text-indigo-300">{velocity.paretoCutoffCount}</span> SKUs drive ~80% of
            line revenue.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Slow movers
              </p>
              <MiniTable
                headers={['Item', 'Qty']}
                rows={velocity.slowMovers.slice(0, 4).map((r) => [r.item, r.qty])}
              />
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <GitBranch className="h-3 w-3" /> Basket pairs
              </p>
              {pairs.available ? (
                <MiniTable
                  headers={['Pair', 'Times']}
                  rows={pairs.pairs.slice(0, 4).map((p) => [`${p.a.slice(0, 18)} + ${p.b.slice(0, 18)}`, p.count])}
                />
              ) : (
                <p className="text-xs text-amber-200/80">{pairs.missingNote}</p>
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="Payment Mix & Udhaar / Credit Exposure"
          subtitle="Payment Method · Bill Total · Customer Name"
          icon={Percent}
          unavailable={!payment.available ? payment.missingNote : undefined}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={payment.mix}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={2}
                    cursor="pointer"
                    onClick={(_, index) => {
                      const name = payment.mix[index]?.name
                      if (name) setDrill({ type: 'payment', value: name })
                    }}
                  >
                    {payment.mix.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v) => formatPkr(Number(v ?? 0))}
                    contentStyle={chartTooltipStyle()}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 self-center">
              {payment.mix.map((m, i) => (
                <div key={m.name} className="flex items-center justify-between text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: COLORS[i % COLORS.length] }}
                    />
                    {m.name}
                  </span>
                  <span>
                    {m.sharePct}% · {formatPkr(m.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
              Credit / Udhaar customers (recorded)
            </p>
            {payment.creditCustomers.length ? (
              <MiniTable
                headers={['Customer', 'Tickets', 'Credit Total']}
                rows={payment.creditCustomers.map((c) => [c.name, c.tickets, formatPkr(c.total)])}
              />
            ) : (
              <p className="text-xs text-slate-500">
                No named Udhaar/credit customers in the current POS log (or Customer Name not recorded).
              </p>
            )}
          </div>
        </Panel>

        <Panel
          title="Discount Leakage & POS Data Hygiene"
          subtitle="Receipt · Item · Qty · Unit Price · Discount · Bill Total"
          icon={ShieldCheck}
        >
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-bp-border bg-bp-deep px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">Quality score</p>
              <p className="text-lg font-semibold text-white">{hygiene.scorePct}%</p>
            </div>
            {discounts.available && (
              <>
                <div className="rounded-lg border border-bp-border bg-bp-deep px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Total discounts</p>
                  <p className="text-sm font-semibold text-slate-200">{formatPkr(discounts.totalDiscount)}</p>
                </div>
                <div className="rounded-lg border border-bp-border bg-bp-deep px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Unusual (≥20%)</p>
                  <p className="text-sm font-semibold text-amber-300">{discounts.unusualCount}</p>
                </div>
              </>
            )}
          </div>

          {!discounts.available && (
            <p className="mb-2 text-xs text-amber-200/80">{discounts.missingNote}</p>
          )}

          {discounts.flags.length > 0 && (
            <div className="mb-3">
              <p className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <AlertTriangle className="h-3 w-3 text-amber-400" /> Unusual discounts / overrides
              </p>
              <MiniTable
                headers={['Receipt', 'Item', 'Disc %', 'Discount']}
                rows={discounts.flags.slice(0, 5).map((f) => [
                  f.receiptId,
                  f.item.slice(0, 22),
                  `${f.discountPct}%`,
                  formatPkr(f.discount),
                ])}
              />
            </div>
          )}

          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Data quality checks
          </p>
          <div className="space-y-1.5">
            {hygiene.issues.length === 0 ? (
              <p className="text-xs text-emerald-400">No hygiene issues detected on standard fields.</p>
            ) : (
              hygiene.issues.map((issue, i) => (
                <div
                  key={`${issue.code}-${i}`}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    issue.severity === 'error'
                      ? 'border-rose-500/25 bg-rose-500/5 text-rose-200'
                      : issue.severity === 'warning'
                        ? 'border-amber-500/25 bg-amber-500/5 text-amber-100'
                        : 'border-bp-border bg-bp-deep text-slate-400'
                  }`}
                >
                  <span className="font-medium">{issue.message}</span>
                  {issue.count > 1 ? ` · ${issue.count}` : ''}
                  {issue.samples?.length ? (
                    <span className="block text-[11px] opacity-80">e.g. {issue.samples.join(', ')}</span>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      <Panel
        title={t('forecastTitle')}
        subtitle="Quantity · Unit Price · Discount — revenue Δ% and forecasted sales-volume Δ%"
        icon={SlidersHorizontal}
      >
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['promo', 'Give discount'],
                  ['discount', 'Trim discounts'],
                  ['price', 'Shift unit prices'],
                  ['both', 'Combined'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSimMode(id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    simMode === id
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'border border-bp-border text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {(simMode === 'promo' || simMode === 'both') && (
              <label className="block text-sm">
                <span className="mb-1 block text-xs text-slate-500">
                  Apply promotional discount of {extraDiscount}% — forecasts how much unit sales rise
                </span>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={1}
                  value={extraDiscount}
                  onChange={(e) => setExtraDiscount(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </label>
            )}

            {(simMode === 'discount' || simMode === 'both') && (
              <label className="block text-sm">
                <span className="mb-1 block text-xs text-slate-500">
                  Trim existing discounts by {discountTrim}% (e.g. cut a Rs 100 discount to Rs{' '}
                  {Math.round(100 * (1 - discountTrim / 100))})
                </span>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={discountTrim}
                  onChange={(e) => setDiscountTrim(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </label>
            )}

            {(simMode === 'price' || simMode === 'both') && (
              <label className="block text-sm">
                <span className="mb-1 block text-xs text-slate-500">
                  Unit price shift {priceShift > 0 ? '+' : ''}
                  {priceShift}%
                </span>
                <input
                  type="range"
                  min={-10}
                  max={15}
                  step={1}
                  value={priceShift}
                  onChange={(e) => setPriceShift(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </label>
            )}

            <label className="block text-sm">
              <span className="mb-1 block text-xs text-slate-500">
                Limit to items containing (optional)
              </span>
              <input
                value={itemFilter}
                onChange={(e) => setItemFilter(e.target.value)}
                placeholder="e.g. Dalda, Milk, Oil"
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </label>
            <p className="text-xs text-slate-500">{whatIf.description}</p>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-bp-border bg-bp-deep p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Revenue forecast
              </p>
              <p className="mt-2 text-2xl font-semibold text-white">{formatPkr(whatIf.simulatedSales)}</p>
              <p className="mt-1 text-xs text-slate-500">Baseline {formatPkr(whatIf.baselineSales)}</p>
              <p
                className={`mt-3 text-sm font-semibold ${
                  whatIf.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {whatIf.delta >= 0 ? '+' : ''}
                {formatPkr(whatIf.delta)} ({whatIf.deltaPct >= 0 ? '+' : ''}
                {whatIf.deltaPct}% revenue)
              </p>
            </div>
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-300/80">
                Sales volume forecast
              </p>
              <p className="mt-2 text-xl font-semibold text-bp-heading">
                {whatIf.forecastQty.toLocaleString()} units
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Baseline {whatIf.baselineQty.toLocaleString()} units
              </p>
              <p
                className={`mt-2 text-sm font-semibold ${
                  whatIf.qtyDeltaPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {whatIf.qtyDeltaPct >= 0 ? '+' : ''}
                {whatIf.qtyDeltaPct}% sales volume
                <span className="ml-1 font-normal text-slate-500">
                  ({whatIf.qtyDelta >= 0 ? '+' : ''}
                  {whatIf.qtyDelta} units · elasticity {whatIf.elasticity})
                </span>
              </p>
              <p className="mt-2 text-xs text-slate-500">{whatIf.affectedLines} lines affected</p>
            </div>
          </div>
        </div>
      </Panel>

      <DrillThroughModal filter={drill} onClose={() => setDrill(null)} />
    </div>
  )
}
