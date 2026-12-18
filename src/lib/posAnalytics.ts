import type { FieldAvailability, PosTransaction } from '../types'
import { formatPkr } from './analytics'

function round2(n: number) {
  return Math.round(n * 100) / 100
}

/** Unique receipts — bill-level metrics without double-counting line items */
export function uniqueReceipts(txns: PosTransaction[]) {
  const map = new Map<
    string,
    {
      receiptId: string
      timestamp: string
      billTotal: number
      paymentMode: string
      customerName: string
      cashierId: string
      city: string
      lineCount: number
      items: string[]
    }
  >()
  for (const t of txns) {
    const existing = map.get(t.receiptId)
    if (!existing) {
      map.set(t.receiptId, {
        receiptId: t.receiptId,
        timestamp: t.timestamp,
        billTotal: t.billTotal || t.lineTotal,
        paymentMode: t.paymentMode,
        customerName: t.customerName,
        cashierId: t.cashierId || 'Unknown',
        city: t.city,
        lineCount: 1,
        items: [t.item].filter(Boolean),
      })
    } else {
      existing.lineCount += 1
      if (t.item) existing.items.push(t.item)
      // Prefer non-zero billTotal; keep first timestamp
      if (!existing.billTotal && t.billTotal) existing.billTotal = t.billTotal
    }
  }
  return [...map.values()]
}

export function detectFieldAvailability(txns: PosTransaction[]): FieldAvailability {
  if (!txns.length) {
    return {
      receiptId: false,
      timestamp: false,
      item: false,
      qty: false,
      unitPrice: false,
      discount: false,
      billTotal: false,
      paymentMode: false,
      customerName: false,
      cashierId: false,
      city: false,
      costPrice: false,
    }
  }
  const sample = txns.slice(0, Math.min(40, txns.length))
  const has = (pred: (t: PosTransaction) => boolean) => sample.some(pred)
  return {
    receiptId: has((t) => !!t.receiptId),
    timestamp: has((t) => !!t.timestamp),
    item: has((t) => !!t.item?.trim()),
    qty: has((t) => t.qty != null),
    unitPrice: has((t) => t.unitPrice != null && t.unitPrice > 0),
    discount: has((t) => t.discount != null && t.discount > 0),
    billTotal: has((t) => t.billTotal != null && t.billTotal > 0),
    paymentMode: has((t) => !!t.paymentMode?.trim()),
    customerName: has((t) => !!t.customerName?.trim() && t.customerName !== 'Unknown'),
    cashierId: has((t) => !!t.cashierId?.trim() && t.cashierId !== 'Unknown'),
    city: has((t) => !!t.city?.trim() && t.city !== 'Unknown'),
    costPrice: has((t) => t.costPrice != null && t.costPrice > 0),
  }
}

export interface PeakHourRow {
  hour: number
  label: string
  receipts: number
  sales: number
  avgBasket: number
}

export interface CashierRow {
  cashierId: string
  receipts: number
  sales: number
  avgBasket: number
  linesPerReceipt: number
}

export function computePeakHours(txns: PosTransaction[]): {
  byHour: PeakHourRow[]
  peakHour: PeakHourRow | null
  available: boolean
  missingNote?: string
} {
  const receipts = uniqueReceipts(txns)
  const withTs = receipts.filter((r) => r.timestamp && !Number.isNaN(Date.parse(r.timestamp)))
  if (!withTs.length) {
    return {
      byHour: [],
      peakHour: null,
      available: false,
      missingNote: 'Date / Timestamp missing — peak hours cannot be computed.',
    }
  }

  const buckets = new Map<number, { receipts: number; sales: number }>()
  for (const r of withTs) {
    const hour = new Date(r.timestamp).getHours()
    const cur = buckets.get(hour) ?? { receipts: 0, sales: 0 }
    cur.receipts += 1
    cur.sales += r.billTotal
    buckets.set(hour, cur)
  }

  const byHour = [...buckets.entries()]
    .map(([hour, v]) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      receipts: v.receipts,
      sales: round2(v.sales),
      avgBasket: v.receipts ? round2(v.sales / v.receipts) : 0,
    }))
    .sort((a, b) => a.hour - b.hour)

  const peakHour = [...byHour].sort((a, b) => b.receipts - a.receipts || b.sales - a.sales)[0] ?? null
  return { byHour, peakHour, available: true }
}

export function computeCashierThroughput(txns: PosTransaction[]): {
  rows: CashierRow[]
  available: boolean
  missingNote?: string
} {
  const receipts = uniqueReceipts(txns)
  const known = receipts.filter((r) => r.cashierId && r.cashierId !== 'Unknown')
  if (!known.length) {
    return {
      rows: [],
      available: false,
      missingNote: 'Cashier / Terminal ID missing — throughput by counter unavailable.',
    }
  }

  const map = new Map<string, { receipts: number; sales: number; lines: number }>()
  for (const r of known) {
    const cur = map.get(r.cashierId) ?? { receipts: 0, sales: 0, lines: 0 }
    cur.receipts += 1
    cur.sales += r.billTotal
    cur.lines += r.lineCount
    map.set(r.cashierId, cur)
  }

  const rows = [...map.entries()]
    .map(([cashierId, v]) => ({
      cashierId,
      receipts: v.receipts,
      sales: round2(v.sales),
      avgBasket: v.receipts ? round2(v.sales / v.receipts) : 0,
      linesPerReceipt: v.receipts ? round2(v.lines / v.receipts) : 0,
    }))
    .sort((a, b) => b.receipts - a.receipts)

  return { rows, available: true }
}

export interface ItemVelocityRow {
  item: string
  qty: number
  revenue: number
  receipts: number
}

export function computeItemVelocity(txns: PosTransaction[]): {
  topByQty: ItemVelocityRow[]
  topByRevenue: ItemVelocityRow[]
  slowMovers: ItemVelocityRow[]
  pareto: { item: string; revenue: number; cumulativePct: number }[]
  paretoCutoffCount: number
  available: boolean
  missingNote?: string
} {
  const usable = txns.filter((t) => t.item?.trim())
  if (!usable.length) {
    return {
      topByQty: [],
      topByRevenue: [],
      slowMovers: [],
      pareto: [],
      paretoCutoffCount: 0,
      available: false,
      missingNote: 'Item Name / SKU missing — velocity & Pareto unavailable.',
    }
  }

  const map = new Map<string, { qty: number; revenue: number; receipts: Set<string> }>()
  for (const t of usable) {
    const cur = map.get(t.item) ?? { qty: 0, revenue: 0, receipts: new Set<string>() }
    cur.qty += t.qty
    cur.revenue += t.lineTotal
    cur.receipts.add(t.receiptId)
    map.set(t.item, cur)
  }

  const all: ItemVelocityRow[] = [...map.entries()].map(([item, v]) => ({
    item,
    qty: round2(v.qty),
    revenue: round2(v.revenue),
    receipts: v.receipts.size,
  }))

  const topByQty = [...all].sort((a, b) => b.qty - a.qty).slice(0, 8)
  const topByRevenue = [...all].sort((a, b) => b.revenue - a.revenue).slice(0, 8)
  const slowMovers = [...all].sort((a, b) => a.qty - b.qty || a.revenue - b.revenue).slice(0, 5)

  const sortedRev = [...all].sort((a, b) => b.revenue - a.revenue)
  const totalRev = sortedRev.reduce((s, r) => s + r.revenue, 0) || 1
  let cumulative = 0
  let paretoCutoffCount = sortedRev.length
  const pareto = sortedRev.map((r, i) => {
    cumulative += r.revenue
    const cumulativePct = round2((cumulative / totalRev) * 100)
    if (cumulativePct >= 80 && paretoCutoffCount === sortedRev.length) {
      paretoCutoffCount = i + 1
    }
    return { item: r.item, revenue: r.revenue, cumulativePct }
  })

  return {
    topByQty,
    topByRevenue,
    slowMovers,
    pareto,
    paretoCutoffCount,
    available: true,
  }
}

export interface BasketPair {
  a: string
  b: string
  count: number
  supportPct: number
}

export function computeBasketPairing(txns: PosTransaction[]): {
  pairs: BasketPair[]
  available: boolean
  missingNote?: string
} {
  const receipts = uniqueReceipts(txns)
  const multi = receipts.filter((r) => new Set(r.items.filter(Boolean)).size >= 2)
  if (!multi.length) {
    return {
      pairs: [],
      available: false,
      missingNote: 'Need Receipt ID + multiple items per receipt for basket pairing.',
    }
  }

  const pairCounts = new Map<string, number>()
  for (const r of multi) {
    const items = [...new Set(r.items.filter(Boolean))].sort()
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const key = `${items[i]}|||${items[j]}`
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1)
      }
    }
  }

  const pairs = [...pairCounts.entries()]
    .map(([key, count]) => {
      const [a, b] = key.split('|||')
      return {
        a,
        b,
        count,
        supportPct: round2((count / multi.length) * 100),
      }
    })
    .sort((x, y) => y.count - x.count)
    .slice(0, 8)

  return { pairs, available: pairs.length > 0 }
}

export function computePaymentMix(txns: PosTransaction[]): {
  mix: { name: string; value: number; receipts: number; sharePct: number }[]
  creditCustomers: { name: string; tickets: number; total: number }[]
  available: boolean
  missingNote?: string
} {
  const receipts = uniqueReceipts(txns)
  if (!receipts.length || !receipts.some((r) => r.paymentMode)) {
    return {
      mix: [],
      creditCustomers: [],
      available: false,
      missingNote: 'Payment Method missing — payment mix unavailable.',
    }
  }

  const map = new Map<string, { value: number; receipts: number }>()
  for (const r of receipts) {
    const method = r.paymentMode || 'Unknown'
    const cur = map.get(method) ?? { value: 0, receipts: 0 }
    cur.value += r.billTotal
    cur.receipts += 1
    map.set(method, cur)
  }
  const total = [...map.values()].reduce((s, v) => s + v.value, 0) || 1
  const mix = [...map.entries()]
    .map(([name, v]) => ({
      name,
      value: round2(v.value),
      receipts: v.receipts,
      sharePct: round2((v.value / total) * 100),
    }))
    .sort((a, b) => b.value - a.value)

  const creditReceipts = receipts.filter((r) => {
    const m = r.paymentMode.toLowerCase()
    return m.includes('udhaar') || m.includes('credit') || m.includes('receivable')
  })
  const custMap = new Map<string, { tickets: number; total: number }>()
  for (const r of creditReceipts) {
    const name = r.customerName?.trim() || 'Unnamed credit customer'
    if (name.toLowerCase() === 'walk-in customer') continue
    const cur = custMap.get(name) ?? { tickets: 0, total: 0 }
    cur.tickets += 1
    cur.total += r.billTotal
    custMap.set(name, cur)
  }
  const creditCustomers = [...custMap.entries()]
    .map(([name, v]) => ({ name, tickets: v.tickets, total: round2(v.total) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)

  return { mix, creditCustomers, available: true }
}

export interface DiscountFlag {
  receiptId: string
  item: string
  discount: number
  unitPrice: number
  qty: number
  discountPct: number
  lineTotal: number
}

export interface HygieneIssue {
  severity: 'error' | 'warning' | 'info'
  code: string
  message: string
  count: number
  samples?: string[]
}

export function computeDiscountLeakage(txns: PosTransaction[]): {
  flags: DiscountFlag[]
  totalDiscount: number
  discountedLines: number
  unusualCount: number
  available: boolean
  missingNote?: string
} {
  const hasDiscountCol = txns.some((t) => t.discount != null)
  if (!hasDiscountCol) {
    return {
      flags: [],
      totalDiscount: 0,
      discountedLines: 0,
      unusualCount: 0,
      available: false,
      missingNote: 'Discount column not present — leakage scan skipped (flagged in Data Quality).',
    }
  }

  const discounted = txns.filter((t) => t.discount > 0)
  const totalDiscount = round2(discounted.reduce((s, t) => s + t.discount, 0))
  const flags: DiscountFlag[] = discounted
    .map((t) => {
      const base = t.qty * t.unitPrice
      const discountPct = base > 0 ? round2((t.discount / base) * 100) : 0
      return {
        receiptId: t.receiptId,
        item: t.item || '(blank)',
        discount: t.discount,
        unitPrice: t.unitPrice,
        qty: t.qty,
        discountPct,
        lineTotal: t.lineTotal,
      }
    })
    .filter((f) => f.discountPct >= 20)
    .sort((a, b) => b.discountPct - a.discountPct)
    .slice(0, 12)

  return {
    flags,
    totalDiscount,
    discountedLines: discounted.length,
    unusualCount: flags.length,
    available: true,
  }
}

export function computeDataHygiene(txns: PosTransaction[]): {
  issues: HygieneIssue[]
  missingFields: string[]
  scorePct: number
} {
  const fields = detectFieldAvailability(txns)
  const missingFields: string[] = []
  const standard: { key: keyof FieldAvailability; label: string }[] = [
    { key: 'receiptId', label: 'Receipt ID' },
    { key: 'timestamp', label: 'Date / Timestamp' },
    { key: 'item', label: 'Item Name / SKU' },
    { key: 'qty', label: 'Quantity' },
    { key: 'unitPrice', label: 'Unit Price' },
    { key: 'discount', label: 'Discount' },
    { key: 'billTotal', label: 'Bill Total' },
    { key: 'paymentMode', label: 'Payment Method' },
    { key: 'customerName', label: 'Customer Name' },
    { key: 'cashierId', label: 'Cashier / Terminal ID' },
  ]
  for (const f of standard) {
    if (!fields[f.key]) missingFields.push(f.label)
  }
  if (!fields.costPrice) {
    missingFields.push('Cost Price (optional — not used unless present)')
  }

  const issues: HygieneIssue[] = []

  const blankItems = txns.filter((t) => !t.item?.trim())
  if (blankItems.length) {
    issues.push({
      severity: 'error',
      code: 'BLANK_ITEM',
      message: 'Blank item names',
      count: blankItems.length,
      samples: blankItems.slice(0, 3).map((t) => t.receiptId),
    })
  }

  const badQty = txns.filter((t) => t.qty <= 0)
  if (badQty.length) {
    issues.push({
      severity: 'error',
      code: 'BAD_QTY',
      message: 'Zero or negative quantities',
      count: badQty.length,
      samples: badQty.slice(0, 3).map((t) => `${t.receiptId} · ${t.item || '(blank)'}`),
    })
  }

  // Duplicate receipt IDs with conflicting bill totals / payment modes
  const byReceipt = new Map<string, PosTransaction[]>()
  for (const t of txns) {
    const list = byReceipt.get(t.receiptId) ?? []
    list.push(t)
    byReceipt.set(t.receiptId, list)
  }
  const conflictReceipts: string[] = []
  for (const [rid, lines] of byReceipt) {
    const bills = new Set(lines.map((l) => round2(l.billTotal || 0)))
    const pays = new Set(lines.map((l) => l.paymentMode))
    if (bills.size > 1 || pays.size > 1) conflictReceipts.push(rid)
  }
  if (conflictReceipts.length) {
    issues.push({
      severity: 'warning',
      code: 'DUP_RECEIPT_CONFLICT',
      message: 'Duplicate Receipt IDs with conflicting Bill Total or Payment Method',
      count: conflictReceipts.length,
      samples: conflictReceipts.slice(0, 4),
    })
  }

  // Exact duplicate line fingerprints
  const fingerprints = new Map<string, number>()
  for (const t of txns) {
    const fp = `${t.receiptId}|${t.item}|${t.qty}|${t.unitPrice}|${t.lineTotal}`
    fingerprints.set(fp, (fingerprints.get(fp) ?? 0) + 1)
  }
  const dupLines = [...fingerprints.entries()].filter(([, c]) => c > 1)
  if (dupLines.length) {
    issues.push({
      severity: 'warning',
      code: 'DUP_LINE',
      message: 'Possible duplicate line rows (same receipt + item + qty + price)',
      count: dupLines.length,
      samples: dupLines.slice(0, 3).map(([fp]) => fp.split('|').slice(0, 2).join(' · ')),
    })
  }

  // Math: Qty × Unit Price − Discount vs lineTotal
  const mathMismatches = txns.filter((t) => {
    if (t.unitPrice == null) return false
    const expected = round2(t.qty * t.unitPrice - (t.discount || 0))
    return Math.abs(expected - round2(t.lineTotal)) > 1
  })
  if (mathMismatches.length) {
    issues.push({
      severity: 'warning',
      code: 'MATH_LINE',
      message: 'Line math mismatch (Qty × Unit Price − Discount ≠ Line Total)',
      count: mathMismatches.length,
      samples: mathMismatches.slice(0, 3).map((t) => t.receiptId),
    })
  }

  // Sum of lines vs bill total
  const billMismatch: string[] = []
  for (const [rid, lines] of byReceipt) {
    const sumLines = round2(lines.reduce((s, l) => s + l.lineTotal, 0))
    const bill = round2(lines[0]?.billTotal || 0)
    if (bill > 0 && Math.abs(sumLines - bill) > 1) billMismatch.push(rid)
  }
  if (billMismatch.length) {
    issues.push({
      severity: 'warning',
      code: 'MATH_BILL',
      message: 'Bill Total does not match sum of line totals',
      count: billMismatch.length,
      samples: billMismatch.slice(0, 4),
    })
  }

  for (const f of missingFields.filter((m) => !m.includes('optional'))) {
    issues.push({
      severity: 'info',
      code: 'MISSING_FIELD',
      message: `Field not detected in POS data: ${f}`,
      count: 1,
    })
  }

  const errorWeight = issues.filter((i) => i.severity === 'error').reduce((s, i) => s + i.count, 0)
  const warnWeight = issues.filter((i) => i.severity === 'warning').reduce((s, i) => s + i.count, 0)
  const denom = Math.max(txns.length, 1)
  const scorePct = Math.max(0, round2(100 - (errorWeight * 8 + warnWeight * 3) / denom * 100))

  return { issues, missingFields, scorePct }
}

export interface WhatIfResult {
  baselineSales: number
  simulatedSales: number
  delta: number
  deltaPct: number
  /** Units / qty before elasticity */
  baselineQty: number
  /** Forecast units after price/discount response */
  forecastQty: number
  qtyDelta: number
  /** Sales volume (units) % change from elasticity */
  qtyDeltaPct: number
  /** Assumed elasticity used for forecast */
  elasticity: number
  affectedLines: number
  description: string
}

/**
 * Price/discount what-if with simple demand elasticity so owners see both
 * revenue change AND forecasted sales-volume % change.
 * elasticity default -1.2: 1% effective-price drop ≈ 1.2% volume lift.
 */
export function simulateWhatIf(
  txns: PosTransaction[],
  opts: {
    /** Trim existing discount amounts by this % (e.g. 2 → keep 98% of discount) */
    discountTrimPct?: number
    /** Raise/lower unit prices by this % */
    priceShiftPct?: number
    /** Extra promotional discount % applied to matching lines (0–30) */
    extraDiscountPct?: number
    /** Limit to items containing this substring; empty = all */
    itemFilter?: string
    /** Demand elasticity (negative). Default -1.2 */
    elasticity?: number
  },
): WhatIfResult {
  const elasticity = opts.elasticity ?? -1.2
  const filter = opts.itemFilter?.trim().toLowerCase() ?? ''
  const baselineSales = round2(txns.reduce((s, t) => s + t.lineTotal, 0))
  const baselineQty = round2(txns.reduce((s, t) => s + t.qty, 0))

  let affectedLines = 0
  let simulatedSales = 0
  let forecastQty = 0

  for (const t of txns) {
    const matchesFilter = !filter || t.item.toLowerCase().includes(filter)
    let unitPrice = t.unitPrice
    let discount = t.discount || 0
    let qty = t.qty
    let touched = false

    const baseEffective = Math.max(0.01, unitPrice - (t.qty ? discount / Math.max(t.qty, 1) : 0))

    if (matchesFilter && opts.priceShiftPct) {
      unitPrice = round2(unitPrice * (1 + opts.priceShiftPct / 100))
      touched = true
    }

    if (matchesFilter && opts.discountTrimPct && discount > 0) {
      discount = round2(discount * (1 - opts.discountTrimPct / 100))
      touched = true
    }

    if (matchesFilter && opts.extraDiscountPct && opts.extraDiscountPct > 0) {
      const extra = round2(unitPrice * qty * (opts.extraDiscountPct / 100))
      discount = round2(discount + extra)
      touched = true
    }

    const newEffective = Math.max(0.01, unitPrice - discount / Math.max(t.qty, 1))
    const priceChangePct = (newEffective - baseEffective) / baseEffective

    // Elasticity: volume responds to effective price change
    if (touched) {
      const volumeFactor = Math.max(0.2, 1 + elasticity * priceChangePct)
      qty = round2(t.qty * volumeFactor)
      affectedLines += 1
    }

    const scaledDiscount = round2((discount * qty) / Math.max(t.qty, 1))
    const lineTotal = round2(Math.max(0, unitPrice * qty - scaledDiscount))
    simulatedSales += lineTotal
    forecastQty += qty
  }

  simulatedSales = round2(simulatedSales)
  forecastQty = round2(forecastQty)
  const delta = round2(simulatedSales - baselineSales)
  const deltaPct = baselineSales ? round2((delta / baselineSales) * 100) : 0
  const qtyDelta = round2(forecastQty - baselineQty)
  const qtyDeltaPct = baselineQty ? round2((qtyDelta / baselineQty) * 100) : 0

  const parts: string[] = []
  if (opts.extraDiscountPct) parts.push(`+${opts.extraDiscountPct}% promo discount`)
  if (opts.discountTrimPct) parts.push(`${opts.discountTrimPct}% discount trim`)
  if (opts.priceShiftPct) {
    parts.push(
      `${opts.priceShiftPct > 0 ? '+' : ''}${opts.priceShiftPct}% unit price${filter ? ` on “${opts.itemFilter}”` : ''}`,
    )
  }
  parts.push(`elasticity ${elasticity}`)

  return {
    baselineSales,
    simulatedSales,
    delta,
    deltaPct,
    baselineQty,
    forecastQty,
    qtyDelta,
    qtyDeltaPct,
    elasticity,
    affectedLines,
    description: parts.length ? parts.join(' · ') : 'No adjustment applied',
  }
}

export function summarizePosForChat(txns: PosTransaction[]) {
  const peak = computePeakHours(txns)
  const velocity = computeItemVelocity(txns)
  const pay = computePaymentMix(txns)
  const hygiene = computeDataHygiene(txns)
  return {
    peak,
    velocity,
    pay,
    hygiene,
    formatPeak: peak.peakHour
      ? `Peak hour ${peak.peakHour.label} · ${peak.peakHour.receipts} receipts · avg basket ${formatPkr(peak.peakHour.avgBasket)}`
      : peak.missingNote ?? 'Peak hours unavailable',
  }
}
