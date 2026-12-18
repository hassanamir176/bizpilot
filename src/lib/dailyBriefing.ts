import type { AppDataState } from '../types'
import { computeAggregates, computeKpis } from './analytics'
import { computeDataHygiene, computeItemVelocity, uniqueReceipts } from './posAnalytics'

export interface DailyBriefing {
  greeting: string
  headline: string
  yesterdayRevenue: number
  revenueChangePct: number
  bestProduct: string
  worstProduct: string
  unusual: string[]
  inventoryWarnings: string[]
  recommendations: string[]
  topBranch: string
}

function groupByDay(state: AppDataState) {
  const map = new Map<string, number>()
  for (const s of state.sales) {
    const k = s.date.slice(0, 10)
    map.set(k, (map.get(k) ?? 0) + s.total)
  }
  for (const t of state.posTransactions) {
    const k = t.timestamp.slice(0, 10)
    map.set(k, (map.get(k) ?? 0) + t.lineTotal)
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
}

/** Automated daily owner briefing from local datasets. */
export function buildDailyBriefing(state: AppDataState, isUr = false): DailyBriefing {
  const byDay = groupByDay(state)
  const yesterdayRevenue = byDay[0]?.[1] ?? computeKpis(state).totalRevenue
  const prior = byDay[1]?.[1] ?? yesterdayRevenue * 0.9
  const revenueChangePct = prior ? Math.round(((yesterdayRevenue - prior) / prior) * 100) : 0

  const agg = computeAggregates(state)
  const bestProduct = agg.revenueByProduct[0]?.name ?? 'N/A'
  const worstProduct = agg.revenueByProduct[agg.revenueByProduct.length - 1]?.name ?? 'N/A'
  const topBranch = agg.revenueByCity[0]?.name ?? 'N/A'

  const unusual: string[] = []
  if (Math.abs(revenueChangePct) >= 10) {
    unusual.push(
      isUr
        ? `Revenue mein ${revenueChangePct >= 0 ? '+' : ''}${revenueChangePct}% change — unusual swing.`
        : `Revenue moved ${revenueChangePct >= 0 ? '+' : ''}${revenueChangePct}% vs prior day — notable swing.`,
    )
  }

  if (state.posTransactions.length) {
    const hygiene = computeDataHygiene(state.posTransactions)
    const errors = hygiene.issues.filter((i) => i.severity === 'error' || i.severity === 'warning')
    if (errors.length) {
      unusual.push(
        isUr
          ? `POS data hygiene: ${errors.length} flags (quality ${hygiene.scorePct}%).`
          : `POS hygiene flagged ${errors.length} issues (quality ${hygiene.scorePct}%).`,
      )
    }
    const udhaar = uniqueReceipts(state.posTransactions).filter((r) =>
      r.paymentMode.toLowerCase().includes('udhaar'),
    )
    if (udhaar.length >= 3) {
      unusual.push(
        isUr
          ? `${udhaar.length} Udhaar tickets active — collection follow-up zaroori.`
          : `${udhaar.length} Udhaar tickets active — collection follow-up needed.`,
      )
    }
  }

  const inventoryWarnings: string[] = []
  if (state.posTransactions.length) {
    const velocity = computeItemVelocity(state.posTransactions)
    for (const slow of velocity.slowMovers.slice(0, 3)) {
      inventoryWarnings.push(
        isUr
          ? `${slow.item} slow move kar raha hai (qty ${slow.qty}) — restock priority review.`
          : `${slow.item} is slow-moving (qty ${slow.qty}) — review restock priority.`,
      )
    }
    // Fast movers as "need restocking" heuristic
    for (const fast of velocity.topByQty.slice(0, 3)) {
      if (fast.qty >= 8) {
        inventoryWarnings.push(
          isUr
            ? `${fast.item} tez chal raha hai — restocking check karein.`
            : `${fast.item} is moving fast — check restocking.`,
        )
      }
    }
  } else if (agg.revenueByProduct.length) {
    inventoryWarnings.push(
      isUr
        ? `${worstProduct} sabse kam sales — promotion ya stock review.`
        : `${worstProduct} is weakest seller — review promo or stock.`,
    )
  }

  const recommendations: string[] = []
  if (revenueChangePct > 0) {
    recommendations.push(
      isUr
        ? `${topBranch} momentum continue karein — peak hours pe staffing ensure karein.`
        : `Keep momentum in ${topBranch} — ensure staffing through peak hours.`,
    )
  } else {
    recommendations.push(
      isUr
        ? `Aaj collection calls + top SKU push (${bestProduct}) focus karein.`
        : `Focus today on collection calls and pushing top SKU (${bestProduct}).`,
    )
  }
  if (inventoryWarnings.length) {
    recommendations.push(
      isUr
        ? 'Inventory warnings review karein before opening rush.'
        : 'Review inventory warnings before the opening rush.',
    )
  }

  const greeting = isUr ? 'Assalam o Alaikum!' : 'Good morning!'
  const headline = isUr
    ? `${greeting} Kal revenue ${revenueChangePct >= 0 ? '+' : ''}${revenueChangePct}% ${revenueChangePct >= 0 ? 'barha' : 'gira'}. Best: ${bestProduct}. Top branch: ${topBranch}.`
    : `${greeting} Revenue ${revenueChangePct >= 0 ? 'increased' : 'changed'} by ${revenueChangePct >= 0 ? '+' : ''}${revenueChangePct}% vs prior day. Best seller: ${bestProduct}. Top branch: ${topBranch}.`

  return {
    greeting,
    headline,
    yesterdayRevenue,
    revenueChangePct,
    bestProduct,
    worstProduct,
    unusual,
    inventoryWarnings: inventoryWarnings.slice(0, 5),
    recommendations: recommendations.slice(0, 4),
    topBranch,
  }
}
