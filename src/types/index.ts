export type ViewMode = 'chat' | 'insights' | 'operations' | 'pnl' | 'settings'
export type Language = 'EN' | 'UR'
export type DatasetKind = 'seed' | 'upload' | 'pos'

/** Top-level financial reporting framework */
export type AccountingStandard = 'IFRS' | 'US_GAAP'
/** Inventory costing — LIFO prohibited under IFRS (IAS 2) */
export type CostMethod = 'FIFO' | 'WEIGHTED_AVERAGE' | 'LIFO' | 'SPECIFIC_IDENTIFICATION'
/** IFRS IAS 1 / IFRS 18 expense presentation choice */
export type ExpensePresentation = 'by_function' | 'by_nature'

export interface CompanyAccountingConfig {
  companyName: string
  accountingStandard: AccountingStandard
  /** Optional profile note when IFRS is selected (IFRS for SMEs compatibility) */
  ifrsForSmes: boolean
  costMethod: CostMethod
  expensePresentation: ExpensePresentation
  /** Default income tax rate % for period tax expense estimate */
  taxRatePct: number
  /** Monthly depreciation / amortization accrual (IAS 16 / ASC 360) */
  monthlyDepreciation: number
  /** Period finance / interest costs (IAS 23 / ASC 835 proxy) */
  periodFinanceCosts: number
  /** Accrued operating expenses not yet in POS (period cut-off) */
  periodAccruedOpex: number
  /** Prepaid expenses to defer out of current P&L */
  periodPrepaidDeferral: number
  /** Assumed sales-tax / VAT rate collected for authorities (excluded from net revenue) */
  salesTaxRatePct: number
  notes: string
  updatedAt: string
}

export type PnLLineId =
  | 'gross_revenue'
  | 'sales_returns_discounts'
  | 'sales_tax_excluded'
  | 'net_revenue'
  | 'cogs'
  | 'inventory_write_down'
  | 'inventory_write_down_reversal'
  | 'gross_profit'
  | 'operating_expenses'
  | 'depreciation'
  | 'operating_profit'
  | 'finance_costs'
  | 'non_operating'
  | 'profit_before_tax'
  | 'income_tax'
  | 'net_income'
  | 'oci_note'

export interface PnLDrillRow {
  id: string
  when: string
  source: string
  description: string
  amount: number
  accountBucket: string
}

export interface PnLLineItem {
  id: PnLLineId
  label: string
  amount: number
  indent: number
  bold?: boolean
  isTotal?: boolean
  /** IFRS disallows extraordinary items — never emit those */
  standardNote?: string
  drillRows: PnLDrillRow[]
}

export interface Customer {
  id: string
  name: string
  city: string
  phone: string
  email?: string
}

export interface Payment {
  id: string
  customerId: string
  customerName: string
  amount: number
  method: string
  date: string
  status: 'received' | 'pending' | 'partial'
}

export interface Sale {
  id: string
  customerId: string
  customerName: string
  product: string
  quantity: number
  unitPrice: number
  total: number
  city: string
  date: string
  paymentMethod?: string
}

/** Standard retail / grocery POS line — no invented COGS unless present in source. */
export interface PosTransaction {
  id: string
  receiptId: string
  timestamp: string
  item: string
  qty: number
  unitPrice: number
  discount: number
  /** Line total: ideally Qty × Unit Price − Discount */
  lineTotal: number
  /** Receipt-level bill total (same across lines of one receipt) */
  billTotal: number
  paymentMode: string
  customerName: string
  cashierId: string
  city: string
  /** Only set when Cost Price exists in the uploaded sheet / sample mapping */
  costPrice?: number
  live?: boolean
  /** Fields detected as present in the source row (for hygiene / adapt) */
  presentFields?: string[]
}

export interface DatasetMeta {
  id: string
  name: string
  kind: DatasetKind
  rows: number
  sheets: string[]
  loadedAt: string
  description?: string
}

export interface ChatChartSpec {
  type: 'bar' | 'donut'
  title: string
  data: { name: string; value: number }[]
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  language?: Language
  chart?: ChatChartSpec
  timestamp: string
}

export type PosType = 'sqlite' | 'folder' | 'cloud'

export interface PosFieldMapping {
  receiptId: string
  timestamp: string
  customer: string
  item: string
  qty: string
  unitPrice: string
  discount: string
  billTotal: string
  paymentMode: string
  cashierId: string
  city: string
  /** Optional — leave blank if not in POS export */
  costPrice: string
}

export interface PosConfig {
  shopName: string
  posType: PosType
  syncIntervalSec: number
  mapping: PosFieldMapping
  liveFeed: boolean
}

export interface KpiMetrics {
  totalRevenue: number
  paymentsReceived: number
  outstandingBalance: number
  totalCustomers: number
  activeSkus: number
  revenueTrend: number
  paymentsTrend: number
  outstandingTrend: number
  customersTrend: number
}

export interface Aggregates {
  revenueByProduct: { name: string; value: number }[]
  revenueByCity: { name: string; value: number }[]
  paymentMethods: { name: string; value: number }[]
  topCustomers: { name: string; value: number; city?: string }[]
  insights: InsightCard[]
}

export interface InsightCard {
  id: string
  title: string
  body: string
  tone: 'positive' | 'warning' | 'info'
}

export interface AppDataState {
  customers: Customer[]
  payments: Payment[]
  sales: Sale[]
  posTransactions: PosTransaction[]
  datasets: DatasetMeta[]
  mode: 'seed' | 'grocery' | 'mixed'
}

export interface FieldAvailability {
  receiptId: boolean
  timestamp: boolean
  item: boolean
  qty: boolean
  unitPrice: boolean
  discount: boolean
  billTotal: boolean
  paymentMode: boolean
  customerName: boolean
  cashierId: boolean
  city: boolean
  costPrice: boolean
}
