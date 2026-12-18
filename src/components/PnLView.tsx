import {
  AlertTriangle,
  BookOpen,
  CalendarRange,
  Download,
  FileSpreadsheet,
  Info,
  Scale,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useCompanyConfig } from '../context/CompanyConfigContext'
import { useData } from '../context/DataContext'
import { formatPkr } from '../lib/analytics'
import { COST_METHOD_LABELS } from '../lib/companyConfig'
import { buildPnLStatement, type PnLPeriod } from '../lib/pnlEngine'
import { exportPnLToPdf } from '../lib/pnlPdf'
import type { PnLLineItem } from '../types'

type PeriodPreset = '7d' | '14d' | '30d' | 'mtd' | 'qtd' | 'ytd' | 'all' | 'custom'

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

function resolvePeriod(
  preset: PeriodPreset,
  customStart: string,
  customEnd: string,
  dataBounds: { min: string; max: string } | null,
): PnLPeriod {
  const today = new Date()
  const endDefault = dataBounds?.max ?? isoDate(today)

  if (preset === 'custom' && customStart && customEnd) {
    const start = customStart <= customEnd ? customStart : customEnd
    const end = customStart <= customEnd ? customEnd : customStart
    return { start, end, label: `Custom ${start} → ${end}` }
  }

  if (preset === 'all' && dataBounds) {
    return { start: dataBounds.min, end: dataBounds.max, label: `All data (${dataBounds.min} → ${dataBounds.max})` }
  }

  const end = new Date(`${endDefault}T12:00:00`)
  const start = new Date(end)

  if (preset === '7d') start.setDate(end.getDate() - 6)
  else if (preset === '14d') start.setDate(end.getDate() - 13)
  else if (preset === '30d') start.setDate(end.getDate() - 29)
  else if (preset === 'mtd') start.setDate(1)
  else if (preset === 'qtd') {
    const q = Math.floor(end.getMonth() / 3) * 3
    start.setMonth(q, 1)
  } else if (preset === 'ytd') start.setMonth(0, 1)
  else start.setDate(end.getDate() - 29)

  const labels: Record<PeriodPreset, string> = {
    '7d': 'Last 7 days',
    '14d': 'Last 14 days',
    '30d': 'Last 30 days',
    mtd: 'Month to date',
    qtd: 'Quarter to date',
    ytd: 'Year to date',
    all: 'All data',
    custom: 'Custom range',
  }

  return {
    start: isoDate(start),
    end: isoDate(end),
    label: labels[preset],
  }
}

function DrillPanel({
  line,
  onClose,
}: {
  line: PnLLineItem
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-bp-border bg-bp-panel shadow-2xl animate-fade-in">
        <div className="flex items-start justify-between border-b border-bp-border px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-bp-indigo">
              P&amp;L line drill-through
            </p>
            <h3 className="text-lg font-semibold text-bp-heading">{line.label}</h3>
            <p className="text-xs text-bp-muted">
              {line.drillRows.length} contributing rows · {formatPkr(line.amount)}
            </p>
            {line.standardNote && (
              <p className="mt-1 text-xs text-amber-500/90">{line.standardNote}</p>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-bp-muted hover:bg-bp-deep">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-auto px-5 py-3">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-bp-panel text-bp-muted">
              <tr className="border-b border-bp-border">
                <th className="px-2 py-2">When</th>
                <th className="px-2 py-2">Source</th>
                <th className="px-2 py-2">Account</th>
                <th className="px-2 py-2">Description</th>
                <th className="px-2 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {line.drillRows.slice(0, 100).map((r) => (
                <tr key={r.id} className="border-b border-bp-border/70 text-bp-text">
                  <td className="whitespace-nowrap px-2 py-1.5">{r.when}</td>
                  <td className="px-2 py-1.5">{r.source}</td>
                  <td className="px-2 py-1.5">{r.accountBucket}</td>
                  <td className="px-2 py-1.5">{r.description}</td>
                  <td className="px-2 py-1.5 text-right font-semibold text-bp-heading">
                    {formatPkr(r.amount)}
                  </td>
                </tr>
              ))}
              {!line.drillRows.length && (
                <tr>
                  <td colSpan={5} className="px-2 py-6 text-center text-bp-muted">
                    No transactional drill rows for this total / note line.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

const PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: '7d', label: '7 days' },
  { id: '14d', label: '14 days' },
  { id: '30d', label: '30 days' },
  { id: 'mtd', label: 'MTD' },
  { id: 'qtd', label: 'QTD' },
  { id: 'ytd', label: 'YTD' },
  { id: 'all', label: 'All data' },
  { id: 'custom', label: 'Custom' },
]

export function PnLView() {
  const { data, setView } = useData()
  const { config } = useCompanyConfig()
  const { user } = useAuth()
  const [drill, setDrill] = useState<PnLLineItem | null>(null)
  const [preset, setPreset] = useState<PeriodPreset>('all')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [pdfError, setPdfError] = useState<string | null>(null)

  const dataBounds = useMemo(() => {
    const dates = [
      ...data.sales.map((s) => s.date.slice(0, 10)),
      ...data.posTransactions.map((t) => t.timestamp.slice(0, 10)),
      ...data.payments.map((p) => p.date.slice(0, 10)),
    ].filter(Boolean)
    if (!dates.length) return null
    const sorted = [...dates].sort()
    return { min: sorted[0], max: sorted[sorted.length - 1] }
  }, [data])

  const period = useMemo(
    () => resolvePeriod(preset, customStart, customEnd, dataBounds),
    [preset, customStart, customEnd, dataBounds],
  )

  const statement = useMemo(
    () =>
      buildPnLStatement(
        data,
        {
          ...config,
          companyName: config.companyName || user?.storeName || 'BizPilot Company',
        },
        period,
      ),
    [data, config, user?.storeName, period],
  )

  const { meta, lines, totals } = statement

  const onExportPdf = () => {
    setPdfError(null)
    try {
      exportPnLToPdf(statement)
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : 'Could not export PDF.')
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 animate-fade-in">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-400/80">
            Financial Statements
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-bp-heading">
            Profit &amp; Loss Statement
          </h2>
          <p className="mt-1 text-sm text-bp-muted">
            {meta.companyName} · {meta.period.label}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">
            <Scale className="h-3.5 w-3.5" />
            {meta.badge}
          </span>
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/35 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-bp-indigo hover:bg-indigo-500/15"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => setView('settings')}
            className="rounded-full border border-bp-border px-3 py-1 text-xs font-semibold text-bp-muted hover:text-bp-heading"
          >
            Change standard
          </button>
        </div>
      </div>

      {/* Period selector */}
      <section className="mb-4 rounded-xl border border-bp-border bg-bp-panel p-4">
        <div className="mb-2 flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-indigo-400" />
          <h3 className="text-sm font-semibold text-bp-heading">Reporting period</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPreset(p.id)
                if (p.id === 'custom' && dataBounds) {
                  if (!customStart) setCustomStart(dataBounds.min)
                  if (!customEnd) setCustomEnd(dataBounds.max)
                }
              }}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                preset === p.id
                  ? 'bg-indigo-500/20 text-bp-indigo'
                  : 'border border-bp-border text-bp-muted hover:text-bp-heading'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-bp-muted">Start date</span>
              <input
                type="date"
                value={customStart}
                max={customEnd || undefined}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-bp-heading outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-bp-muted">End date</span>
              <input
                type="date"
                value={customEnd}
                min={customStart || undefined}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-bp-heading outline-none focus:border-indigo-500"
              />
            </label>
          </div>
        )}
        <p className="mt-2 text-xs text-bp-muted">
          Active window: <span className="font-semibold text-bp-heading">{period.start}</span> →{' '}
          <span className="font-semibold text-bp-heading">{period.end}</span>
          {dataBounds ? ` · Data available ${dataBounds.min} → ${dataBounds.max}` : ''}
        </p>
      </section>

      {pdfError && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{pdfError}</span>
        </div>
      )}

      {meta.warnings.length > 0 && (
        <div className="mb-4 space-y-2">
          {meta.warnings.map((w) => (
            <div
              key={w}
              className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            ['Net revenue', totals.netRevenue],
            ['Gross profit', totals.grossProfit],
            ['Operating profit', totals.operatingProfit],
            [meta.framework === 'IFRS' ? 'Profit for the period' : 'Net income', totals.netIncome],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-xl border border-bp-border bg-bp-panel p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-bp-muted">{label}</p>
            <p className="mt-1 text-xl font-semibold text-bp-heading">{formatPkr(value)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-bp-heading">Income statement lines</h3>
            <p className="text-[11px] text-bp-muted">Click a line to inspect source rows</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-bp-border text-left text-[11px] uppercase tracking-wide text-bp-muted">
                  <th className="px-2 py-2">Line item</th>
                  <th className="px-2 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setDrill(row)}
                    className={`cursor-pointer border-b border-bp-border/60 transition hover:bg-bp-deep ${
                      row.isTotal ? 'bg-bp-deep/40' : ''
                    }`}
                  >
                    <td
                      className={`px-2 py-2.5 ${row.bold ? 'font-semibold text-bp-heading' : 'text-bp-text'}`}
                      style={{ paddingLeft: `${0.5 + row.indent * 1.1}rem` }}
                    >
                      {row.label}
                      {row.standardNote && (
                        <span
                          title={row.standardNote}
                          className="ml-1 inline-flex align-middle text-bp-muted"
                        >
                          <Info className="h-3 w-3" />
                        </span>
                      )}
                    </td>
                    <td
                      className={`px-2 py-2.5 text-right tabular-nums ${
                        row.bold ? 'font-semibold text-bp-heading' : 'text-bp-text'
                      } ${row.amount < 0 ? 'text-rose-400' : ''}`}
                    >
                      {formatPkr(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-bp-muted">
            Cost method applied:{' '}
            <strong className="text-bp-heading">{COST_METHOD_LABELS[meta.costMethod]}</strong>
            {!meta.costMethodCompliant ? ' (auto-corrected for IFRS compliance)' : ''}
          </p>
        </section>

        <aside className="space-y-4">
          <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <div className="mb-2 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-400" />
              <h3 className="text-sm font-semibold text-bp-heading">Standards reference</h3>
            </div>
            <ul className="space-y-1.5 text-xs leading-relaxed text-bp-muted">
              {meta.references.map((r) => (
                <li key={r} className="rounded-lg border border-bp-border bg-bp-deep px-2.5 py-1.5">
                  {r}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-bp-border bg-bp-panel p-4 text-xs leading-relaxed text-bp-muted">
            <p className="mb-2 font-semibold text-bp-heading">Audit metadata</p>
            <p className="mb-2">{meta.presentationNote}</p>
            <p className="mb-2">{meta.collectibilityNote}</p>
            <p className="mb-2">{meta.inventoryValuationNote}</p>
            <p className="mb-2">{meta.writeDownPolicy}</p>
            <p className="mb-2">{meta.ociNote}</p>
            <p className="mt-3 border-t border-bp-border pt-2 text-[10px] uppercase tracking-wide">
              Generated {new Date(meta.generatedAt).toLocaleString()}
            </p>
          </section>

          <button
            type="button"
            onClick={onExportPdf}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-3 text-sm font-semibold text-white text-on-accent shadow-lg shadow-indigo-500/20 hover:brightness-110"
          >
            <Download className="h-4 w-4" />
            Export P&amp;L as PDF
          </button>

          <button
            type="button"
            onClick={() => setView('settings')}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-bp-border bg-bp-panel px-4 py-3 text-sm font-semibold text-bp-heading hover:border-indigo-500/40"
          >
            <FileSpreadsheet className="h-4 w-4 text-bp-indigo" />
            Open company accounting settings
          </button>
        </aside>
      </div>

      {drill && <DrillPanel line={drill} onClose={() => setDrill(null)} />}
    </div>
  )
}
