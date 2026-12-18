import { X } from 'lucide-react'
import { useData } from '../context/DataContext'

export function DatasetInspector() {
  const { inspectDataset, setInspectDataset } = useData()
  if (!inspectDataset) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-xl border border-bp-border bg-bp-panel p-5 animate-fade-in">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-400">Dataset</p>
            <h3 className="text-lg font-semibold text-white">{inspectDataset.name}</h3>
          </div>
          <button
            type="button"
            onClick={() => setInspectDataset(null)}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between border-b border-bp-border pb-2">
            <dt className="text-slate-500">Kind</dt>
            <dd className="text-slate-200">{inspectDataset.kind}</dd>
          </div>
          <div className="flex justify-between border-b border-bp-border pb-2">
            <dt className="text-slate-500">Rows</dt>
            <dd className="text-slate-200">{inspectDataset.rows}</dd>
          </div>
          <div className="flex justify-between border-b border-bp-border pb-2">
            <dt className="text-slate-500">Sheets</dt>
            <dd className="text-right text-slate-200">{inspectDataset.sheets.join(', ')}</dd>
          </div>
          <div className="flex justify-between border-b border-bp-border pb-2">
            <dt className="text-slate-500">Loaded</dt>
            <dd className="text-slate-200">
              {new Date(inspectDataset.loadedAt).toLocaleString()}
            </dd>
          </div>
          {inspectDataset.description && (
            <p className="text-slate-400">{inspectDataset.description}</p>
          )}
        </dl>
      </div>
    </div>
  )
}
