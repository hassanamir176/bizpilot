import { Pause, Play, Store, X } from 'lucide-react'
import { useData } from '../context/DataContext'
import { posTypeLabel } from '../lib/posSimulator'
import type { PosType } from '../types'

export function PosModal() {
  const {
    posModalOpen,
    setPosModalOpen,
    posConfig,
    setPosConfig,
    toggleLiveFeed,
    loadGrocerySample,
  } = useData()

  if (!posModalOpen) return null

  const mappingFields: { key: keyof typeof posConfig.mapping; label: string; optional?: boolean }[] = [
    { key: 'receiptId', label: 'Receipt ID' },
    { key: 'timestamp', label: 'Date / Timestamp' },
    { key: 'item', label: 'Item Name / SKU' },
    { key: 'qty', label: 'Quantity' },
    { key: 'unitPrice', label: 'Unit Price' },
    { key: 'discount', label: 'Discount' },
    { key: 'billTotal', label: 'Bill Total' },
    { key: 'paymentMode', label: 'Payment Method' },
    { key: 'cashierId', label: 'Cashier / Terminal ID' },
    { key: 'customer', label: 'Customer Name' },
    { key: 'city', label: 'City / Branch' },
    { key: 'costPrice', label: 'Cost Price (optional)', optional: true },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-bp-border bg-bp-panel shadow-2xl animate-fade-in">
        <div className="flex items-center justify-between border-b border-bp-border px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Connect Grocery POS</h2>
              <p className="text-xs text-slate-400">
                Standard retail fields only · no invented COGS · no API keys
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPosModalOpen(false)}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Shop Name
              </span>
              <input
                value={posConfig.shopName}
                onChange={(e) => setPosConfig({ ...posConfig, shopName: e.target.value })}
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                placeholder="Al-Madina Cash & Carry"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                POS Type
              </span>
              <select
                value={posConfig.posType}
                onChange={(e) => setPosConfig({ ...posConfig, posType: e.target.value as PosType })}
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              >
                {(['sqlite', 'folder', 'cloud'] as PosType[]).map((t) => (
                  <option key={t} value={t}>
                    {posTypeLabel(t)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-400">
                Sync Interval (seconds)
              </span>
              <input
                type="number"
                min={2}
                max={60}
                value={posConfig.syncIntervalSec}
                onChange={(e) =>
                  setPosConfig({ ...posConfig, syncIntervalSec: Number(e.target.value) || 4 })
                }
                className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
              Field Mapping (standard retail / grocery POS)
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {mappingFields.map((f) => (
                <label key={f.key} className="block text-sm">
                  <span className="mb-1 block text-[11px] text-slate-500">
                    {f.label}
                    {f.optional ? ' — leave blank if not in export' : ''}
                  </span>
                  <input
                    value={posConfig.mapping[f.key]}
                    onChange={(e) =>
                      setPosConfig({
                        ...posConfig,
                        mapping: { ...posConfig.mapping, [f.key]: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-bp-border bg-bp-deep px-3 py-1.5 text-sm text-slate-200 outline-none focus:border-indigo-500"
                    placeholder={f.optional ? 'Optional' : undefined}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-bp-border bg-bp-deep p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-white">Live POS Feed</p>
              <p className="text-xs text-slate-400">
                Simulate multi-line tickets with cashiers, discounts & peak-hour timestamps
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleLiveFeed(!posConfig.liveFeed)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                posConfig.liveFeed
                  ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                  : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              {posConfig.liveFeed ? (
                <>
                  <Pause className="h-4 w-4" /> Pause Live POS Feed
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Start Live POS Feed
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-bp-border px-5 py-4">
          <button
            type="button"
            onClick={() => {
              loadGrocerySample()
              setPosModalOpen(false)
            }}
            className="rounded-lg border border-bp-border px-4 py-2 text-sm text-slate-300 hover:border-indigo-500/50 hover:text-white"
          >
            Load Grocery POS Sample
          </button>
          <button
            type="button"
            onClick={() => setPosModalOpen(false)}
            className="rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-sm font-semibold text-white text-on-accent hover:opacity-90"
          >
            Save Connection
          </button>
        </div>
      </div>
    </div>
  )
}
