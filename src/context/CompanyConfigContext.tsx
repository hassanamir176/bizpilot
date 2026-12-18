import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  DEFAULT_COMPANY_CONFIG,
  isCostMethodAllowed,
  loadCompanyConfig,
  saveCompanyConfig,
} from '../lib/companyConfig'
import type { CompanyAccountingConfig, CostMethod } from '../types'

interface CompanyConfigContextValue {
  config: CompanyAccountingConfig
  updateConfig: (patch: Partial<CompanyAccountingConfig>) => void
  resetConfig: () => void
}

const CompanyConfigContext = createContext<CompanyConfigContextValue | null>(null)

export function CompanyConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<CompanyAccountingConfig>(() => loadCompanyConfig())

  useEffect(() => {
    const onExternal = (e: Event) => {
      const detail = (e as CustomEvent<CompanyAccountingConfig>).detail
      if (detail) setConfig(detail)
    }
    window.addEventListener('bizpilot:company-config', onExternal as EventListener)
    return () => window.removeEventListener('bizpilot:company-config', onExternal as EventListener)
  }, [])

  const updateConfig = useCallback((patch: Partial<CompanyAccountingConfig>) => {
    setConfig((prev) => {
      const next: CompanyAccountingConfig = { ...prev, ...patch }
      if (next.accountingStandard === 'US_GAAP') {
        next.ifrsForSmes = false
      }
      if (!isCostMethodAllowed(next.accountingStandard, next.costMethod)) {
        // Auto-correct illegal LIFO under IFRS
        next.costMethod = 'WEIGHTED_AVERAGE' as CostMethod
      }
      return saveCompanyConfig(next)
    })
  }, [])

  const resetConfig = useCallback(() => {
    setConfig(saveCompanyConfig({ ...DEFAULT_COMPANY_CONFIG }))
  }, [])

  const value = useMemo(
    () => ({ config, updateConfig, resetConfig }),
    [config, updateConfig, resetConfig],
  )

  return (
    <CompanyConfigContext.Provider value={value}>{children}</CompanyConfigContext.Provider>
  )
}

export function useCompanyConfig() {
  const ctx = useContext(CompanyConfigContext)
  if (!ctx) throw new Error('useCompanyConfig must be used within CompanyConfigProvider')
  return ctx
}
