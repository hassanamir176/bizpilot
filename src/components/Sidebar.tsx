import {
  Activity,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Scale,
  Settings,
  Store,
  Upload,
  X,
} from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useLocale } from '../context/LocaleContext'
import type { ViewMode } from '../types'
import type { UiStringKey } from '../i18n/ui'

const navItems: { id: ViewMode; labelKey: UiStringKey; icon: typeof MessageSquare }[] = [
  { id: 'chat', labelKey: 'chatNav', icon: MessageSquare },
  { id: 'insights', labelKey: 'insightsNav', icon: LayoutDashboard },
  { id: 'operations', labelKey: 'operationsNav', icon: Activity },
  { id: 'pnl', labelKey: 'pnlNav', icon: Scale },
  { id: 'settings', labelKey: 'settingsNav', icon: Settings },
]

export function Sidebar() {
  const {
    view,
    setView,
    uploadFiles,
    setPosModalOpen,
    data,
    setInspectDataset,
    posConfig,
  } = useData()
  const { user, signOut } = useAuth()
  const { t } = useLocale()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const onFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length) return
      await uploadFiles(files)
      setMobileOpen(false)
    },
    [uploadFiles],
  )

  const nav = (
    <>
      <div className="relative border-b border-bp-border px-5 py-5">
        <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-indigo-500/20 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-bold text-white text-on-accent shadow-lg shadow-indigo-500/30">
            BP
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold tracking-tight text-bp-heading">BizPilot</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-bp-muted">
              Enterprise Intelligence
            </p>
          </div>
        </div>
        {user && (
          <div className="relative mt-4 space-y-1 rounded-xl border border-bp-border bg-bp-deep px-3 py-2.5">
            <p className="break-words text-sm font-semibold leading-snug text-bp-heading">
              {user.storeName}
            </p>
            <p className="break-words text-xs font-medium leading-snug text-bp-text">
              {user.ownerName}
            </p>
            <p className="text-[11px] font-semibold text-bp-indigo">
              {user.city}
              <span className="mx-1.5 text-bp-muted">·</span>
              <span className="text-bp-muted">{user.plan}</span>
            </p>
          </div>
        )}
      </div>

      <nav className="space-y-1.5 px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = view === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id)
                setMobileOpen(false)
              }}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold tracking-tight transition ${
                active
                  ? 'bg-indigo-500/15 text-bp-indigo ring-1 ring-indigo-500/25'
                  : 'text-bp-text hover:bg-bp-deep hover:text-bp-heading'
              }`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  active
                    ? 'bg-indigo-500 text-white text-on-accent shadow-md shadow-indigo-500/25'
                    : 'bg-bp-deep text-bp-muted group-hover:text-bp-indigo'
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="leading-snug">{t(item.labelKey)}</span>
            </button>
          )
        })}
      </nav>

      <div className="space-y-3 px-3 pb-4">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void onFiles(e.dataTransfer.files)
          }}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border border-dashed p-4 text-center transition ${
            dragging
              ? 'border-indigo-400 bg-indigo-500/10 scale-[1.01]'
              : 'border-bp-border bg-bp-deep hover:border-indigo-500/50 hover:bg-indigo-500/5'
          }`}
        >
          <Upload className="mx-auto mb-2 h-5 w-5 text-bp-indigo" />
          <p className="text-sm font-semibold text-bp-heading">{t('uploadExcel')}</p>
          <p className="mt-1 text-[11px] font-medium text-bp-muted">.xlsx · .xls · .csv · multi-file</p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            multiple
            className="hidden"
            onChange={(e) => void onFiles(e.target.files)}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setPosModalOpen(true)
            setMobileOpen(false)
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-bp-border bg-gradient-to-br from-bp-panel to-bp-deep p-4 text-left transition hover:border-violet-500/50 hover:shadow-md"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-bp-purple">
            <Store className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-bp-heading">{t('connectPos')}</p>
            <p className="text-[11px] font-medium text-bp-muted">
              {posConfig.liveFeed ? 'Live feed running' : posConfig.shopName}
            </p>
          </div>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto border-t border-bp-border px-3 py-4">
        <p className="mb-2 flex items-center gap-2 px-1 text-[10px] font-bold uppercase tracking-[0.16em] text-bp-muted">
          <Database className="h-3 w-3" />
          {t('datasets')}
        </p>
        <div className="space-y-2">
          {data.datasets.map((ds) => (
            <button
              key={ds.id}
              type="button"
              onClick={() => setInspectDataset(ds)}
              className="w-full rounded-xl border border-bp-border bg-bp-deep px-3 py-2.5 text-left transition hover:border-indigo-500/40 hover:bg-indigo-500/5"
            >
              <div className="flex items-start gap-2">
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-bp-indigo" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-bp-heading">{ds.name}</p>
                  <p className="text-[11px] font-medium text-bp-muted">
                    {ds.rows} rows · {ds.sheets.join(', ')}
                  </p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-bp-muted/80">
                    {ds.kind}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-bp-border p-3">
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-bp-border px-3 py-2.5 text-sm font-semibold text-bp-muted transition hover:border-rose-500/40 hover:bg-rose-500/5 hover:text-rose-600"
        >
          <LogOut className="h-4 w-4" />
          {t('signOut')}
        </button>
      </div>
    </>
  )

  return (
    <>
      <button
        type="button"
        className="fixed left-3 top-3 z-40 rounded-xl border border-bp-border bg-bp-panel/90 p-2 text-bp-heading backdrop-blur lg:hidden"
        onClick={() => setMobileOpen(true)}
      >
        <Menu className="h-5 w-5" />
      </button>

      <aside className="hidden h-full w-[270px] shrink-0 flex-col border-r border-bp-border bg-bp-panel/95 lg:flex">
        {nav}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex h-full w-[300px] flex-col bg-bp-panel shadow-2xl animate-slide-in">
            <button
              type="button"
              className="absolute right-3 top-3 rounded-lg p-2 text-bp-muted"
              onClick={() => setMobileOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
            {nav}
          </aside>
        </div>
      )}
    </>
  )
}
