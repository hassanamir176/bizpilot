import type { AppDataState, Payment, PosTransaction } from '../types'
import { formatPkr } from './analytics'
import { uniqueReceipts } from './posAnalytics'

export interface CashFlowDay {
  dayOffset: number
  label: string
  inflow: number
  outflowNeed: number
  net: number
  cumulative: number
}

export interface CashFlowReport {
  horizonDays: number
  startingCash: number
  projectedInflows: number
  projectedNeeds: number
  endingCash: number
  days: CashFlowDay[]
  outstandingTotal: number
  expectedCollections: number
  shortageDay: number | null
  shortageMessage: string
  collectionTrendPct: number
  alerts: string[]
}

function dayKey(iso: string) {
  return iso.slice(0, 10)
}

function avgDailyCollected(payments: Payment[], pos: PosTransaction[]) {
  const byDay = new Map<string, number>()
  for (const p of payments.filter((x) => x.status === 'received')) {
    const k = dayKey(p.date)
    byDay.set(k, (byDay.get(k) ?? 0) + p.amount)
  }
  const receipts = uniqueReceipts(pos).filter((r) => {
    const m = r.paymentMode.toLowerCase()
    return !m.includes('udhaar') && !m.includes('credit')
  })
  for (const r of receipts) {
    const k = dayKey(r.timestamp)
    byDay.set(k, (byDay.get(k) ?? 0) + r.billTotal)
  }
  if (!byDay.size) return 0
  const total = [...byDay.values()].reduce((s, v) => s + v, 0)
  return total / byDay.size
}

function outstandingFrom(state: AppDataState) {
  if (state.posTransactions.length) {
    return uniqueReceipts(state.posTransactions)
      .filter((r) => {
        const m = r.paymentMode.toLowerCase()
        return m.includes('udhaar') || m.includes('credit')
      })
      .reduce((s, r) => s + r.billTotal, 0)
  }
  const revenue = state.sales.reduce((s, x) => s + x.total, 0)
  const paid = state.payments.filter((p) => p.status === 'received').reduce((s, p) => s + p.amount, 0)
  return Math.max(0, revenue - paid)
}

/** Local cash-flow predictor from collection patterns (no external APIs). */
export function computeCashFlow(state: AppDataState, horizonDays = 30): CashFlowReport {
  const avgIn = avgDailyCollected(state.payments, state.posTransactions)
  const outstandingTotal = outstandingFrom(state)
  // Assume ~4% of outstanding collected per day with decay
  const dailyCollectionRate = 0.04
  // Operating cash need heuristic: ~55% of average daily sales as restock/ops
  const dailyNeed = avgIn * 0.55
  const startingCash = Math.max(avgIn * 5, outstandingTotal * 0.15)

  const days: CashFlowDay[] = []
  let cumulative = startingCash
  let projectedInflows = 0
  let projectedNeeds = 0
  let remainingOutstanding = outstandingTotal
  let shortageDay: number | null = null

  const today = new Date()
  for (let i = 1; i <= horizonDays; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    const collectFromOutstanding = remainingOutstanding * dailyCollectionRate
    remainingOutstanding = Math.max(0, remainingOutstanding - collectFromOutstanding)
    const runRateIn = avgIn * (0.9 + (i % 7 === 5 || i % 7 === 6 ? 0.15 : 0))
    const inflow = collectFromOutstanding + runRateIn
    const outflowNeed = dailyNeed * (1 + (i % 10 === 0 ? 0.35 : 0))
    const net = inflow - outflowNeed
    cumulative += net
    projectedInflows += inflow
    projectedNeeds += outflowNeed
    if (shortageDay == null && cumulative < 0) shortageDay = i
    days.push({
      dayOffset: i,
      label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      inflow: Math.round(inflow),
      outflowNeed: Math.round(outflowNeed),
      net: Math.round(net),
      cumulative: Math.round(cumulative),
    })
  }

  // Collection trend: last half of historical proxy vs first half using payments
  const paid = state.payments.filter((p) => p.status === 'received')
  const mid = Math.floor(paid.length / 2)
  const first = paid.slice(0, mid).reduce((s, p) => s + p.amount, 0)
  const second = paid.slice(mid).reduce((s, p) => s + p.amount, 0)
  const collectionTrendPct = first > 0 ? Math.round(((second - first) / first) * 100) : 0

  const shortageMessage =
    shortageDay != null
      ? `Based on current collection patterns, your business may face a cash shortage in the next ${shortageDay} days.`
      : `Based on current collection patterns, cash stays positive over the next ${horizonDays} days.`

  const alerts: string[] = []
  if (outstandingTotal > avgIn * 10) {
    alerts.push(`Outstanding ${formatPkr(outstandingTotal)} is high vs daily collections (~${formatPkr(avgIn)}).`)
  }
  if (collectionTrendPct < -10) {
    alerts.push(`Collection trend is down ${Math.abs(collectionTrendPct)}% — follow up on receivables.`)
  }
  if (shortageDay != null && shortageDay <= 20) {
    alerts.push(shortageMessage)
  }

  return {
    horizonDays,
    startingCash: Math.round(startingCash),
    projectedInflows: Math.round(projectedInflows),
    projectedNeeds: Math.round(projectedNeeds),
    endingCash: Math.round(cumulative),
    days,
    outstandingTotal: Math.round(outstandingTotal),
    expectedCollections: Math.round(outstandingTotal - remainingOutstanding),
    shortageDay,
    shortageMessage,
    collectionTrendPct,
    alerts,
  }
}
