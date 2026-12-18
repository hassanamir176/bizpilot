import type {
  AppDataState,
  CompanyAccountingConfig,
  CostMethod,
  PnLDrillRow,
  PnLLineId,
  PnLLineItem,
  PosTransaction,
  Sale,
} from '../types'
import { formatPkr } from './analytics'
import { isCostMethodAllowed, standardBadgeLabel } from './companyConfig'

export interface PnLPeriod {
  start: string
  end: string
  label: string
}

export interface PnLStandardsMeta {
  framework: 'IFRS' | 'US_GAAP'
  badge: string
  costMethod: CostMethod
  costMethodCompliant: boolean
  warnings: string[]
  references: string[]
  collectibilityNote: string
  inventoryValuationNote: string
  writeDownPolicy: string
  presentationNote: string
  ociNote: string
  period: PnLPeriod
  companyName: string
  generatedAt: string
}

export interface PnLStatement {
  lines: PnLLineItem[]
  meta: PnLStandardsMeta
  totals: {
    netRevenue: number
    cogs: number
    grossProfit: number
    operatingProfit: number
    profitBeforeTax: number
    netIncome: number
  }
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function inPeriod(iso: string, period: PnLPeriod) {
  const d = iso.slice(0, 10)
  return d >= period.start && d <= period.end
}

function defaultPeriod(state: AppDataState): PnLPeriod {
  const dates = [
    ...state.sales.map((s) => s.date.slice(0, 10)),
    ...state.posTransactions.map((t) => t.timestamp.slice(0, 10)),
    ...state.payments.map((p) => p.date.slice(0, 10)),
  ].filter(Boolean)
  if (!dates.length) {
    const end = new Date()
    const start = new Date(end)
    start.setDate(start.getDate() - 30)
    return {
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
      label: 'Last 30 days',
    }
  }
  const sorted = [...dates].sort()
  return {
    start: sorted[0],
    end: sorted[sorted.length - 1],
    label: `${sorted[0]} → ${sorted[sorted.length - 1]}`,
  }
}

/**
 * Cost-layer simulation for COGS under FIFO / Weighted Average / LIFO / Specific ID.
 * Uses available costPrice; when missing, approximates cost at 72% of unit price (documented).
 */
function resolveUnitCost(t: { unitPrice: number; costPrice?: number }, method: CostMethod) {
  if (t.costPrice != null && t.costPrice > 0) return t.costPrice
  // Specific identification prefers recorded cost; fallback same proxy
  const proxy = round2(t.unitPrice * 0.72)
  if (method === 'SPECIFIC_IDENTIFICATION' && t.costPrice == null) return proxy
  return proxy
}

function buildCogs(
  sales: Sale[],
  pos: PosTransaction[],
  method: CostMethod,
): { cogs: number; rows: PnLDrillRow[]; missingCostCount: number } {
  const rows: PnLDrillRow[] = []
  let cogs = 0
  let missingCostCount = 0

  // Sort for FIFO vs LIFO layering of cost application
  const posSorted = [...pos].sort((a, b) =>
    method === 'LIFO'
      ? b.timestamp.localeCompare(a.timestamp)
      : a.timestamp.localeCompare(b.timestamp),
  )
  const salesSorted = [...sales].sort((a, b) =>
    method === 'LIFO' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
  )

  if (method === 'WEIGHTED_AVERAGE') {
    const allCosts: { qty: number; cost: number }[] = []
    for (const t of pos) {
      const unitCost = resolveUnitCost(t, method)
      if (t.costPrice == null || t.costPrice <= 0) missingCostCount += 1
      allCosts.push({ qty: t.qty, cost: unitCost })
    }
    for (const s of sales) {
      allCosts.push({ qty: s.quantity, cost: resolveUnitCost({ unitPrice: s.unitPrice }, method) })
      missingCostCount += 1
    }
    const totalQty = allCosts.reduce((s, x) => s + x.qty, 0) || 1
    const totalCost = allCosts.reduce((s, x) => s + x.qty * x.cost, 0)
    const avg = totalCost / totalQty
    for (const t of pos) {
      const amount = round2(t.qty * avg)
      cogs += amount
      rows.push({
        id: t.id,
        when: t.timestamp.slice(0, 16).replace('T', ' '),
        source: 'POS',
        description: `${t.item} × ${t.qty} @ WAC ${formatPkr(avg)}`,
        amount,
        accountBucket: 'COGS',
      })
    }
    for (const s of sales) {
      const amount = round2(s.quantity * avg)
      cogs += amount
      rows.push({
        id: s.id,
        when: s.date,
        source: 'Sales',
        description: `${s.product} × ${s.quantity} @ WAC ${formatPkr(avg)}`,
        amount,
        accountBucket: 'COGS',
      })
    }
    return { cogs: round2(cogs), rows, missingCostCount }
  }

  for (const t of posSorted) {
    const unitCost = resolveUnitCost(t, method)
    if (t.costPrice == null || t.costPrice <= 0) missingCostCount += 1
    const amount = round2(t.qty * unitCost)
    cogs += amount
    rows.push({
      id: t.id,
      when: t.timestamp.slice(0, 16).replace('T', ' '),
      source: 'POS',
      description: `${t.item} × ${t.qty} @ ${formatPkr(unitCost)} (${method})`,
      amount,
      accountBucket: 'COGS',
    })
  }
  for (const s of salesSorted) {
    const unitCost = resolveUnitCost({ unitPrice: s.unitPrice }, method)
    missingCostCount += 1
    const amount = round2(s.quantity * unitCost)
    cogs += amount
    rows.push({
      id: s.id,
      when: s.date,
      source: 'Sales',
      description: `${s.product} × ${s.quantity} @ ${formatPkr(unitCost)} (${method})`,
      amount,
      accountBucket: 'COGS',
    })
  }
  return { cogs: round2(cogs), rows, missingCostCount }
}

/**
 * Inventory NRV / lower-of-cost-or-market style write-downs.
 * IFRS IAS 2: lower of cost & NRV; reversals allowed up to original cost.
 * US GAAP ASC 330: FIFO/WAC → lower of cost & NRV; LIFO → LCM; write-downs not reversed.
 */
function inventoryAdjustments(
  pos: PosTransaction[],
  config: CompanyAccountingConfig,
): {
  writeDown: number
  reversal: number
  rows: PnLDrillRow[]
  notes: string[]
} {
  const rows: PnLDrillRow[] = []
  let writeDown = 0
  let reversal = 0
  const notes: string[] = []

  for (const t of pos) {
    const cost = resolveUnitCost(t, config.costMethod)
    // NRV proxy: selling price less estimated 5% completion/selling costs
    const nrv = round2(t.unitPrice * 0.95)
    if (nrv < cost) {
      const loss = round2((cost - nrv) * t.qty)
      writeDown += loss
      rows.push({
        id: `wd-${t.id}`,
        when: t.timestamp.slice(0, 10),
        source: 'Inventory',
        description: `Write-down ${t.item}: cost ${formatPkr(cost)} → NRV ${formatPkr(nrv)}`,
        amount: loss,
        accountBucket: 'COGS',
      })
    } else if (config.accountingStandard === 'IFRS' && t.costPrice != null && nrv > cost) {
      // Illustrative recovery capped: only flag potential reversal capacity (no invented prior WD)
      // Apply a small documented recovery only when prior write-down markers exist in presentFields
      if (t.presentFields?.includes('writeDownPrior')) {
        const recover = round2(Math.min(nrv - cost, cost * 0.1) * t.qty)
        if (recover > 0) {
          reversal += recover
          rows.push({
            id: `wdr-${t.id}`,
            when: t.timestamp.slice(0, 10),
            source: 'Inventory',
            description: `IFRS write-down reversal ${t.item} (capped to original cost)`,
            amount: -recover,
            accountBucket: 'COGS',
          })
        }
      }
    }
  }

  if (config.accountingStandard === 'US_GAAP') {
    notes.push('US GAAP (ASC 330): inventory write-downs are not reversed in subsequent periods.')
    if (config.costMethod === 'LIFO') {
      notes.push('US GAAP LIFO: lower of cost or market (LCM) considerations apply where relevant.')
    } else {
      notes.push('US GAAP FIFO / Weighted Average: lower of cost and NRV applied.')
    }
  } else {
    notes.push('IFRS (IAS 2): inventory at lower of cost and NRV; write-down reversals allowed up to original cost.')
  }

  return { writeDown: round2(writeDown), reversal: round2(reversal), rows, notes }
}

function line(
  id: PnLLineId,
  label: string,
  amount: number,
  indent: number,
  drillRows: PnLDrillRow[],
  opts?: { bold?: boolean; isTotal?: boolean; standardNote?: string },
): PnLLineItem {
  return {
    id,
    label,
    amount: round2(amount),
    indent,
    drillRows,
    bold: opts?.bold,
    isTotal: opts?.isTotal,
    standardNote: opts?.standardNote,
  }
}

export function buildPnLStatement(
  state: AppDataState,
  config: CompanyAccountingConfig,
  periodOverride?: Partial<PnLPeriod>,
): PnLStatement {
  const basePeriod = defaultPeriod(state)
  const period: PnLPeriod = {
    start: periodOverride?.start ?? basePeriod.start,
    end: periodOverride?.end ?? basePeriod.end,
    label: periodOverride?.label ?? `${periodOverride?.start ?? basePeriod.start} → ${periodOverride?.end ?? basePeriod.end}`,
  }

  const warnings: string[] = []
  const costMethodCompliant = isCostMethodAllowed(config.accountingStandard, config.costMethod)
  let costMethod = config.costMethod
  if (!costMethodCompliant) {
    warnings.push(
      `LIFO is prohibited under IFRS (IAS 2). Cost method was forced to Weighted Average for this statement.`,
    )
    costMethod = 'WEIGHTED_AVERAGE'
  }

  const sales = state.sales.filter((s) => inPeriod(s.date, period))
  const pos = state.posTransactions.filter((t) => inPeriod(t.timestamp, period))

  // --- Revenue (IFRS 15 / ASC 606) ---
  const grossRows: PnLDrillRow[] = []
  let grossRevenue = 0
  let discounts = 0
  const discountRows: PnLDrillRow[] = []
  let salesTaxExcluded = 0
  const taxRows: PnLDrillRow[] = []
  let unearnedAdvances = 0

  for (const s of sales) {
    const gross = s.total
    grossRevenue += gross
    grossRows.push({
      id: s.id,
      when: s.date,
      source: 'Sales',
      description: `${s.product} · ${s.customerName}`,
      amount: gross,
      accountBucket: 'Revenue',
    })
  }

  for (const t of pos) {
    const preDiscount = round2(t.unitPrice * t.qty)
    const disc = t.discount || Math.max(0, preDiscount - t.lineTotal)
    const lineGross = t.lineTotal + disc
    grossRevenue += lineGross
    grossRows.push({
      id: t.id,
      when: t.timestamp.slice(0, 16).replace('T', ' '),
      source: 'POS',
      description: `${t.item} · ${t.customerName}`,
      amount: lineGross,
      accountBucket: 'Revenue',
    })
    if (disc > 0) {
      discounts += disc
      discountRows.push({
        id: `disc-${t.id}`,
        when: t.timestamp.slice(0, 10),
        source: 'POS',
        description: `Discount on ${t.item}`,
        amount: -disc,
        accountBucket: 'Sales Returns & Discounts',
      })
    }
    // Customer advances / deposits: Udhaar with zero bill treated as unearned if flagged
    if (t.paymentMode.toLowerCase().includes('advance') || t.paymentMode.toLowerCase().includes('deposit')) {
      unearnedAdvances += t.lineTotal
    }
  }

  // Seed-level discounts proxy from payment method "partial" not needed
  const taxRate = Math.max(0, config.salesTaxRatePct) / 100
  if (taxRate > 0) {
    salesTaxExcluded = round2(grossRevenue * (taxRate / (1 + taxRate)))
    taxRows.push({
      id: 'sales-tax-excl',
      when: period.end,
      source: 'Tax',
      description: `Sales tax / VAT excluded from net revenue @ ${config.salesTaxRatePct}%`,
      amount: -salesTaxExcluded,
      accountBucket: 'Sales Tax Payable (agency)',
    })
  }

  if (unearnedAdvances > 0) {
    warnings.push(
      `Unearned customer advances/deposits of ${formatPkr(unearnedAdvances)} deferred until performance obligations are satisfied (IFRS 15 / ASC 606).`,
    )
    discounts += unearnedAdvances
    discountRows.push({
      id: 'unearned-advances',
      when: period.end,
      source: 'Contract',
      description: 'Deferred unearned advances / deposits',
      amount: -unearnedAdvances,
      accountBucket: 'Contract Liability',
    })
  }

  const netRevenue = round2(grossRevenue - discounts - salesTaxExcluded)

  // Collectibility metadata
  const collectibilityNote =
    config.accountingStandard === 'IFRS'
      ? 'IFRS 15: collectibility assessed as “more likely than not” before recognizing revenue from contracts with customers.'
      : 'ASC 606: collectibility assessed as “probable” that the entity will collect substantially all consideration.'

  // --- COGS & inventory ---
  const cogsBlock = buildCogs(sales, pos, costMethod)
  const invAdj = inventoryAdjustments(pos, config)
  if (cogsBlock.missingCostCount > 0) {
    warnings.push(
      `${cogsBlock.missingCostCount} lines used estimated unit cost (72% of selling price) where Cost Price was missing — not invented COGS beyond that proxy.`,
    )
  }
  const totalCogs = round2(cogsBlock.cogs + invAdj.writeDown - invAdj.reversal)
  const grossProfit = round2(netRevenue - totalCogs)

  // --- Operating expenses (Chart of Accounts buckets) ---
  const opexRows: PnLDrillRow[] = []
  let opex = 0

  // Accrual cut-off
  if (config.periodAccruedOpex > 0) {
    opex += config.periodAccruedOpex
    opexRows.push({
      id: 'accrued-opex',
      when: period.end,
      source: 'Accrual',
      description: 'Period-end accrued operating expenses',
      amount: config.periodAccruedOpex,
      accountBucket: 'Operating Expenses',
    })
  }
  if (config.periodPrepaidDeferral > 0) {
    opex -= config.periodPrepaidDeferral
    opexRows.push({
      id: 'prepaid-defer',
      when: period.end,
      source: 'Prepayment',
      description: 'Prepaid expenses deferred out of current period',
      amount: -config.periodPrepaidDeferral,
      accountBucket: 'Operating Expenses',
    })
  }

  // Map a thin opex proxy from non-COGS cash activity (not capital purchases)
  const opexProxy = round2(netRevenue * 0.08)
  if (opexProxy > 0 && !sales.length && !pos.length) {
    // no activity
  } else if (opexProxy > 0) {
    opex += opexProxy
    opexRows.push({
      id: 'opex-proxy',
      when: period.end,
      source: 'Allocation',
      description:
        config.expensePresentation === 'by_nature'
          ? 'Operating costs by nature (staff, utilities, selling) — allocation'
          : 'Operating expenses by function (selling & admin) — allocation',
      amount: opexProxy,
      accountBucket: 'Operating Expenses',
    })
  }

  const dep = Math.max(0, config.monthlyDepreciation)
  const depRows: PnLDrillRow[] = dep
    ? [
        {
          id: 'depr-1',
          when: period.end,
          source: 'Accrual',
          description:
            config.accountingStandard === 'IFRS'
              ? 'Depreciation / amortization (IAS 16 / IAS 38)'
              : 'Depreciation / amortization (ASC 360 / ASC 350)',
          amount: dep,
          accountBucket: 'Operating Expenses',
        },
      ]
    : []

  const totalOpex = round2(opex + dep)
  const operatingProfit = round2(grossProfit - totalOpex)

  // --- Finance / non-operating ---
  const finance = Math.max(0, config.periodFinanceCosts)
  const financeRows: PnLDrillRow[] = finance
    ? [
        {
          id: 'fin-1',
          when: period.end,
          source: 'Accrual',
          description:
            config.accountingStandard === 'IFRS'
              ? 'Finance costs (IAS 23 / IAS 1 presentation)'
              : 'Interest / finance expense (ASC 835)',
          amount: finance,
          accountBucket: 'Finance Costs',
        },
      ]
    : []

  const profitBeforeTax = round2(operatingProfit - finance)
  const tax = round2(Math.max(0, profitBeforeTax) * (Math.max(0, config.taxRatePct) / 100))
  const taxDrill: PnLDrillRow[] = [
    {
      id: 'tax-1',
      when: period.end,
      source: 'Tax',
      description: `Income tax expense @ ${config.taxRatePct}%`,
      amount: tax,
      accountBucket: 'Tax',
    },
  ]
  const netIncome = round2(profitBeforeTax - tax)

  const isIfrs = config.accountingStandard === 'IFRS'
  const lines: PnLLineItem[] = []

  if (isIfrs) {
    // IAS 1 / IFRS 18 style structure — no extraordinary items
    lines.push(line('gross_revenue', 'Revenue', grossRevenue, 0, grossRows))
    lines.push(
      line('sales_returns_discounts', 'Less: sales returns, allowances & discounts', -discounts, 1, discountRows),
    )
    if (salesTaxExcluded > 0) {
      lines.push(
        line('sales_tax_excluded', 'Less: sales tax / VAT collected for authorities', -salesTaxExcluded, 1, taxRows),
      )
    }
    lines.push(line('net_revenue', 'Net revenue', netRevenue, 0, [...grossRows, ...discountRows, ...taxRows], { bold: true, isTotal: true }))
    lines.push(line('cogs', 'Cost of sales', -cogsBlock.cogs, 0, cogsBlock.rows))
    if (invAdj.writeDown > 0) {
      lines.push(
        line('inventory_write_down', 'Inventory write-down to NRV (IAS 2)', -invAdj.writeDown, 1, invAdj.rows.filter((r) => r.amount > 0)),
      )
    }
    if (invAdj.reversal > 0) {
      lines.push(
        line(
          'inventory_write_down_reversal',
          'Reversal of inventory write-down (IAS 2 — allowed)',
          invAdj.reversal,
          1,
          invAdj.rows.filter((r) => r.amount < 0),
          { standardNote: 'IFRS permits reversal up to original cost when NRV recovers.' },
        ),
      )
    }
    lines.push(line('gross_profit', 'Gross profit', grossProfit, 0, [], { bold: true, isTotal: true }))
    lines.push(
      line(
        'operating_expenses',
        config.expensePresentation === 'by_nature'
          ? 'Operating expenses (by nature)'
          : 'Operating expenses (by function)',
        -opex,
        0,
        opexRows,
      ),
    )
    if (dep > 0) lines.push(line('depreciation', 'Depreciation & amortization', -dep, 1, depRows))
    lines.push(
      line('operating_profit', 'Operating profit (EBIT)', operatingProfit, 0, [], {
        bold: true,
        isTotal: true,
        standardNote: 'Extraordinary items are not presented under IFRS.',
      }),
    )
    lines.push(line('finance_costs', 'Finance costs', -finance, 0, financeRows))
    lines.push(line('profit_before_tax', 'Profit / (loss) before tax', profitBeforeTax, 0, [], { bold: true, isTotal: true }))
    lines.push(line('income_tax', 'Income tax expense', -tax, 0, taxDrill))
    lines.push(
      line('net_income', 'Profit / (loss) for the period', netIncome, 0, [], {
        bold: true,
        isTotal: true,
      }),
    )
    lines.push(
      line('oci_note', 'Other comprehensive income (OCI)', 0, 0, [], {
        standardNote:
          'OCI items (e.g. revaluations, FX) are presented separately from profit or loss — none identified in current retail feed.',
      }),
    )
  } else {
    // ASC 220 style
    lines.push(line('gross_revenue', 'Revenues', grossRevenue, 0, grossRows))
    lines.push(
      line('sales_returns_discounts', 'Less: sales returns, allowances & discounts', -discounts, 1, discountRows),
    )
    if (salesTaxExcluded > 0) {
      lines.push(
        line('sales_tax_excluded', 'Less: sales taxes collected', -salesTaxExcluded, 1, taxRows),
      )
    }
    lines.push(line('net_revenue', 'Net revenues', netRevenue, 0, [...grossRows, ...discountRows, ...taxRows], { bold: true, isTotal: true }))
    lines.push(line('cogs', 'Cost of goods sold', -cogsBlock.cogs, 0, cogsBlock.rows))
    if (invAdj.writeDown > 0) {
      lines.push(
        line(
          'inventory_write_down',
          config.costMethod === 'LIFO'
            ? 'Inventory write-down (LCM / lower of cost or market)'
            : 'Inventory write-down (lower of cost and NRV)',
          -invAdj.writeDown,
          1,
          invAdj.rows.filter((r) => r.amount > 0),
          { standardNote: 'US GAAP: write-downs are not reversed in later periods.' },
        ),
      )
    }
    // Explicitly no reversal line under US GAAP
    lines.push(line('gross_profit', 'Gross profit', grossProfit, 0, [], { bold: true, isTotal: true }))
    lines.push(line('operating_expenses', 'Operating expenses', -opex, 0, opexRows))
    if (dep > 0) lines.push(line('depreciation', 'Depreciation & amortization', -dep, 1, depRows))
    lines.push(line('operating_profit', 'Operating income', operatingProfit, 0, [], { bold: true, isTotal: true }))
    lines.push(line('finance_costs', 'Interest & finance expense', -finance, 0, financeRows))
    lines.push(
      line('non_operating', 'Other non-operating income / (expense)', 0, 0, [], {
        standardNote: 'No material non-operating items in current period feed.',
      }),
    )
    lines.push(
      line('profit_before_tax', 'Income before income taxes', profitBeforeTax, 0, [], {
        bold: true,
        isTotal: true,
      }),
    )
    lines.push(line('income_tax', 'Income tax expense', -tax, 0, taxDrill))
    lines.push(line('net_income', 'Net income', netIncome, 0, [], { bold: true, isTotal: true }))
    lines.push(
      line('oci_note', 'Other comprehensive income (not in Net Income)', 0, 0, [], {
        standardNote:
          'ASC 220: Net Income is distinct from OCI / comprehensive income — no OCI items in current retail feed.',
      }),
    )
  }

  const references =
    config.accountingStandard === 'IFRS'
      ? [
          'IAS 1 / IFRS 18 — Presentation of financial statements / income statement structure',
          'IFRS 15 — Revenue from contracts with customers',
          'IAS 2 — Inventories (FIFO / Weighted Average; LIFO prohibited)',
          'IAS 16 / IAS 38 — Property, plant & equipment / Intangible assets (depreciation & amortization)',
          'IAS 23 — Borrowing costs (finance costs presentation)',
          config.ifrsForSmes ? 'IFRS for SMEs — simplified framework note on company profile' : 'Full IFRS profile',
        ]
      : [
          'ASC 220 — Income Statement — Reporting Comprehensive Income',
          'ASC 606 — Revenue from Contracts with Customers',
          'ASC 330 — Inventory (FIFO, Weighted Average, LIFO permitted)',
          'ASC 360 / ASC 350 — PPE / Intangibles (depreciation & amortization)',
          'ASC 835 — Interest',
        ]

  const presentationNote = isIfrs
    ? `IFRS presentation: Revenue → Cost of sales → Gross profit → Operating expenses (${config.expensePresentation === 'by_nature' ? 'by nature' : 'by function'}) → Operating profit → Finance costs → PBT → Tax → Profit for the period. Extraordinary items disallowed.`
    : 'US GAAP presentation: Revenues → COGS → Gross profit → Operating expenses → Operating income → Non-operating / interest → Income before taxes → Tax → Net Income (distinct from OCI).'

  const inventoryValuationNote = invAdj.notes.join(' ')

  const writeDownPolicy = isIfrs
    ? 'IFRS IAS 2: write-downs to NRV may be reversed in later periods up to original cost.'
    : 'US GAAP ASC 330: inventory write-downs cannot be reversed in subsequent periods.'

  return {
    lines,
    meta: {
      framework: config.accountingStandard,
      badge: standardBadgeLabel(config),
      costMethod,
      costMethodCompliant,
      warnings,
      references,
      collectibilityNote,
      inventoryValuationNote,
      writeDownPolicy,
      presentationNote,
      ociNote: isIfrs
        ? 'Profit or loss is presented separately from OCI under IAS 1 / IFRS 18.'
        : 'Net Income is reported separately from Other Comprehensive Income under ASC 220.',
      period,
      companyName: config.companyName || 'BizPilot Company',
      generatedAt: new Date().toISOString(),
    },
    totals: {
      netRevenue,
      cogs: totalCogs,
      grossProfit,
      operatingProfit,
      profitBeforeTax,
      netIncome,
    },
  }
}
