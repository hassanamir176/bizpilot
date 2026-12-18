import { AlertTriangle, Building2, Save, Scale } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useCompanyConfig } from '../context/CompanyConfigContext'
import {
  allowedCostMethods,
  COST_METHOD_LABELS,
  isCostMethodAllowed,
  standardShortLabel,
} from '../lib/companyConfig'
import type { AccountingStandard, CostMethod, ExpensePresentation } from '../types'

export function SettingsView() {
  const { user } = useAuth()
  const { config, updateConfig, resetConfig } = useCompanyConfig()
  const methods = allowedCostMethods(config.accountingStandard)
  const lifoBlocked =
    config.accountingStandard === 'IFRS' && !isCostMethodAllowed('IFRS', 'LIFO')

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 animate-fade-in">
      <div className="mb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-400/80">
          Company Configuration
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-bp-heading">
          Accounting Settings
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-bp-muted">
          Choose the financial reporting framework for Profit & Loss. The selection is saved on this
          device and applied to every generated P&amp;L statement.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {/* Identity */}
          <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-400">
                <Building2 className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-bp-heading">Company profile</h3>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-bp-muted">Company / store name</span>
              <input
                value={config.companyName || user?.storeName || ''}
                onChange={(e) => updateConfig({ companyName: e.target.value })}
                placeholder={user?.storeName || 'Company name'}
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-bp-heading outline-none focus:border-indigo-500"
              />
            </label>
            <label className="mt-3 block text-sm">
              <span className="mb-1 block text-xs text-bp-muted">Profile notes</span>
              <textarea
                value={config.notes}
                onChange={(e) => updateConfig({ notes: e.target.value })}
                rows={2}
                placeholder="Optional accounting policy notes…"
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-bp-heading outline-none focus:border-indigo-500"
              />
            </label>
          </section>

          {/* Standard selector */}
          <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-500">
                <Scale className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-bp-heading">Accounting standard</h3>
                <p className="text-xs text-bp-muted">Primary top-level choice for P&amp;L rules</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    id: 'IFRS' as AccountingStandard,
                    title: 'IFRS',
                    body: 'International Financial Reporting Standards (IASB), including IFRS for SMEs compatibility.',
                  },
                  {
                    id: 'US_GAAP' as AccountingStandard,
                    title: 'US GAAP',
                    body: 'United States Generally Accepted Accounting Principles (FASB ASC).',
                  },
                ] as const
              ).map((opt) => {
                const active = config.accountingStandard === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const nextMethods = allowedCostMethods(opt.id)
                      updateConfig({
                        accountingStandard: opt.id,
                        costMethod: nextMethods.includes(config.costMethod)
                          ? config.costMethod
                          : 'WEIGHTED_AVERAGE',
                        ...(opt.id === 'US_GAAP' ? { ifrsForSmes: false } : {}),
                      })
                    }}
                    className={`rounded-xl border px-4 py-3 text-left transition ${
                      active
                        ? 'border-indigo-500/50 bg-indigo-500/10 ring-1 ring-indigo-500/30'
                        : 'border-bp-border bg-bp-deep hover:border-indigo-500/30'
                    }`}
                  >
                    <p className="text-sm font-bold text-bp-heading">{opt.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-bp-muted">{opt.body}</p>
                  </button>
                )
              })}
            </div>

            {config.accountingStandard === 'IFRS' && (
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-bp-border bg-bp-deep px-3 py-3">
                <input
                  type="checkbox"
                  checked={config.ifrsForSmes}
                  onChange={(e) => updateConfig({ ifrsForSmes: e.target.checked })}
                  className="mt-0.5 accent-indigo-500"
                />
                <span>
                  <span className="block text-sm font-semibold text-bp-heading">
                    IFRS for SMEs profile note
                  </span>
                  <span className="mt-0.5 block text-xs text-bp-muted">
                    Optional sub-option when IFRS is selected. Shown on the P&amp;L badge and standards
                    footer; primary choice remains IFRS vs US GAAP.
                  </span>
                </span>
              </label>
            )}
          </section>

          {/* Cost method */}
          <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <h3 className="mb-1 text-sm font-semibold text-bp-heading">
              Inventory cost method (IAS 2 / ASC 330)
            </h3>
            <p className="mb-3 text-xs text-bp-muted">
              Active framework: <strong className="text-bp-heading">{standardShortLabel(config.accountingStandard)}</strong>
            </p>
            <div className="space-y-2">
              {(['FIFO', 'WEIGHTED_AVERAGE', 'LIFO', 'SPECIFIC_IDENTIFICATION'] as CostMethod[]).map(
                (m) => {
                  const allowed = methods.includes(m)
                  const active = config.costMethod === m
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!allowed}
                      onClick={() => allowed && updateConfig({ costMethod: m })}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                        !allowed
                          ? 'cursor-not-allowed border-rose-500/20 bg-rose-500/5 opacity-70'
                          : active
                            ? 'border-indigo-500/40 bg-indigo-500/10 text-bp-heading'
                            : 'border-bp-border bg-bp-deep text-bp-text hover:border-indigo-500/30'
                      }`}
                    >
                      <span className="font-medium">{COST_METHOD_LABELS[m]}</span>
                      {!allowed ? (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-rose-400">
                          Blocked under IFRS
                        </span>
                      ) : active ? (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-400">
                          Active
                        </span>
                      ) : null}
                    </button>
                  )
                },
              )}
            </div>
            {lifoBlocked && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>IAS 2</strong> prohibits LIFO. Under IFRS only FIFO, Weighted Average, and
                  Specific Identification are available. Switch to US GAAP to enable LIFO.
                </span>
              </div>
            )}

            {config.accountingStandard === 'IFRS' && (
              <label className="mt-4 block text-sm">
                <span className="mb-1 block text-xs text-bp-muted">
                  Expense presentation (IAS 1 / IFRS 18)
                </span>
                <select
                  value={config.expensePresentation}
                  onChange={(e) =>
                    updateConfig({ expensePresentation: e.target.value as ExpensePresentation })
                  }
                  className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-bp-heading outline-none focus:border-indigo-500"
                >
                  <option value="by_function">By function (cost of sales, selling, admin)</option>
                  <option value="by_nature">By nature (depreciation, staff, materials)</option>
                </select>
              </label>
            )}
          </section>

          {/* Accruals */}
          <section className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <h3 className="mb-3 text-sm font-semibold text-bp-heading">
              Period cut-off &amp; accruals
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['taxRatePct', 'Income tax rate %', config.taxRatePct],
                  ['salesTaxRatePct', 'Sales tax / VAT rate % (excluded from net revenue)', config.salesTaxRatePct],
                  ['monthlyDepreciation', 'Monthly depreciation / amortization (PKR)', config.monthlyDepreciation],
                  ['periodFinanceCosts', 'Period finance / interest costs (PKR)', config.periodFinanceCosts],
                  ['periodAccruedOpex', 'Accrued operating expenses (PKR)', config.periodAccruedOpex],
                  ['periodPrepaidDeferral', 'Prepaid deferral out of P&L (PKR)', config.periodPrepaidDeferral],
                ] as const
              ).map(([key, label, value]) => (
                <label key={key} className="block text-sm">
                  <span className="mb-1 block text-xs text-bp-muted">{label}</span>
                  <input
                    type="number"
                    min={0}
                    step={key.includes('Rate') ? 0.1 : 100}
                    value={value}
                    onChange={(e) => updateConfig({ [key]: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-bp-heading outline-none focus:border-indigo-500"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-bp-border bg-bp-panel p-4">
            <p className="text-[10px] font-bold uppercase tracking-wide text-bp-muted">Active badge</p>
            <p className="mt-2 inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">
              {config.accountingStandard === 'US_GAAP'
                ? 'Prepared under US GAAP'
                : config.ifrsForSmes
                  ? 'Prepared under IFRS (incl. IFRS for SMEs)'
                  : 'Prepared under IFRS'}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-bp-muted">
              Cost method: <span className="text-bp-heading">{COST_METHOD_LABELS[config.costMethod]}</span>
            </p>
            <p className="mt-1 text-xs text-bp-muted">
              Last saved: {new Date(config.updatedAt).toLocaleString()}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-400">
                <Save className="h-4 w-4" />
                Changes save automatically
              </div>
              <button
                type="button"
                onClick={resetConfig}
                className="rounded-xl border border-bp-border px-4 py-2 text-sm font-medium text-bp-muted hover:text-bp-heading"
              >
                Reset to defaults
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-bp-border bg-bp-panel p-4 text-xs leading-relaxed text-bp-muted">
            <p className="mb-2 font-semibold text-bp-heading">What changes with the standard?</p>
            <ul className="list-disc space-y-1.5 pl-4">
              <li>Income statement labels &amp; structure (IAS 1/IFRS 18 vs ASC 220)</li>
              <li>Inventory costing options (LIFO blocked under IFRS)</li>
              <li>Write-down reversals (allowed IFRS / blocked US GAAP)</li>
              <li>Revenue collectibility notes (IFRS 15 vs ASC 606)</li>
              <li>Standards reference footer on every P&amp;L</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
