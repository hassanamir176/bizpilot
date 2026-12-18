import { X } from 'lucide-react'
import { useMemo } from 'react'
import { useData } from '../context/DataContext'
import { useLocale } from '../context/LocaleContext'
import { formatPkr } from '../lib/analytics'

export type DrillFilter =
  | { type: 'product'; value: string }
  | { type: 'city'; value: string }
  | { type: 'payment'; value: string }
  | { type: 'hour'; value: string }
  | { type: 'cashier'; value: string }
  | { type: 'customer'; value: string }

export function DrillThroughModal({
  filter,
  onClose,
}: {
  filter: DrillFilter | null
  onClose: () => void
}) {
  const { data } = useData()
  const { t } = useLocale()

  const rows = useMemo(() => {
    if (!filter) return []
    const out: { when: string; who: string; what: string; where: string; pay: string; amount: number }[] = []

    for (const s of data.sales) {
      const match =
        (filter.type === 'product' && s.product === filter.value) ||
        (filter.type === 'city' && s.city === filter.value) ||
        (filter.type === 'payment' && (s.paymentMethod || '') === filter.value) ||
        (filter.type === 'customer' && s.customerName === filter.value)
      if (!match) continue
      out.push({
        when: s.date,
        who: s.customerName,
        what: s.product,
        where: s.city,
        pay: s.paymentMethod || '—',
        amount: s.total,
      })
    }

    for (const t of data.posTransactions) {
      const hour = `${String(new Date(t.timestamp).getHours()).padStart(2, '0')}:00`
      const match =
        (filter.type === 'product' && t.item === filter.value) ||
        (filter.type === 'city' && t.city === filter.value) ||
        (filter.type === 'payment' && t.paymentMode === filter.value) ||
        (filter.type === 'hour' && hour === filter.value) ||
        (filter.type === 'cashier' && t.cashierId === filter.value) ||
        (filter.type === 'customer' && t.customerName === filter.value)
      if (!match) continue
      out.push({
        when: t.timestamp.slice(0, 16).replace('T', ' '),
        who: t.customerName,
        what: t.item || '(blank)',
        where: t.city,
        pay: t.paymentMode,
        amount: t.lineTotal,
      })
    }

    return out.slice(0, 80)
  }, [data, filter])

  if (!filter) return null
  const total = rows.reduce((s, r) => s + r.amount, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-bp-border bg-bp-panel shadow-2xl animate-fade-in">
        <div className="flex items-start justify-between border-b border-bp-border px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-bp-indigo">{t('drillThrough')}</p>
            <h3 className="text-lg font-semibold text-bp-heading">
              {filter.type}: {filter.value}
            </h3>
            <p className="text-xs text-bp-muted">
              {rows.length} rows · {formatPkr(total)}
            </p>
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
                <th className="px-2 py-2">Customer</th>
                <th className="px-2 py-2">Item</th>
                <th className="px-2 py-2">City</th>
                <th className="px-2 py-2">Pay</th>
                <th className="px-2 py-2">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-bp-border/70 text-bp-text">
                  <td className="px-2 py-1.5 whitespace-nowrap">{r.when}</td>
                  <td className="px-2 py-1.5">{r.who}</td>
                  <td className="px-2 py-1.5">{r.what}</td>
                  <td className="px-2 py-1.5">{r.where}</td>
                  <td className="px-2 py-1.5">{r.pay}</td>
                  <td className="px-2 py-1.5 font-semibold text-bp-heading">{formatPkr(r.amount)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="px-2 py-6 text-center text-bp-muted">
                    No matching rows in loaded datasets.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-bp-border px-5 py-3 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-bp-border px-4 py-2 text-sm font-semibold text-bp-heading hover:bg-bp-deep"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  )
}
