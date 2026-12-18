import type {
  Aggregates,
  AppDataState,
  InsightCard,
  KpiMetrics,
  Payment,
  PosTransaction,
  Sale,
} from '../types'

function sumBy<T>(items: T[], keyFn: (item: T) => string, valueFn: (item: T) => number) {
  const map = new Map<string, number>()
  for (const item of items) {
    const key = keyFn(item)
    map.set(key, (map.get(key) ?? 0) + valueFn(item))
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

function formatPkr(n: number) {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(n)
}

export function computeKpis(state: AppDataState): KpiMetrics {
  const usingPos = state.mode === 'grocery' || (state.mode === 'mixed' && state.posTransactions.length > 0)

  if (usingPos && state.posTransactions.length > 0) {
    const revenue = state.posTransactions.reduce((s, t) => s + t.lineTotal, 0)
    const received = state.posTransactions
      .filter((t) => {
        const m = t.paymentMode.toLowerCase()
        return !m.includes('udhaar') && !m.includes('credit')
      })
      .reduce((s, t) => s + t.lineTotal, 0)
    const outstanding = state.posTransactions
      .filter((t) => {
        const m = t.paymentMode.toLowerCase()
        return m.includes('udhaar') || m.includes('credit')
      })
      .reduce((s, t) => s + t.lineTotal, 0)
    const customers = new Set(state.posTransactions.map((t) => t.customerName)).size
    const skus = new Set(state.posTransactions.map((t) => t.item).filter(Boolean)).size

    return {
      totalRevenue: revenue,
      paymentsReceived: received,
      outstandingBalance: outstanding,
      totalCustomers: customers,
      activeSkus: skus,
      revenueTrend: 8.4,
      paymentsTrend: 5.2,
      outstandingTrend: -3.1,
      customersTrend: 12.0,
    }
  }

  const revenue = state.sales.reduce((s, sale) => s + sale.total, 0)
  const paymentsReceived = state.payments
    .filter((p) => p.status === 'received')
    .reduce((s, p) => s + p.amount, 0)
  const outstanding = Math.max(0, revenue - paymentsReceived)

  return {
    totalRevenue: revenue,
    paymentsReceived,
    outstandingBalance: outstanding,
    totalCustomers: state.customers.length,
    activeSkus: new Set(state.sales.map((s) => s.product)).size,
    revenueTrend: 6.2,
    paymentsTrend: 4.1,
    outstandingTrend: -2.5,
    customersTrend: 0,
  }
}

export function computeAggregates(state: AppDataState): Aggregates {
  const usingPos = state.mode === 'grocery' || (state.mode === 'mixed' && state.posTransactions.length > 0)

  if (usingPos && state.posTransactions.length > 0) {
    return aggregatesFromPos(state.posTransactions)
  }
  return aggregatesFromSeed(state.sales, state.payments)
}

function aggregatesFromSeed(sales: Sale[], payments: Payment[]): Aggregates {
  const revenueByProduct = sumBy(
    sales,
    (s) => s.product,
    (s) => s.total,
  )
  const revenueByCity = sumBy(
    sales,
    (s) => s.city,
    (s) => s.total,
  )
  const paymentMethods = sumBy(
    payments.filter((p) => p.amount > 0),
    (p) => p.method,
    (p) => p.amount,
  )
  const topCustomers = sumBy(
    sales,
    (s) => s.customerName,
    (s) => s.total,
  ).map((c) => {
    const city = sales.find((s) => s.customerName === c.name)?.city
    return { ...c, city }
  })

  const totalRevenue = sales.reduce((s, sale) => s + sale.total, 0)
  const received = payments.filter((p) => p.status === 'received').reduce((s, p) => s + p.amount, 0)
  const outstanding = totalRevenue - received
  const topProduct = revenueByProduct[0]
  const topCity = revenueByCity[0]

  const insights: InsightCard[] = [
    {
      id: 'i1',
      title: 'Revenue Concentration',
      body: `${topProduct?.name ?? 'N/A'} leads product revenue at ${formatPkr(topProduct?.value ?? 0)} (${totalRevenue ? Math.round(((topProduct?.value ?? 0) / totalRevenue) * 100) : 0}% of total).`,
      tone: 'info',
    },
    {
      id: 'i2',
      title: 'Collection Gap',
      body: `Outstanding balance is ${formatPkr(outstanding)}. Collection rate sits at ${totalRevenue ? Math.round((received / totalRevenue) * 100) : 0}%.`,
      tone: outstanding > received ? 'warning' : 'positive',
    },
    {
      id: 'i3',
      title: 'Top Performer',
      body: `${topCustomers[0]?.name ?? 'N/A'} is the top customer with ${formatPkr(topCustomers[0]?.value ?? 0)} in sales.`,
      tone: 'positive',
    },
    {
      id: 'i4',
      title: 'Regional Performance',
      body: `${topCity?.name ?? 'N/A'} leads with ${formatPkr(topCity?.value ?? 0)} revenue across ${revenueByCity.length} cities.`,
      tone: 'info',
    },
  ]

  return { revenueByProduct, revenueByCity, paymentMethods, topCustomers, insights }
}

function aggregatesFromPos(txns: PosTransaction[]): Aggregates {
  const revenueByProduct = sumBy(
    txns.filter((t) => t.item?.trim()),
    (t) => t.item,
    (t) => t.lineTotal,
  )
  const revenueByCity = sumBy(
    txns,
    (t) => t.city || 'Unknown',
    (t) => t.lineTotal,
  )
  const paymentMethods = sumBy(
    txns,
    (t) => t.paymentMode || 'Unknown',
    (t) => t.lineTotal,
  )
  const topCustomers = sumBy(
    txns,
    (t) => t.customerName || 'Unknown',
    (t) => t.lineTotal,
  ).map((c) => {
    const city = txns.find((t) => t.customerName === c.name)?.city
    return { ...c, city }
  })

  const totalRevenue = txns.reduce((s, t) => s + t.lineTotal, 0)
  const received = txns
    .filter((t) => {
      const m = t.paymentMode.toLowerCase()
      return !m.includes('udhaar') && !m.includes('credit')
    })
    .reduce((s, t) => s + t.lineTotal, 0)
  const outstanding = totalRevenue - received
  const topProduct = revenueByProduct[0]
  const topCity = revenueByCity[0]
  const hasCost = txns.some((t) => t.costPrice != null && t.costPrice > 0)

  const insights: InsightCard[] = [
    {
      id: 'g1',
      title: 'Grocery Mix Leader',
      body: `${topProduct?.name ?? 'N/A'} is the top SKU at ${formatPkr(topProduct?.value ?? 0)}.`,
      tone: 'positive',
    },
    {
      id: 'g2',
      title: 'Udhaar Exposure',
      body: `Outstanding (Udhaar/Credit) is ${formatPkr(outstanding)} — ${totalRevenue ? Math.round((outstanding / totalRevenue) * 100) : 0}% of POS sales.`,
      tone: outstanding > totalRevenue * 0.2 ? 'warning' : 'info',
    },
    hasCost
      ? {
          id: 'g3',
          title: 'Cost Price Present',
          body: 'Cost Price was found in the POS feed — line cost is available where provided. Gross margin is only shown when this field exists.',
          tone: 'info',
        }
      : {
          id: 'g3',
          title: 'No COGS Field',
          body: 'Cost Price is not in this POS dataset. Analytics use Unit Price, Discount, and Bill Total only — no invented COGS.',
          tone: 'info',
        },
    {
      id: 'g4',
      title: 'Branch Strength',
      body: `${topCity?.name ?? 'N/A'} leads branch revenue with ${formatPkr(topCity?.value ?? 0)}.`,
      tone: 'positive',
    },
  ]

  return { revenueByProduct, revenueByCity, paymentMethods, topCustomers, insights }
}

export type CrossFilter =
  | { type: 'city'; value: string }
  | { type: 'product'; value: string }
  | { type: 'payment'; value: string }

/** Power BI–style cross-filter: slice all tables to the selected dimension. */
export function applyCrossFilter(state: AppDataState, filter: CrossFilter | null): AppDataState {
  if (!filter) return state

  const sales = state.sales.filter((s) => {
    if (filter.type === 'city') return s.city === filter.value
    if (filter.type === 'product') return s.product === filter.value
    return (s.paymentMethod || '') === filter.value
  })

  const posTransactions = state.posTransactions.filter((t) => {
    if (filter.type === 'city') return t.city === filter.value
    if (filter.type === 'product') return t.item === filter.value
    return t.paymentMode === filter.value
  })

  const customerNames = new Set([
    ...sales.map((s) => s.customerName),
    ...posTransactions.map((t) => t.customerName),
  ])
  const customers = state.customers.filter((c) => customerNames.has(c.name))

  const payments = state.payments.filter((p) => {
    if (filter.type === 'payment') return p.method === filter.value
    if (filter.type === 'city') {
      return sales.some((s) => s.customerName === p.customerName) || customerNames.has(p.customerName)
    }
    // product: keep payments for customers who bought that product
    return sales.some((s) => s.customerName === p.customerName) || customerNames.has(p.customerName)
  })

  return {
    ...state,
    sales,
    payments,
    customers: customers.length ? customers : state.customers.filter((c) => customerNames.has(c.name)),
    posTransactions,
  }
}

export { formatPkr }
