import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { seedCustomers, seedDatasets, seedPayments, seedSales } from '../data/seedData'
import { parseExcelFiles } from '../lib/excelParser'
import {
  AL_MADINA_PNL_DEFAULTS,
  buildGrocerySampleDataset,
  createPosTransactionsBatch,
  defaultPosConfig,
} from '../lib/posSimulator'
import { loadCompanyConfig, saveCompanyConfig } from '../lib/companyConfig'
import type {
  AppDataState,
  ChatMessage,
  DatasetMeta,
  Language,
  PosConfig,
  ViewMode,
} from '../types'

interface DataContextValue {
  view: ViewMode
  setView: (v: ViewMode) => void
  language: Language
  setLanguage: (l: Language) => void
  data: AppDataState
  messages: ChatMessage[]
  addUserMessage: (text: string) => void
  posConfig: PosConfig
  setPosConfig: (c: PosConfig | ((prev: PosConfig) => PosConfig)) => void
  posModalOpen: boolean
  setPosModalOpen: (open: boolean) => void
  liveContext: boolean
  uploadFiles: (files: FileList | File[]) => Promise<void>
  loadGrocerySample: () => void
  toggleLiveFeed: (enabled: boolean) => void
  inspectDataset: DatasetMeta | null
  setInspectDataset: (d: DatasetMeta | null) => void
  resetToSeed: () => void
}

const DataContext = createContext<DataContextValue | null>(null)

function uid(prefix = 'm') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function initialData(): AppDataState {
  return {
    customers: seedCustomers,
    payments: seedPayments,
    sales: seedSales,
    posTransactions: [],
    datasets: seedDatasets,
    mode: 'seed',
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<ViewMode>('chat')
  const [language, setLanguage] = useState<Language>('EN')
  const [data, setData] = useState<AppDataState>(initialData)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [posConfig, setPosConfig] = useState<PosConfig>(defaultPosConfig)
  const [posModalOpen, setPosModalOpen] = useState(false)
  const [inspectDataset, setInspectDataset] = useState<DatasetMeta | null>(null)
  const liveTimer = useRef<number | null>(null)

  const liveContext =
    data.datasets.length > 0 ||
    posConfig.liveFeed ||
    data.mode === 'grocery' ||
    data.posTransactions.length > 0

  const pushSystem = useCallback((content: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: uid('sys'),
        role: 'system',
        content,
        timestamp: new Date().toISOString(),
      },
    ])
  }, [])

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      const parsed = await parseExcelFiles(files)
      const hasPos = parsed.posTransactions.length > 0
      setData((prev) => ({
        customers: parsed.customers.length ? [...prev.customers, ...parsed.customers] : prev.customers,
        payments: parsed.payments.length ? [...prev.payments, ...parsed.payments] : prev.payments,
        sales: parsed.sales.length ? [...prev.sales, ...parsed.sales] : prev.sales,
        posTransactions: hasPos
          ? [...parsed.posTransactions, ...prev.posTransactions]
          : prev.posTransactions,
        datasets: [...prev.datasets.filter((d) => d.kind !== 'seed'), ...parsed.datasets],
        mode: hasPos || prev.posTransactions.length ? (parsed.sales.length || parsed.customers.length ? 'mixed' : 'grocery') : 'mixed',
      }))
      const names = parsed.datasets.map((d) => d.name).join(', ')
      pushSystem(
        hasPos
          ? `Loaded POS file(s) **${names}** (${parsed.posTransactions.length} lines). Peak hours, velocity, payment mix, discount hygiene & what-if simulator are ready. Missing standard fields are flagged in Data Quality.`
          : `Loaded **${names}** (${parsed.datasets.reduce((s, d) => s + d.rows, 0)} rows). Your business data is ready — ask me anything in English or Urdu.`,
      )
    },
    [pushSystem],
  )

  const loadGrocerySample = useCallback(() => {
    const { transactions, dataset, payments, customers } = buildGrocerySampleDataset(55)
    setData({
      customers,
      payments,
      sales: [],
      posTransactions: transactions,
      datasets: [dataset],
      mode: 'grocery',
    })
    // Align company P&L profile with Al-Madina demo numbers
    try {
      const prev = loadCompanyConfig()
      const next = saveCompanyConfig({
        ...prev,
        ...AL_MADINA_PNL_DEFAULTS,
        accountingStandard: prev.accountingStandard,
        ifrsForSmes: prev.accountingStandard === 'IFRS' ? prev.ifrsForSmes || true : false,
        costMethod: prev.costMethod === 'LIFO' && prev.accountingStandard === 'IFRS' ? 'WEIGHTED_AVERAGE' : prev.costMethod,
      })
      window.dispatchEvent(new CustomEvent('bizpilot:company-config', { detail: next }))
    } catch {
      /* ignore */
    }
    const ali = customers.find((c) => c.name === 'Ali Kiryana')
    const withCost = transactions.filter((t) => t.costPrice != null && t.costPrice > 0).length
    pushSystem(
      `Connected **Al-Madina Cash & Carry** demo · **${transactions.length}** POS lines · **${withCost}** with COGS · **${customers.length}** contacts` +
        (ali ? ` · **Ali Kiryana ${ali.phone}**` : '') +
        `. P&L, Insights, and chat are ready for client demo.`,
    )
  }, [pushSystem])

  const toggleLiveFeed = useCallback(
    (enabled: boolean) => {
      setPosConfig((prev) => ({ ...prev, liveFeed: enabled }))
      if (enabled) {
        setData((prev) => {
          if (prev.posTransactions.length === 0) {
            const { transactions, dataset, payments, customers } = buildGrocerySampleDataset(20)
            return {
              customers,
              payments,
              sales: [],
              posTransactions: transactions,
              datasets: prev.datasets.some((d) => d.kind === 'pos')
                ? prev.datasets.map((d) => (d.kind === 'pos' ? { ...d, rows: transactions.length } : d))
                : [...prev.datasets.filter((d) => d.kind !== 'seed'), dataset],
              mode: 'grocery',
            }
          }
          return { ...prev, mode: 'grocery' }
        })
        pushSystem(`Live POS feed **started** for ${posConfig.shopName}. Incoming tickets will refresh charts and chat context.`)
      } else {
        pushSystem('Live POS feed **paused**. Existing tickets remain in context.')
      }
    },
    [posConfig.shopName, pushSystem],
  )

  useEffect(() => {
    if (liveTimer.current) {
      window.clearInterval(liveTimer.current)
      liveTimer.current = null
    }
    if (!posConfig.liveFeed) return

    liveTimer.current = window.setInterval(() => {
      const batch = createPosTransactionsBatch(true)
      setData((prev) => {
        const posTransactions = [...batch, ...prev.posTransactions].slice(0, 400)
        const datasets = prev.datasets.map((d) =>
          d.kind === 'pos' ? { ...d, rows: posTransactions.length, loadedAt: new Date().toISOString() } : d,
        )
        const hasPos = datasets.some((d) => d.kind === 'pos')
        return {
          ...prev,
          posTransactions,
          datasets: hasPos
            ? datasets
            : [
                ...datasets,
                {
                  id: 'ds-grocery-pos',
                  name: 'Grocery POS Stream',
                  kind: 'pos',
                  rows: posTransactions.length,
                  sheets: ['Live Tickets'],
                  loadedAt: new Date().toISOString(),
                  description: posConfig.shopName,
                },
              ],
          mode: 'grocery',
        }
      })
    }, Math.max(2, posConfig.syncIntervalSec) * 1000)

    return () => {
      if (liveTimer.current) window.clearInterval(liveTimer.current)
    }
  }, [posConfig.liveFeed, posConfig.syncIntervalSec, posConfig.shopName])

  const addUserMessage = useCallback((text: string) => {
    setMessages((prev) => [
      ...prev,
      { id: uid('u'), role: 'user', content: text, timestamp: new Date().toISOString() },
    ])
  }, [])

  const resetToSeed = useCallback(() => {
    setData(initialData())
    setPosConfig(defaultPosConfig)
    pushSystem('Restored baseline seed datasets (`customers.xlsx`, `payments.xlsx`, `sales.xlsx`).')
  }, [pushSystem])

  // Expose a way for ChatView to append assistant replies after querying
  const value = useMemo<DataContextValue>(
    () => ({
      view,
      setView,
      language,
      setLanguage,
      data,
      messages,
      addUserMessage,
      posConfig,
      setPosConfig,
      posModalOpen,
      setPosModalOpen,
      liveContext,
      uploadFiles,
      loadGrocerySample,
      toggleLiveFeed,
      inspectDataset,
      setInspectDataset,
      resetToSeed,
    }),
    [
      view,
      language,
      data,
      messages,
      addUserMessage,
      posConfig,
      posModalOpen,
      liveContext,
      uploadFiles,
      loadGrocerySample,
      toggleLiveFeed,
      inspectDataset,
      resetToSeed,
    ],
  )

  // Allow ChatView to push assistant messages via a custom event for simplicity
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<ChatMessage>).detail
      setMessages((prev) => [...prev, detail])
    }
    window.addEventListener('bizpilot:assistant', handler as EventListener)
    return () => window.removeEventListener('bizpilot:assistant', handler as EventListener)
  }, [])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used within DataProvider')
  return ctx
}

export function emitAssistantMessage(message: Omit<ChatMessage, 'id' | 'timestamp'> & { id?: string; timestamp?: string }) {
  window.dispatchEvent(
    new CustomEvent<ChatMessage>('bizpilot:assistant', {
      detail: {
        id: message.id ?? uid('a'),
        role: message.role,
        content: message.content,
        language: message.language,
        chart: message.chart,
        timestamp: message.timestamp ?? new Date().toISOString(),
      },
    }),
  )
}
