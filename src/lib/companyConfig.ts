import type {
  AccountingStandard,
  CompanyAccountingConfig,
  CostMethod,
} from '../types'

export const COMPANY_CONFIG_STORAGE_KEY = 'bizpilot.company.accounting.v1'

export const DEFAULT_COMPANY_CONFIG: CompanyAccountingConfig = {
  companyName: 'Al-Madina Cash & Carry',
  accountingStandard: 'IFRS',
  ifrsForSmes: true,
  costMethod: 'WEIGHTED_AVERAGE',
  expensePresentation: 'by_function',
  taxRatePct: 29,
  monthlyDepreciation: 18500,
  periodFinanceCosts: 6200,
  periodAccruedOpex: 24500,
  periodPrepaidDeferral: 3500,
  salesTaxRatePct: 0,
  notes:
    'Demo profile: IFRS for SMEs · Weighted Average inventory · Al-Madina Lahore flagship + Karachi / Islamabad branches.',
  updatedAt: new Date().toISOString(),
}

/** Cost methods allowed under each framework */
export function allowedCostMethods(standard: AccountingStandard): CostMethod[] {
  if (standard === 'IFRS') {
    return ['FIFO', 'WEIGHTED_AVERAGE', 'SPECIFIC_IDENTIFICATION']
  }
  return ['FIFO', 'WEIGHTED_AVERAGE', 'LIFO', 'SPECIFIC_IDENTIFICATION']
}

export function isCostMethodAllowed(standard: AccountingStandard, method: CostMethod): boolean {
  return allowedCostMethods(standard).includes(method)
}

export function standardBadgeLabel(config: CompanyAccountingConfig): string {
  if (config.accountingStandard === 'US_GAAP') return 'Prepared under US GAAP'
  if (config.ifrsForSmes) return 'Prepared under IFRS (incl. IFRS for SMEs)'
  return 'Prepared under IFRS'
}

export function standardShortLabel(standard: AccountingStandard): string {
  return standard === 'US_GAAP' ? 'US GAAP' : 'IFRS'
}

export function loadCompanyConfig(): CompanyAccountingConfig {
  try {
    const raw = localStorage.getItem(COMPANY_CONFIG_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_COMPANY_CONFIG }
    const parsed = JSON.parse(raw) as Partial<CompanyAccountingConfig>
    const merged: CompanyAccountingConfig = {
      ...DEFAULT_COMPANY_CONFIG,
      ...parsed,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    }
    // Enforce IFRS LIFO ban on load
    if (!isCostMethodAllowed(merged.accountingStandard, merged.costMethod)) {
      merged.costMethod = 'WEIGHTED_AVERAGE'
    }
    if (merged.accountingStandard === 'US_GAAP') {
      merged.ifrsForSmes = false
    }
    return merged
  } catch {
    return { ...DEFAULT_COMPANY_CONFIG }
  }
}

export function saveCompanyConfig(config: CompanyAccountingConfig) {
  const next = {
    ...config,
    updatedAt: new Date().toISOString(),
  }
  localStorage.setItem(COMPANY_CONFIG_STORAGE_KEY, JSON.stringify(next))
  return next
}

export const COST_METHOD_LABELS: Record<CostMethod, string> = {
  FIFO: 'FIFO (First-In, First-Out)',
  WEIGHTED_AVERAGE: 'Weighted Average Cost',
  LIFO: 'LIFO (Last-In, First-Out)',
  SPECIFIC_IDENTIFICATION: 'Specific Identification',
}
