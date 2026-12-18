import type { AppDataState, PosTransaction, Sale } from '../types'
import { formatPkr } from './analytics'

export type ComparePeriod = '7d' | '14d' | '30d' | 'all_half'

export interface ComparisonRow {
  name: string
  periodA: number
  periodB: number
  delta: number
  deltaPct: number
}

export interface ComparisonReport {
  labelA: string
  labelB: string
  products: ComparisonRow[]
  branches: ComparisonRow[]
  customersGained: string[]
  customersLost: string[]
  expenseProxy: ComparisonRow[]
  narrative: string[]
  totalA: number
  totalB: number
}

function inRange(iso: string, start: Date, end: Date) {
  const t = new Date(iso).getTime()
  return t >= start.getTime() && t <= end.getTime()
}

function splitWindows(period: ComparePeriod) {
  const now = new Date()
  const endB = now
  let startB: Date
  let endA: Date
  let startA: Date
  let labelA: string
  let labelB: string

  if (period === 'all_half') {
    // Use all data: first half vs second half by sorting dates
    return null as unknown as {
      startA: Date
      endA: Date
      startB: Date
      endB: Date
      labelA: string
      labelB: string
    }
  }

  const days = period === '7d' ? 7 : period === '14d' ? 14 : 30
  startB = new Date(now)
  startB.setDate(now.getDate() - days + 1)
  endA = new Date(startB)
  endA.setDate(startB.getDate() - 1)
  startA = new Date(endA)
  startA.setDate(endA.getDate() - days + 1)
  labelA = `Prior ${days}d`
  labelB = `Latest ${days}d`
  return { startA, endA, startB, endB, labelA, labelB }
}

function sumMap(entries: { key: string; value: number }[]) {
  const map = new Map<string, number>()
  for (const e of entries) map.set(e.key, (map.get(e.key) ?? 0) + e.value)
  return map
}

function toRows(a: Map<string, number>, b: Map<string, number>): ComparisonRow[] {
  const keys = new Set([...a.keys(), ...b.keys()])
  return [...keys]
    .map((name) => {
      const periodA = a.get(name) ?? 0
      const periodB = b.get(name) ?? 0
      const delta = periodB - periodA
      const deltaPct = periodA ? Math.round((delta / periodA) * 100) : periodB ? 100 : 0
      return { name, periodA, periodB, delta, deltaPct }
    })
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
}

function collectLines(state: AppDataState) {
  const sales: { date: string; product: string; city: string; customer: string; value: number; expenseProxy: number }[] =
    state.sales.map((s: Sale) => ({
      date: s.date,
      product: s.product,
      city: s.city,
      customer: s.customerName,
      value: s.total,
      expenseProxy: s.total * 0.35,
    }))
  const pos: typeof sales = state.posTransactions.map((t: PosTransaction) => ({
    date: t.timestamp,
    product: t.item || '(blank)',
    city: t.city,
    customer: t.customerName,
    value: t.lineTotal,
    expenseProxy: (t.costPrice != null ? t.costPrice * t.qty : t.lineTotal * 0.35) + (t.discount || 0),
  }))
  return [...sales, ...pos]
}

/** Period comparison engine — explains what changed between two windows. */
export function comparePeriods(state: AppDataState, period: ComparePeriod = '7d'): ComparisonReport {
  const lines = collectLines(state)
  if (!lines.length) {
    return {
      labelA: 'Period A',
      labelB: 'Period B',
      products: [],
      branches: [],
      customersGained: [],
      customersLost: [],
      expenseProxy: [],
      narrative: ['No transactional data available to compare.'],
      totalA: 0,
      totalB: 0,
    }
  }

  let startA: Date
  let endA: Date
  let startB: Date
  let endB: Date
  let labelA: string
  let labelB: string

  const win = splitWindows(period)
  if (!win) {
    const sorted = [...lines].sort((a, b) => a.date.localeCompare(b.date))
    const mid = Math.floor(sorted.length / 2)
    const aLines = sorted.slice(0, mid)
    const bLines = sorted.slice(mid)
    const products = toRows(
      sumMap(aLines.map((l) => ({ key: l.product, value: l.value }))),
      sumMap(bLines.map((l) => ({ key: l.product, value: l.value }))),
    )
    const branches = toRows(
      sumMap(aLines.map((l) => ({ key: l.city, value: l.value }))),
      sumMap(bLines.map((l) => ({ key: l.city, value: l.value }))),
    )
    const custA = new Set(aLines.map((l) => l.customer))
    const custB = new Set(bLines.map((l) => l.customer))
    const customersGained = [...custB].filter((c) => !custA.has(c)).slice(0, 8)
    const customersLost = [...custA].filter((c) => !custB.has(c)).slice(0, 8)
    const expenseProxy = toRows(
      sumMap(aLines.map((l) => ({ key: 'Ops / COGS proxy', value: l.expenseProxy }))),
      sumMap(bLines.map((l) => ({ key: 'Ops / COGS proxy', value: l.expenseProxy }))),
    )
    const totalA = aLines.reduce((s, l) => s + l.value, 0)
    const totalB = bLines.reduce((s, l) => s + l.value, 0)
    return buildReport('First half of data', 'Second half of data', products, branches, customersGained, customersLost, expenseProxy, totalA, totalB)
  }

  ;({ startA, endA, startB, endB, labelA, labelB } = win)
  const aLines = lines.filter((l) => inRange(l.date, startA, endA))
  const bLines = lines.filter((l) => inRange(l.date, startB, endB))

  // If date windows empty (seed data may be sparse), fall back to half-split
  if (!aLines.length || !bLines.length) {
    return comparePeriods(state, 'all_half')
  }

  const products = toRows(
    sumMap(aLines.map((l) => ({ key: l.product, value: l.value }))),
    sumMap(bLines.map((l) => ({ key: l.product, value: l.value }))),
  )
  const branches = toRows(
    sumMap(aLines.map((l) => ({ key: l.city, value: l.value }))),
    sumMap(bLines.map((l) => ({ key: l.city, value: l.value }))),
  )
  const custA = new Set(aLines.map((l) => l.customer))
  const custB = new Set(bLines.map((l) => l.customer))
  const customersGained = [...custB].filter((c) => !custA.has(c)).slice(0, 8)
  const customersLost = [...custA].filter((c) => !custB.has(c)).slice(0, 8)
  const expenseProxy = toRows(
    sumMap(aLines.map((l) => ({ key: 'Ops / COGS proxy', value: l.expenseProxy }))),
    sumMap(bLines.map((l) => ({ key: 'Ops / COGS proxy', value: l.expenseProxy }))),
  )
  const totalA = aLines.reduce((s, l) => s + l.value, 0)
  const totalB = bLines.reduce((s, l) => s + l.value, 0)
  return buildReport(labelA, labelB, products, branches, customersGained, customersLost, expenseProxy, totalA, totalB)
}

function buildReport(
  labelA: string,
  labelB: string,
  products: ComparisonRow[],
  branches: ComparisonRow[],
  customersGained: string[],
  customersLost: string[],
  expenseProxy: ComparisonRow[],
  totalA: number,
  totalB: number,
): ComparisonReport {
  const narrative: string[] = []
  const totalDelta = totalB - totalA
  narrative.push(
    `Overall sales moved from ${formatPkr(totalA)} (${labelA}) to ${formatPkr(totalB)} (${labelB}) — ${totalDelta >= 0 ? '+' : ''}${formatPkr(totalDelta)}.`,
  )
  const gained = products.filter((p) => p.delta > 0).slice(0, 3)
  const lost = products.filter((p) => p.delta < 0).slice(0, 3)
  if (gained.length) {
    narrative.push(`Products gained: ${gained.map((p) => `${p.name} (${p.deltaPct >= 0 ? '+' : ''}${p.deltaPct}%)`).join(', ')}.`)
  }
  if (lost.length) {
    narrative.push(`Products lost sales: ${lost.map((p) => `${p.name} (${p.deltaPct}%)`).join(', ')}.`)
  }
  const branchUp = branches.filter((b) => b.delta > 0).sort((a, b) => b.delta - a.delta)[0]
  if (branchUp) narrative.push(`Branch improved most: ${branchUp.name} (${branchUp.deltaPct >= 0 ? '+' : ''}${branchUp.deltaPct}%).`)
  if (expenseProxy[0]) {
    narrative.push(
      `Expense proxy ${expenseProxy[0].delta >= 0 ? 'increased' : 'decreased'} by ${formatPkr(Math.abs(expenseProxy[0].delta))} (${expenseProxy[0].deltaPct}%).`,
    )
  }
  if (customersLost.length) narrative.push(`Customers who stopped purchasing: ${customersLost.slice(0, 5).join(', ')}.`)
  if (customersGained.length) narrative.push(`New / returning buyers in later period: ${customersGained.slice(0, 5).join(', ')}.`)

  return {
    labelA,
    labelB,
    products: products.slice(0, 10),
    branches: branches.slice(0, 8),
    customersGained,
    customersLost,
    expenseProxy,
    narrative,
    totalA,
    totalB,
  }
}
