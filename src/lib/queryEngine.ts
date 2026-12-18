import { lookupGroceryContact } from '../data/seedData'
import { computeAggregates, computeKpis, formatPkr } from './analytics'
import {
  computeBasketPairing,
  computeCashierThroughput,
  computeDataHygiene,
  computeDiscountLeakage,
  computeItemVelocity,
  computePaymentMix,
  computePeakHours,
  simulateWhatIf,
  uniqueReceipts,
} from './posAnalytics'
import type { AppDataState, ChatChartSpec, Language } from '../types'

export interface QueryResult {
  content: string
  chart?: ChatChartSpec
  language: Language
}

type IntentId =
  | 'overview'
  | 'customer_lookup'
  | 'phone_lookup'
  | 'top_customers'
  | 'customer_list'
  | 'products'
  | 'product_lookup'
  | 'price_lookup'
  | 'payments'
  | 'outstanding'
  | 'cities'
  | 'city_lookup'
  | 'peak_hours'
  | 'cashiers'
  | 'velocity'
  | 'pairs'
  | 'discounts'
  | 'hygiene'
  | 'whatif'
  | 'margin'
  | 'compare'
  | 'receipts'
  | 'qty_lookup'
  | 'help'

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'of', 'for', 'to', 'in', 'on', 'at',
  'by', 'with', 'from', 'and', 'or', 'my', 'me', 'our', 'your', 'please', 'tell', 'show', 'give', 'get',
  'what', 'who', 'where', 'when', 'how', 'much', 'many', 'about', 'do', 'does', 'did', 'can', 'could',
  'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'main', 'mujhe', 'mera', 'meri', 'mere', 'apka', 'apki', 'unki',
  'unka', 'uska', 'uski', 'yeh', 'woh', 'hai', 'hain', 'tha', 'thi', 'kia', 'kya', 'kyu', 'kyun', 'kese',
  'kaise', 'konsa', 'kaunsa', 'kaun', 'kon', 'batao', 'bataiye', 'dikhao', 'dikhaiye', 'suna', 'sunao',
  'number', 'phone', 'mobile', 'contact', 'price', 'unit', 'rate', 'qty', 'quantity', 'kitna', 'kitni',
  'kitne', 'wala', 'wali', 'wale', 'aur', 'ya', 'bhi', 'sirf', 'only', 'current', 'latest', 'today',
  'abhi', 'ab', 'poori', 'full', 'detail', 'details', 'info', 'information', 'data',
])

interface ScoredIntent {
  id: IntentId
  score: number
}

interface Extracted {
  customers: { name: string; city: string; phone: string; score: number }[]
  products: { name: string; score: number }[]
  cities: string[]
  cashiers: string[]
  payments: string[]
  numbers: number[]
  tokens: string[]
}

function detectLanguage(q: string): Language {
  const hasUrduScript = /[\u0600-\u06FF]/.test(q)
  if (hasUrduScript) return 'UR'
  const lower = q.toLowerCase()
  const romanUrduHits = (
    lower.match(
      /\b(batao|bataiye|kitna|kitne|kitni|mujhe|kaunsa|konsa|dikhao|hai|hain|wala|wali|ke|ki|ka|mein|kahan|kyun|kyoun|kese|kaise|sabse|zyada|kam)\b/g,
    ) || []
  ).length
  if (romanUrduHits >= 2) return 'UR'
  return 'EN'
}

function toMarkdownTable(headers: string[], rows: (string | number)[][]) {
  if (!rows.length) return '_No rows found._'
  const head = `| ${headers.join(' | ')} |`
  const sep = `| ${headers.map(() => '---').join(' | ')} |`
  const body = rows.map((r) => `| ${r.join(' | ')} |`).join('\n')
  return `${head}\n${sep}\n${body}`
}

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1)
}

function meaningfulTokens(tokens: string[]) {
  return tokens.filter((t) => !STOPWORDS.has(t) && t.length > 1)
}

/** Fuzzy name match — handles “ali”, “dalda”, Roman Urdu fillers */
function overlapScore(queryTokens: string[], candidate: string) {
  const candTokens = tokenize(candidate)
  if (!candTokens.length) return 0
  const meaningful = meaningfulTokens(queryTokens)
  if (!meaningful.length) return 0

  const lower = candidate.toLowerCase()
  let hits = 0

  for (const t of meaningful) {
    if (candTokens.includes(t)) hits += 2.5
    else if (lower.includes(t)) hits += 2
    else if (candTokens.some((c) => c.startsWith(t) || t.startsWith(c))) hits += 1.25
  }

  // First-name / brand shortcut: “ali” → Ali Traders, “dalda” → Dalda Cooking Oil
  const first = candTokens[0]
  if (first && meaningful.some((t) => t === first || first.startsWith(t) || t.startsWith(first))) {
    hits += 2.5
  }

  const joined = meaningful.join(' ')
  if (joined.includes(lower) || lower.includes(joined)) hits += 3

  return hits / Math.max(candTokens.length * 0.45, 1)
}

function asksPhone(q: string) {
  return hasAny(q, [
    'phone',
    'number',
    'mobile',
    'contact',
    'call',
    'whatsapp',
    'num',
    'fon',
    'mobile number',
    'phone number',
  ])
}

function asksPrice(q: string) {
  return hasAny(q, [
    'price',
    'unit price',
    'rate',
    'cost',
    'kitne ki',
    'kitni price',
    'selling price',
    'unitprice',
    'rs',
    'rupees',
    'paisa',
  ])
}

function asksQty(q: string) {
  return hasAny(q, ['qty', 'quantity', 'kitni quantity', 'kitna stock', 'units sold', 'pieces', 'kitne piece'])
}

function uniqueNames(values: string[]) {
  return [...new Set(values.filter(Boolean))]
}

function customerPool(state: AppDataState) {
  const fromSeed = state.customers.map((c) => ({
    name: c.name,
    city: c.city,
    phone: c.phone,
  }))
  const fromPos = uniqueNames(state.posTransactions.map((t) => t.customerName)).map((name) => {
    const t = state.posTransactions.find((x) => x.customerName === name)!
    const dir = lookupGroceryContact(name)
    const fromCustomers = state.customers.find((c) => c.name.toLowerCase() === name.toLowerCase())
    return {
      name,
      city: fromCustomers?.city || dir?.city || t.city,
      phone: fromCustomers?.phone || dir?.phone || '—',
    }
  })
  // Prefer seed/directory phones over blank POS stubs when merging
  const map = new Map<string, { name: string; city: string; phone: string }>()
  for (const c of fromPos) map.set(c.name.toLowerCase(), c)
  for (const c of fromSeed) {
    const key = c.name.toLowerCase()
    const existing = map.get(key)
    if (!existing || existing.phone === '—' || !existing.phone) map.set(key, c)
    else map.set(key, { ...existing, phone: c.phone || existing.phone, city: c.city || existing.city })
  }
  // Always expose Ali contacts from directory even if not yet in POS slice
  for (const alias of ['Ali Kiryana', 'Ali Traders']) {
    const key = alias.toLowerCase()
    if (!map.has(key)) {
      const dir = lookupGroceryContact(alias)
      if (dir) map.set(key, { name: dir.name, city: dir.city, phone: dir.phone })
    }
  }
  return [...map.values()]
}

function productPool(state: AppDataState) {
  return uniqueNames([
    ...state.sales.map((s) => s.product),
    ...state.posTransactions.map((t) => t.item),
  ])
}

function extractEntities(question: string, state: AppDataState): Extracted {
  const tokens = tokenize(question)
  const meaningful = meaningfulTokens(tokens)

  const customers = customerPool(state)
    .map((c) => ({ ...c, score: overlapScore(tokens, c.name) }))
    .filter((c) => c.score >= 0.55)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  const products = productPool(state)
    .map((name) => ({ name, score: overlapScore(tokens, name) }))
    .filter((p) => p.score >= 0.55)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  const cityCandidates = uniqueNames([
    ...state.customers.map((c) => c.city),
    ...state.sales.map((s) => s.city),
    ...state.posTransactions.map((t) => t.city),
    'Lahore',
    'Karachi',
    'Islamabad',
    'Faisalabad',
    'Multan',
    'Rawalpindi',
  ])
  const cities = cityCandidates.filter((c) => {
    const l = c.toLowerCase()
    return meaningful.some((t) => t === l || l.startsWith(t) || t.startsWith(l))
  })

  const cashierCandidates = uniqueNames(state.posTransactions.map((t) => t.cashierId))
  const cashiers = cashierCandidates.filter((c) => overlapScore(tokens, c) >= 0.5)

  const paymentWords = ['cash', 'bank', 'transfer', 'cheque', 'check', 'udhaar', 'credit', 'card']
  const payments = paymentWords.filter((p) => tokens.includes(p) || question.toLowerCase().includes(p))

  const numbers = (question.match(/\d+(\.\d+)?/g) || []).map(Number).filter((n) => Number.isFinite(n))

  return { customers, products, cities, cashiers, payments, numbers, tokens }
}

function hasAny(q: string, words: string[]) {
  return words.some((w) => q.includes(w))
}

function scoreIntents(q: string, ex: Extracted, state: AppDataState): ScoredIntent[] {
  const scores = new Map<IntentId, number>()
  const add = (id: IntentId, n: number) => scores.set(id, (scores.get(id) ?? 0) + n)

  if (hasAny(q, ['overview', 'summary', 'kpi', 'dashboard', 'snapshot', 'business', 'overall', 'health']))
    add('overview', 4)
  if (hasAny(q, ['revenue', 'sales', 'sale', 'turnover', 'income', 'earn'])) add('overview', 3)

  if (ex.customers.length) {
    add('customer_lookup', 5 + ex.customers[0].score)
    if (asksPhone(q)) add('phone_lookup', 10 + ex.customers[0].score)
    if (hasAny(q, ['where', 'location', 'city', 'kahan', 'shehar', 'address', 'email']))
      add('customer_lookup', 3)
  }
  if (asksPhone(q) && !ex.customers.length) add('phone_lookup', 2)

  if (hasAny(q, ['customer', 'client', 'buyer', 'khareedar'])) {
    add('customer_list', 2)
    if (hasAny(q, ['top', 'best', 'sabse', 'zyada', 'highest', 'leading'])) add('top_customers', 5)
    if (hasAny(q, ['list', 'all', 'show', 'dikhao', 'kon', 'kaun'])) add('customer_list', 3)
  }
  if (hasAny(q, ['top customer', 'best customer', 'biggest customer'])) add('top_customers', 6)

  if (ex.products.length) {
    add('product_lookup', 5 + ex.products[0].score)
    if (asksPrice(q)) add('price_lookup', 10 + ex.products[0].score)
    if (asksQty(q)) add('qty_lookup', 8 + ex.products[0].score)
  }
  if (asksPrice(q) && !ex.products.length) add('price_lookup', 2)

  if (hasAny(q, ['product', 'item', 'sku', 'maal', 'grocery', 'selling', 'sold', 'stock'])) {
    add('products', 3)
    if (hasAny(q, ['top', 'best', 'slow', 'velocity', 'pareto', '80/20'])) add('velocity', 4)
  }

  if (hasAny(q, ['payment', 'cash', 'cheque', 'check', 'bank', 'udhaar', 'credit', 'collection', 'method', 'mode']))
    add('payments', 5)
  if (hasAny(q, ['outstanding', 'balance', 'baqi', 'pending', 'receivable', 'due', 'unpaid']))
    add('outstanding', 6)

  if (ex.cities.length) add('city_lookup', 5)
  if (hasAny(q, ['city', 'branch', 'shehar', 'region', 'store', 'location', 'area'])) add('cities', 4)

  if (state.posTransactions.length) {
    if (hasAny(q, ['peak', 'hour', 'rush', 'busy', 'time', 'waqt'])) add('peak_hours', 5)
    if (hasAny(q, ['cashier', 'counter', 'terminal', 'throughput', 'staff'])) add('cashiers', 5)
    if (hasAny(q, ['pair', 'together', 'basket', 'combo', 'saath'])) add('pairs', 5)
    if (hasAny(q, ['velocity', 'pareto', 'slow', 'fast moving', 'movement'])) add('velocity', 5)
    if (hasAny(q, ['discount', 'leak', 'override', 'offer'])) add('discounts', 5)
    if (hasAny(q, ['hygiene', 'quality', 'missing', 'duplicate', 'error', 'data quality'])) add('hygiene', 5)
    if (hasAny(q, ['what if', 'what-if', 'simulate', 'scenario', 'trim', 'increase price', 'price shift']))
      add('whatif', 6)
    if (hasAny(q, ['receipt', 'ticket', 'bill', 'invoice'])) add('receipts', 3)
  }

  if (hasAny(q, ['margin', 'profit', 'cogs', 'cost'])) add('margin', 5)
  if (hasAny(q, [' vs ', 'versus', 'compare', 'comparison', 'farq', 'difference', 'behtar'])) add('compare', 4)
  if (ex.cities.length >= 2 || ex.products.length >= 2) add('compare', 4)

  if (hasAny(q, ['help', 'kya kar', 'what can', 'capabilities', 'kaise'])) add('help', 3)

  // Soft boosts so free-form questions still land somewhere useful
  if (![...scores.values()].some((s) => s >= 4)) {
    if (ex.customers.length) add('customer_lookup', 3)
    else if (ex.products.length) add('product_lookup', 3)
    else if (ex.cities.length) add('city_lookup', 3)
    else add('overview', 2)
  }

  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score)
}

function salesForCustomer(state: AppDataState, name: string) {
  const sales = state.sales.filter((s) => s.customerName.toLowerCase() === name.toLowerCase())
  const pos = state.posTransactions.filter((t) => t.customerName.toLowerCase() === name.toLowerCase())
  const total = sales.reduce((s, x) => s + x.total, 0) + pos.reduce((s, x) => s + x.lineTotal, 0)
  return { sales, pos, total }
}

function productStats(state: AppDataState, name: string) {
  const sales = state.sales.filter((s) => s.product.toLowerCase() === name.toLowerCase())
  const pos = state.posTransactions.filter((t) => t.item.toLowerCase() === name.toLowerCase())
  const qty = sales.reduce((s, x) => s + x.quantity, 0) + pos.reduce((s, x) => s + x.qty, 0)
  const revenue = sales.reduce((s, x) => s + x.total, 0) + pos.reduce((s, x) => s + x.lineTotal, 0)
  const cities = uniqueNames([...sales.map((s) => s.city), ...pos.map((t) => t.city)])
  const unitPrices = [
    ...sales.map((s) => s.unitPrice),
    ...pos.map((t) => t.unitPrice).filter((p) => p > 0),
  ]
  const discounts = pos.map((t) => t.discount).filter((d) => d > 0)
  const lastSale = [...sales].sort((a, b) => b.date.localeCompare(a.date))[0]
  const lastPos = [...pos].sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0]
  const latestUnitPrice =
    lastPos?.unitPrice ||
    lastSale?.unitPrice ||
    (unitPrices.length ? unitPrices[unitPrices.length - 1] : 0)
  const avgUnitPrice = unitPrices.length
    ? Math.round((unitPrices.reduce((s, p) => s + p, 0) / unitPrices.length) * 100) / 100
    : 0
  const minUnitPrice = unitPrices.length ? Math.min(...unitPrices) : 0
  const maxUnitPrice = unitPrices.length ? Math.max(...unitPrices) : 0
  const avgDiscount = discounts.length
    ? Math.round((discounts.reduce((s, d) => s + d, 0) / discounts.length) * 100) / 100
    : 0
  return {
    qty,
    revenue,
    cities,
    lines: sales.length + pos.length,
    latestUnitPrice,
    avgUnitPrice,
    minUnitPrice,
    maxUnitPrice,
    avgDiscount,
    lastWhen: lastPos?.timestamp?.slice(0, 16).replace('T', ' ') || lastSale?.date || '—',
  }
}

function cityStats(state: AppDataState, city: string) {
  const sales = state.sales.filter((s) => s.city.toLowerCase() === city.toLowerCase())
  const pos = state.posTransactions.filter((t) => t.city.toLowerCase() === city.toLowerCase())
  const revenue = sales.reduce((s, x) => s + x.total, 0) + pos.reduce((s, x) => s + x.lineTotal, 0)
  const customers = uniqueNames([...sales.map((s) => s.customerName), ...pos.map((t) => t.customerName)])
  return { revenue, customers: customers.length, lines: sales.length + pos.length }
}

function answerCustomerLookup(
  ex: Extracted,
  state: AppDataState,
  isUr: boolean,
  language: Language,
  focus: 'full' | 'phone' = 'full',
): QueryResult {
  const c = ex.customers[0]
  const stats = salesForCustomer(state, c.name)
  const payments = state.payments.filter((p) => p.customerName.toLowerCase() === c.name.toLowerCase())
  const paid = payments.filter((p) => p.status === 'received').reduce((s, p) => s + p.amount, 0)
  const phone = c.phone && c.phone !== '—' ? c.phone : null

  if (focus === 'phone') {
    return {
      language,
      content: isUr
        ? phone
          ? `**${c.name}** ka number: **${phone}**\n\nCity: ${c.city}\nSales total: ${formatPkr(stats.total)}`
          : `**${c.name}** data mein mila (city: ${c.city}), lekin **phone number recorded nahi** hai is dataset mein.`
        : phone
          ? `**${c.name}**'s phone number is **${phone}**.\n\nCity: ${c.city}\nSales total: ${formatPkr(stats.total)}`
          : `I found **${c.name}** (city: ${c.city}), but **no phone number** is recorded in the loaded dataset.`,
    }
  }

  const tableRows: (string | number)[][] = [
    ['City', c.city],
    ['Phone', phone ?? 'Not recorded'],
    ['Sales total', formatPkr(stats.total)],
  ]
  if (payments.length) tableRows.push(['Payments received', formatPkr(paid)])
  if (stats.pos.length) tableRows.push(['POS lines', stats.pos.length])
  if (stats.sales.length) tableRows.push(['Sale orders', stats.sales.length])

  const recent = [
    ...stats.sales.map((s) => [s.date, s.product, formatPkr(s.total)]),
    ...stats.pos.slice(0, 5).map((t) => [t.timestamp.slice(0, 10), t.item, formatPkr(t.lineTotal)]),
  ].slice(0, 6)

  return {
    language,
    content: isUr
      ? `**${c.name}** ka profile:\n\n${toMarkdownTable(['Field', 'Value'], tableRows)}\n\nRecent activity:\n\n${toMarkdownTable(['Date', 'Item', 'Amount'], recent)}`
      : `Here's what I found for **${c.name}**:\n\n${toMarkdownTable(['Field', 'Value'], tableRows)}\n\nRecent activity:\n\n${toMarkdownTable(['Date', 'Item', 'Amount'], recent)}`,
  }
}

function answerProductLookup(
  ex: Extracted,
  state: AppDataState,
  isUr: boolean,
  language: Language,
  focus: 'full' | 'price' | 'qty' = 'full',
): QueryResult {
  const p = ex.products[0]
  const stats = productStats(state, p.name)

  if (focus === 'price') {
    return {
      language,
      content: isUr
        ? stats.latestUnitPrice
          ? `**${p.name}** ki unit price:\n\n- Latest unit price: **${formatPkr(stats.latestUnitPrice)}**\n- Average unit price: **${formatPkr(stats.avgUnitPrice)}**\n- Range: ${formatPkr(stats.minUnitPrice)} – ${formatPkr(stats.maxUnitPrice)}\n- Last sale: ${stats.lastWhen}\n${stats.avgDiscount ? `- Avg discount on lines: ${formatPkr(stats.avgDiscount)}\n` : ''}- Qty sold: ${stats.qty} · Revenue: ${formatPkr(stats.revenue)}`
          : `**${p.name}** match hua, lekin unit price is dataset mein available nahi.`
        : stats.latestUnitPrice
          ? `**${p.name}** unit price:\n\n- Latest unit price: **${formatPkr(stats.latestUnitPrice)}**\n- Average unit price: **${formatPkr(stats.avgUnitPrice)}**\n- Range: ${formatPkr(stats.minUnitPrice)} – ${formatPkr(stats.maxUnitPrice)}\n- Last sale: ${stats.lastWhen}\n${stats.avgDiscount ? `- Avg discount on lines: ${formatPkr(stats.avgDiscount)}\n` : ''}- Qty sold: ${stats.qty} · Revenue: ${formatPkr(stats.revenue)}`
          : `Matched **${p.name}**, but no unit price is available in the loaded dataset.`,
    }
  }

  if (focus === 'qty') {
    return {
      language,
      content: isUr
        ? `**${p.name}** ki quantity:\n\n- Qty sold: **${stats.qty}**\n- Lines: **${stats.lines}**\n- Revenue: **${formatPkr(stats.revenue)}**\n- Cities: ${stats.cities.join(', ') || '—'}`
        : `**${p.name}** quantity:\n\n- Qty sold: **${stats.qty}**\n- Lines: **${stats.lines}**\n- Revenue: **${formatPkr(stats.revenue)}**\n- Cities: ${stats.cities.join(', ') || '—'}`,
    }
  }

  return {
    language,
    chart: {
      type: 'bar',
      title: p.name,
      data: [{ name: p.name, value: stats.revenue }],
    },
    content: isUr
      ? `**${p.name}** ke stats:\n\n- Unit price (latest): **${stats.latestUnitPrice ? formatPkr(stats.latestUnitPrice) : '—'}**\n- Avg unit price: **${stats.avgUnitPrice ? formatPkr(stats.avgUnitPrice) : '—'}**\n- Qty sold: **${stats.qty}**\n- Revenue: **${formatPkr(stats.revenue)}**\n- Lines: **${stats.lines}**\n- Cities: ${stats.cities.join(', ') || '—'}`
      : `Stats for **${p.name}**:\n\n- Unit price (latest): **${stats.latestUnitPrice ? formatPkr(stats.latestUnitPrice) : '—'}**\n- Avg unit price: **${stats.avgUnitPrice ? formatPkr(stats.avgUnitPrice) : '—'}**\n- Qty sold: **${stats.qty}**\n- Revenue: **${formatPkr(stats.revenue)}**\n- Lines: **${stats.lines}**\n- Cities: ${stats.cities.join(', ') || '—'}`,
  }
}

function answerCompare(ex: Extracted, state: AppDataState, isUr: boolean, language: Language): QueryResult {
  if (ex.cities.length >= 2) {
    const rows = ex.cities.slice(0, 4).map((city) => {
      const s = cityStats(state, city)
      return [city, formatPkr(s.revenue), s.customers, s.lines]
    })
    const chartData = ex.cities.slice(0, 4).map((city) => ({
      name: city,
      value: cityStats(state, city).revenue,
    }))
    return {
      language,
      chart: { type: 'bar', title: 'City comparison', data: chartData },
      content: isUr
        ? `City comparison:\n\n${toMarkdownTable(['City', 'Revenue', 'Customers', 'Lines'], rows)}`
        : `City comparison from your question:\n\n${toMarkdownTable(['City', 'Revenue', 'Customers', 'Lines'], rows)}`,
    }
  }
  if (ex.products.length >= 2) {
    const rows = ex.products.slice(0, 4).map((p) => {
      const s = productStats(state, p.name)
      return [p.name, s.qty, formatPkr(s.revenue)]
    })
    return {
      language,
      chart: {
        type: 'bar',
        title: 'Product comparison',
        data: ex.products.slice(0, 4).map((p) => ({ name: p.name, value: productStats(state, p.name).revenue })),
      },
      content: isUr
        ? `Product comparison:\n\n${toMarkdownTable(['Product', 'Qty', 'Revenue'], rows)}`
        : `Product comparison:\n\n${toMarkdownTable(['Product', 'Qty', 'Revenue'], rows)}`,
    }
  }
  // fallback compare top cities
  const agg = computeAggregates(state)
  return {
    language,
    chart: { type: 'donut', title: 'Revenue by city', data: agg.revenueByCity },
    content: isUr
      ? `Compare karne ke liye clear entities kam milein, is liye city-wise revenue dikha raha hoon:\n\n${toMarkdownTable(['City', 'Revenue'], agg.revenueByCity.map((c) => [c.name, formatPkr(c.value)]))}`
      : `I didn't find two clear entities to compare, so here's city-wise revenue from your data:\n\n${toMarkdownTable(['City', 'Revenue'], agg.revenueByCity.map((c) => [c.name, formatPkr(c.value)]))}`,
  }
}

function answerIntent(
  id: IntentId,
  question: string,
  state: AppDataState,
  ex: Extracted,
  language: Language,
): QueryResult {
  const isUr = language === 'UR'
  const q = question.toLowerCase()
  const kpis = computeKpis(state)
  const agg = computeAggregates(state)

  switch (id) {
    case 'phone_lookup':
      if (ex.customers[0]) return answerCustomerLookup(ex, state, isUr, language, 'phone')
      return {
        language,
        content: isUr
          ? `Phone number poochha gaya, lekin customer name data se match nahi hua. Example: **"Ali ka number kia hai"** ya **"Ahmed Traders phone number"**.`
          : `You asked for a phone number, but I couldn't match a customer name in your data. Try: **"Ali ka number kia hai"** or **"Ahmed Traders phone number"**.`,
      }
    case 'price_lookup':
      if (ex.products[0]) return answerProductLookup(ex, state, isUr, language, 'price')
      return {
        language,
        content: isUr
          ? `Unit price poochhi gayi, lekin product match nahi hua. Example: **"Dalda ki unit price kia hai"** ya **"Olpers price"**.`
          : `You asked for a unit price, but I couldn't match a product. Try: **"Dalda ki unit price kia hai"** or **"Olpers price"**.`,
      }
    case 'qty_lookup':
      if (ex.products[0]) return answerProductLookup(ex, state, isUr, language, 'qty')
      break
    case 'customer_lookup':
      if (ex.customers[0])
        return answerCustomerLookup(ex, state, isUr, language, asksPhone(q) ? 'phone' : 'full')
      break
    case 'product_lookup':
      if (ex.products[0]) {
        const focus = asksPrice(q) ? 'price' : asksQty(q) ? 'qty' : 'full'
        return answerProductLookup(ex, state, isUr, language, focus)
      }
      break
    case 'compare':
      return answerCompare(ex, state, isUr, language)
    case 'city_lookup': {
      const city = ex.cities[0]
      if (city) {
        const s = cityStats(state, city)
        return {
          language,
          content: isUr
            ? `**${city}** performance:\n\n- Revenue: **${formatPkr(s.revenue)}**\n- Customers: **${s.customers}**\n- Lines/orders: **${s.lines}**`
            : `**${city}** performance:\n\n- Revenue: **${formatPkr(s.revenue)}**\n- Customers: **${s.customers}**\n- Lines/orders: **${s.lines}**`,
        }
      }
      break
    }
    case 'top_customers': {
      const n = ex.numbers.find((x) => x >= 1 && x <= 20) ?? 5
      const top = agg.topCustomers.slice(0, n)
      return {
        language,
        chart: { type: 'bar', title: `Top ${n} customers`, data: top.map((c) => ({ name: c.name, value: c.value })) },
        content: isUr
          ? `Top ${n} customers:\n\n${toMarkdownTable(['Customer', 'Sales', 'City'], top.map((c) => [c.name, formatPkr(c.value), c.city ?? '—']))}\n\n**Summary:** ${top[0]?.name ?? 'N/A'} lead kar raha hai.`
          : `Top ${n} customers by sales:\n\n${toMarkdownTable(['Customer', 'Sales', 'City'], top.map((c) => [c.name, formatPkr(c.value), c.city ?? '—']))}\n\n**Summary:** ${top[0]?.name ?? 'N/A'} leads.`,
      }
    }
    case 'customer_list': {
      const list =
        state.posTransactions.length && (!state.customers.length || state.mode === 'grocery')
          ? uniqueNames(state.posTransactions.map((t) => t.customerName))
              .slice(0, 15)
              .map((name) => {
                const t = state.posTransactions.find((x) => x.customerName === name)!
                return [name, t.city, '—']
              })
          : state.customers.map((c) => [c.name, c.city, c.phone])
      return {
        language,
        content: isUr
          ? `Customers in context:\n\n${toMarkdownTable(['Customer', 'City', 'Phone'], list)}`
          : `Customers in context:\n\n${toMarkdownTable(['Customer', 'City', 'Phone'], list)}`,
      }
    }
    case 'products':
    case 'velocity': {
      if (state.posTransactions.length) {
        const velocity = computeItemVelocity(state.posTransactions)
        const pairs = computeBasketPairing(state.posTransactions)
        const top = velocity.topByRevenue.slice(0, 6)
        const pairBlock =
          pairs.available && (id === 'velocity' || q.includes('pair') || q.includes('together'))
            ? `\n\nBasket pairs:\n\n${toMarkdownTable(['A', 'B', 'Times'], pairs.pairs.slice(0, 5).map((p) => [p.a, p.b, p.count]))}`
            : ''
        return {
          language,
          chart: { type: 'bar', title: 'Top items by revenue', data: top.map((r) => ({ name: r.item, value: r.revenue })) },
          content: isUr
            ? `Item performance:\n\n${toMarkdownTable(['Item', 'Qty', 'Revenue'], top.map((r) => [r.item, r.qty, formatPkr(r.revenue)]))}\n\nSlow movers:\n\n${toMarkdownTable(['Item', 'Qty'], velocity.slowMovers.slice(0, 4).map((r) => [r.item, r.qty]))}${pairBlock}\n\nPareto: top **${velocity.paretoCutoffCount}** SKUs ~80% revenue.`
            : `Item performance:\n\n${toMarkdownTable(['Item', 'Qty', 'Revenue'], top.map((r) => [r.item, r.qty, formatPkr(r.revenue)]))}\n\nSlow movers:\n\n${toMarkdownTable(['Item', 'Qty'], velocity.slowMovers.slice(0, 4).map((r) => [r.item, r.qty]))}${pairBlock}\n\nPareto: top **${velocity.paretoCutoffCount}** SKUs drive ~80% revenue.`,
        }
      }
      const top = agg.revenueByProduct.slice(0, 6)
      return {
        language,
        chart: { type: 'bar', title: 'Revenue by product', data: top },
        content: isUr
          ? `Product revenue:\n\n${toMarkdownTable(['Product', 'Revenue'], top.map((p) => [p.name, formatPkr(p.value)]))}`
          : `Product revenue:\n\n${toMarkdownTable(['Product', 'Revenue'], top.map((p) => [p.name, formatPkr(p.value)]))}`,
      }
    }
    case 'pairs': {
      const pairs = computeBasketPairing(state.posTransactions)
      if (!pairs.available) return { language, content: pairs.missingNote ?? 'Basket pairing unavailable.' }
      return {
        language,
        content: isUr
          ? `Items often bought together:\n\n${toMarkdownTable(['Item A', 'Item B', 'Times', 'Support %'], pairs.pairs.map((p) => [p.a, p.b, p.count, p.supportPct]))}`
          : `Items frequently bought together:\n\n${toMarkdownTable(['Item A', 'Item B', 'Times', 'Support %'], pairs.pairs.map((p) => [p.a, p.b, p.count, p.supportPct]))}`,
      }
    }
    case 'payments': {
      if (state.posTransactions.length) {
        const pay = computePaymentMix(state.posTransactions)
        if (pay.available) {
          const credit = pay.creditCustomers.length
            ? `\n\nUdhaar / credit:\n\n${toMarkdownTable(['Customer', 'Tickets', 'Total'], pay.creditCustomers.map((c) => [c.name, c.tickets, formatPkr(c.total)]))}`
            : ''
          return {
            language,
            chart: { type: 'donut', title: 'Payment mix', data: pay.mix.map((p) => ({ name: p.name, value: p.value })) },
            content: isUr
              ? `Payment mix:\n\n${toMarkdownTable(['Method', 'Share', 'Sales', 'Receipts'], pay.mix.map((p) => [p.name, `${p.sharePct}%`, formatPkr(p.value), p.receipts]))}${credit}`
              : `Payment mix:\n\n${toMarkdownTable(['Method', 'Share', 'Sales', 'Receipts'], pay.mix.map((p) => [p.name, `${p.sharePct}%`, formatPkr(p.value), p.receipts]))}${credit}`,
          }
        }
      }
      return {
        language,
        chart: { type: 'donut', title: 'Payment methods', data: agg.paymentMethods },
        content: isUr
          ? `Payment methods:\n\n${toMarkdownTable(['Method', 'Amount'], agg.paymentMethods.map((p) => [p.name, formatPkr(p.value)]))}`
          : `Payment methods:\n\n${toMarkdownTable(['Method', 'Amount'], agg.paymentMethods.map((p) => [p.name, formatPkr(p.value)]))}`,
      }
    }
    case 'outstanding':
      return {
        language,
        content: isUr
          ? `**Outstanding:** ${formatPkr(kpis.outstandingBalance)}\nPayments received: ${formatPkr(kpis.paymentsReceived)}\nTotal revenue: ${formatPkr(kpis.totalRevenue)}\n\nCollection rate: **${kpis.totalRevenue ? Math.round((kpis.paymentsReceived / kpis.totalRevenue) * 100) : 0}%**`
          : `**Outstanding balance:** ${formatPkr(kpis.outstandingBalance)}\nPayments received: ${formatPkr(kpis.paymentsReceived)}\nTotal revenue: ${formatPkr(kpis.totalRevenue)}\n\nCollection rate: **${kpis.totalRevenue ? Math.round((kpis.paymentsReceived / kpis.totalRevenue) * 100) : 0}%**`,
      }
    case 'cities':
      return {
        language,
        chart: { type: 'donut', title: 'Revenue by city', data: agg.revenueByCity },
        content: isUr
          ? `City / branch revenue:\n\n${toMarkdownTable(['City', 'Revenue'], agg.revenueByCity.map((c) => [c.name, formatPkr(c.value)]))}`
          : `City / branch revenue:\n\n${toMarkdownTable(['City', 'Revenue'], agg.revenueByCity.map((c) => [c.name, formatPkr(c.value)]))}`,
      }
    case 'peak_hours': {
      const peak = computePeakHours(state.posTransactions)
      if (!peak.available) return { language, content: peak.missingNote ?? 'Peak hours unavailable.' }
      return {
        language,
        chart: { type: 'bar', title: 'Peak hours', data: peak.byHour.map((h) => ({ name: h.label, value: h.receipts })) },
        content: isUr
          ? `Peak hours:\n\n${toMarkdownTable(['Hour', 'Receipts', 'Avg basket', 'Sales'], peak.byHour.slice().sort((a, b) => b.receipts - a.receipts).slice(0, 8).map((h) => [h.label, h.receipts, formatPkr(h.avgBasket), formatPkr(h.sales)]))}\n\n**Peak:** ${peak.peakHour?.label}`
          : `Peak hours:\n\n${toMarkdownTable(['Hour', 'Receipts', 'Avg basket', 'Sales'], peak.byHour.slice().sort((a, b) => b.receipts - a.receipts).slice(0, 8).map((h) => [h.label, h.receipts, formatPkr(h.avgBasket), formatPkr(h.sales)]))}\n\n**Peak:** ${peak.peakHour?.label}`,
      }
    }
    case 'cashiers': {
      const cashiers = computeCashierThroughput(state.posTransactions)
      if (!cashiers.available) return { language, content: cashiers.missingNote ?? 'Cashier data unavailable.' }
      return {
        language,
        chart: {
          type: 'bar',
          title: 'Cashier receipts',
          data: cashiers.rows.map((r) => ({ name: r.cashierId, value: r.receipts })),
        },
        content: isUr
          ? `Cashier / counter throughput:\n\n${toMarkdownTable(['Cashier', 'Receipts', 'Avg basket', 'Sales'], cashiers.rows.map((r) => [r.cashierId, r.receipts, formatPkr(r.avgBasket), formatPkr(r.sales)]))}`
          : `Cashier / counter throughput:\n\n${toMarkdownTable(['Cashier', 'Receipts', 'Avg basket', 'Sales'], cashiers.rows.map((r) => [r.cashierId, r.receipts, formatPkr(r.avgBasket), formatPkr(r.sales)]))}`,
      }
    }
    case 'discounts': {
      const disc = computeDiscountLeakage(state.posTransactions)
      const hygiene = computeDataHygiene(state.posTransactions)
      return {
        language,
        content: isUr
          ? `Discount leakage:\nTotal discounts **${formatPkr(disc.totalDiscount)}** · unusual lines **${disc.unusualCount}** · quality **${hygiene.scorePct}%**\n\n${toMarkdownTable(['Receipt', 'Item', 'Disc %', 'Discount'], disc.flags.slice(0, 8).map((f) => [f.receiptId, f.item, `${f.discountPct}%`, formatPkr(f.discount)]))}`
          : `Discount leakage:\nTotal discounts **${formatPkr(disc.totalDiscount)}** · unusual lines **${disc.unusualCount}** · quality **${hygiene.scorePct}%**\n\n${toMarkdownTable(['Receipt', 'Item', 'Disc %', 'Discount'], disc.flags.slice(0, 8).map((f) => [f.receiptId, f.item, `${f.discountPct}%`, formatPkr(f.discount)]))}`,
      }
    }
    case 'hygiene': {
      const hygiene = computeDataHygiene(state.posTransactions)
      return {
        language,
        content: isUr
          ? `POS data quality score: **${hygiene.scorePct}%**\n\n${hygiene.issues.map((i) => `- **${i.message}** (${i.count})`).join('\n') || 'No issues.'}`
          : `POS data quality score: **${hygiene.scorePct}%**\n\n${hygiene.issues.map((i) => `- **${i.message}** (${i.count})`).join('\n') || 'No issues detected.'}`,
      }
    }
    case 'whatif': {
      const trim = ex.numbers.find((n) => n > 0 && n <= 30) ?? 2
      const price = q.includes('price') ? ex.numbers.find((n) => n !== trim) ?? 3 : undefined
      const sim = simulateWhatIf(state.posTransactions, {
        discountTrimPct: q.includes('price') && !q.includes('discount') ? undefined : trim,
        priceShiftPct: price,
        itemFilter: ex.products[0]?.name,
      })
      return {
        language,
        content: isUr
          ? `What-if simulation (**${sim.description}**):\n\n- Baseline: ${formatPkr(sim.baselineSales)}\n- Simulated: **${formatPkr(sim.simulatedSales)}**\n- Delta: **${sim.delta >= 0 ? '+' : ''}${formatPkr(sim.delta)} (${sim.deltaPct}%)**\n- Affected lines: ${sim.affectedLines}`
          : `What-if simulation (**${sim.description}**):\n\n- Baseline: ${formatPkr(sim.baselineSales)}\n- Simulated: **${formatPkr(sim.simulatedSales)}**\n- Delta: **${sim.delta >= 0 ? '+' : ''}${formatPkr(sim.delta)} (${sim.deltaPct}%)**\n- Affected lines: ${sim.affectedLines}`,
      }
    }
    case 'margin': {
      if (!state.posTransactions.length) break
      const hasCost = state.posTransactions.some((t) => t.costPrice != null && t.costPrice > 0)
      if (!hasCost) {
        const velocity = computeItemVelocity(state.posTransactions)
        return {
          language,
          chart: {
            type: 'bar',
            title: 'Revenue (no COGS field)',
            data: velocity.topByRevenue.slice(0, 5).map((r) => ({ name: r.item, value: r.revenue })),
          },
          content: isUr
            ? `Cost Price / COGS is dataset mein nahi mila, is liye margin invent nahi kiya. Revenue/velocity:\n\n${toMarkdownTable(['Item', 'Qty', 'Revenue'], velocity.topByRevenue.slice(0, 6).map((r) => [r.item, r.qty, formatPkr(r.revenue)]))}`
            : `Cost Price / COGS is not in this dataset, so margin was not invented. Revenue/velocity instead:\n\n${toMarkdownTable(['Item', 'Qty', 'Revenue'], velocity.topByRevenue.slice(0, 6).map((r) => [r.item, r.qty, formatPkr(r.revenue)]))}`,
        }
      }
      const byItem = new Map<string, { qty: number; margin: number; revenue: number }>()
      for (const t of state.posTransactions) {
        if (t.costPrice == null) continue
        const cur = byItem.get(t.item) ?? { qty: 0, margin: 0, revenue: 0 }
        cur.qty += t.qty
        cur.margin += t.lineTotal - t.costPrice * t.qty
        cur.revenue += t.lineTotal
        byItem.set(t.item, cur)
      }
      const rows = [...byItem.entries()]
        .map(([name, v]) => ({ name, ...v }))
        .sort((a, b) => b.margin - a.margin)
        .slice(0, 6)
      return {
        language,
        chart: { type: 'bar', title: 'Margin by item', data: rows.map((r) => ({ name: r.name, value: r.margin })) },
        content: isUr
          ? `Margin (sirf jahan Cost Price maujood hai):\n\n${toMarkdownTable(['Item', 'Qty', 'Margin', 'Revenue'], rows.map((r) => [r.name, r.qty, formatPkr(r.margin), formatPkr(r.revenue)]))}`
          : `Margin (only where Cost Price exists):\n\n${toMarkdownTable(['Item', 'Qty', 'Margin', 'Revenue'], rows.map((r) => [r.name, r.qty, formatPkr(r.margin), formatPkr(r.revenue)]))}`,
      }
    }
    case 'receipts': {
      const receipts = uniqueReceipts(state.posTransactions).slice(0, 10)
      return {
        language,
        content: isUr
          ? `Recent receipts:\n\n${toMarkdownTable(['Receipt', 'Customer', 'Payment', 'Bill'], receipts.map((r) => [r.receiptId, r.customerName, r.paymentMode, formatPkr(r.billTotal)]))}`
          : `Recent receipts:\n\n${toMarkdownTable(['Receipt', 'Customer', 'Payment', 'Bill'], receipts.map((r) => [r.receiptId, r.customerName, r.paymentMode, formatPkr(r.billTotal)]))}`,
      }
    }
    case 'help':
      return {
        language,
        content: capabilityHelp(isUr),
      }
    case 'overview':
    default: {
      const insights = agg.insights
        .slice(0, 3)
        .map((i) => `- **${i.title}:** ${i.body}`)
        .join('\n')
      return {
        language,
        chart: { type: 'bar', title: 'Revenue by product', data: agg.revenueByProduct.slice(0, 5) },
        content: isUr
          ? `Business snapshot (aapke sawal ke hisaab se best match):\n\n${toMarkdownTable(['Metric', 'Value'], [
              ['Total Revenue', formatPkr(kpis.totalRevenue)],
              ['Payments Received', formatPkr(kpis.paymentsReceived)],
              ['Outstanding', formatPkr(kpis.outstandingBalance)],
              ['Customers', kpis.totalCustomers],
              ['Active SKUs', kpis.activeSkus],
            ])}\n\n${insights}`
          : `Business snapshot (best match for your question):\n\n${toMarkdownTable(['Metric', 'Value'], [
              ['Total Revenue', formatPkr(kpis.totalRevenue)],
              ['Payments Received', formatPkr(kpis.paymentsReceived)],
              ['Outstanding', formatPkr(kpis.outstandingBalance)],
              ['Customers', kpis.totalCustomers],
              ['Active SKUs', kpis.activeSkus],
            ])}\n\n${insights}`,
      }
    }
  }

  // unreachable safety
  return {
    language,
    content: isUr ? 'Data se jawab generate nahi ho saka.' : 'Could not generate an answer from data.',
  }
}

/** Build a fact bank and answer with token overlap when intents are weak */
function ragFallback(question: string, state: AppDataState, language: Language): QueryResult | null {
  const kpis = computeKpis(state)
  const agg = computeAggregates(state)
  const facts: { text: string; chart?: ChatChartSpec }[] = []

  facts.push({
    text: `Total revenue is ${formatPkr(kpis.totalRevenue)}. Payments received ${formatPkr(kpis.paymentsReceived)}. Outstanding ${formatPkr(kpis.outstandingBalance)}. Customers ${kpis.totalCustomers}. SKUs ${kpis.activeSkus}.`,
  })
  for (const c of agg.topCustomers.slice(0, 5)) {
    facts.push({ text: `Customer ${c.name} in ${c.city ?? 'unknown'} has sales ${formatPkr(c.value)}.` })
  }
  for (const p of agg.revenueByProduct.slice(0, 6)) {
    facts.push({
      text: `Product ${p.name} revenue is ${formatPkr(p.value)}.`,
      chart: { type: 'bar', title: 'Products', data: agg.revenueByProduct.slice(0, 5) },
    })
  }
  for (const c of agg.revenueByCity) {
    facts.push({ text: `City ${c.name} revenue is ${formatPkr(c.value)}.` })
  }
  for (const p of agg.paymentMethods) {
    facts.push({ text: `Payment method ${p.name} totals ${formatPkr(p.value)}.` })
  }
  for (const c of state.customers) {
    facts.push({ text: `Customer ${c.name} phone number is ${c.phone} and lives in ${c.city}.` })
  }
  for (const p of productPool(state).slice(0, 12)) {
    const s = productStats(state, p)
    if (s.latestUnitPrice) {
      facts.push({
        text: `Product ${p} unit price is ${formatPkr(s.latestUnitPrice)} average ${formatPkr(s.avgUnitPrice)} qty ${s.qty} revenue ${formatPkr(s.revenue)}.`,
      })
    }
  }
  if (state.posTransactions.length) {
    const peak = computePeakHours(state.posTransactions)
    if (peak.peakHour) {
      facts.push({
        text: `Peak checkout hour is ${peak.peakHour.label} with ${peak.peakHour.receipts} receipts and average basket ${formatPkr(peak.peakHour.avgBasket)}.`,
      })
    }
    const pay = computePaymentMix(state.posTransactions)
    for (const c of pay.creditCustomers.slice(0, 5)) {
      facts.push({ text: `Udhaar customer ${c.name} owes about ${formatPkr(c.total)} across ${c.tickets} tickets.` })
    }
  }

  const qTokens = new Set(tokenize(question))
  const ranked = facts
    .map((f) => {
      const fTokens = tokenize(f.text)
      let score = 0
      for (const t of fTokens) if (qTokens.has(t)) score += 1
      return { ...f, score }
    })
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score)

  if (!ranked.length) return null

  const top = ranked.slice(0, 4)
  const isUr = language === 'UR'
  return {
    language,
    chart: top.find((t) => t.chart)?.chart,
    content: isUr
      ? `Maine aapke sawal ko data facts se match kiya:\n\n${top.map((t, i) => `${i + 1}. ${t.text}`).join('\n')}\n\n**Summary:** Yeh local intelligence hai — loaded datasets se inferred, bina paid API ke.`
      : `I matched your question to the most relevant facts in your data:\n\n${top.map((t, i) => `${i + 1}. ${t.text}`).join('\n')}\n\n**Summary:** This is local intelligence inferred from your loaded datasets — no paid API.`,
  }
}

export function answerQuery(question: string, state: AppDataState, preferred?: Language): QueryResult {
  const cleaned = question.replace(/^🎤\s*/, '').trim()
  const language = preferred ?? detectLanguage(cleaned)
  const q = cleaned.toLowerCase()
  const ex = extractEntities(cleaned, state)
  const intents = scoreIntents(q, ex, state)
  const best = intents[0]

  // Strong entity + attribute questions win early (Roman Urdu friendly)
  if (ex.customers[0] && asksPhone(q)) {
    return answerCustomerLookup(ex, state, language === 'UR', language, 'phone')
  }
  if (ex.products[0] && asksPrice(q)) {
    return answerProductLookup(ex, state, language === 'UR', language, 'price')
  }
  if (ex.products[0] && asksQty(q)) {
    return answerProductLookup(ex, state, language === 'UR', language, 'qty')
  }
  if (ex.customers[0] && ex.customers[0].score >= 0.9 && (best?.score ?? 0) < 8) {
    return answerCustomerLookup(ex, state, language === 'UR', language)
  }
  if (ex.products[0] && ex.products[0].score >= 0.9 && (best?.score ?? 0) < 8) {
    return answerProductLookup(ex, state, language === 'UR', language)
  }

  if (best && best.score >= 2.5) {
    const result = answerIntent(best.id, cleaned, state, ex, language)
    // If primary intent was weak overview but RAG has better specificity, blend
    if (best.score < 3.5 && best.id === 'overview') {
      const rag = ragFallback(cleaned, state, language)
      if (rag) return rag
    }
    return result
  }

  const rag = ragFallback(cleaned, state, language)
  if (rag) return rag

  const kpis = computeKpis(state)
  const isUr = language === 'UR'
  return {
    language,
    content: isUr
      ? `Main ne sawal samajhne ki koshish ki, lekin isay loaded business data se tightly match nahi kar saka.\n\nAap natural language mein poochh sakte ho — jaise customer name, product, city, outstanding, peak hours, ya comparison.\n\n**Current context:** Revenue ${formatPkr(kpis.totalRevenue)} · Outstanding ${formatPkr(kpis.outstandingBalance)} · Datasets ${state.datasets.length}.`
      : `I tried to interpret your question, but couldn't tightly ground it in the loaded business data.\n\nAsk in natural language about customers, products, cities, payments, outstanding, peak hours, cashiers, discounts, or comparisons — no need to use a preset prompt.\n\n**Current context:** Revenue ${formatPkr(kpis.totalRevenue)} · Outstanding ${formatPkr(kpis.outstandingBalance)} · Datasets ${state.datasets.length}.`,
  }
}

export function capabilityHelp(isUr: boolean) {
  return isUr
    ? `Main aapke **loaded Excel / POS data** se local intelligence ke through jawab deta hoon (bina paid API ke).\n\n**Examples jo main jawab de sakta hoon:**\n- **Ali ka number kia hai?** → customer phone\n- **Dalda ki unit price kia hai?** → latest / avg unit price\n- **Olpers kitni quantity biki?** → qty sold\n- **Ahmed Traders ka city / sales?** → customer profile\n- **Lahore vs Karachi revenue?** → comparison\n- **Outstanding / Udhaar kitna hai?**\n- **Peak hours / cashier throughput?**\n- **Discount leakage / data hygiene?**\n- **Agar 5% discount doon to sales volume?** → what-if + elasticity\n- **Top customers / slow movers / basket pairs?**\n\nEnglish ya Roman Urdu — natural language mein poochhein.`
    : `I answer from your **loaded Excel / POS data** with local intelligence (no paid API).\n\n**Example questions I can answer:**\n- **Ali ka number kia hai?** → customer phone\n- **Dalda ki unit price kia hai?** → latest / average unit price\n- **How many units of Olpers sold?** → quantity\n- **Ahmed Traders city / sales?** → customer profile\n- **Lahore vs Karachi revenue?** → comparison\n- **What's my outstanding / Udhaar?**\n- **Peak hours / cashier throughput?**\n- **Discount leakage / data hygiene?**\n- **If I give 5% discount, sales volume?** → what-if + elasticity\n- **Top customers / slow movers / basket pairs?**\n\nAsk in English or Roman Urdu — free-form is fine.`
}

export const quickPromptsEn = [
  'Ali ka number kia hai?',
  'Dalda ki unit price kia hai?',
  'Who are my strongest customers right now?',
  'Where is collection risk the highest?',
]

export const quickPromptsUr = [
  'Ali ka number kia hai?',
  'Dalda ki unit price kia hai?',
  'Sabse strong customers kaun hain?',
  'Outstanding / Udhaar kitna hai?',
]

export const quickPromptsPosEn = [
  'Dalda ki unit price kia hai?',
  'When is the checkout rush?',
  'How much Udhaar exposure do we have?',
  'If I give 5% discount, what happens to sales volume?',
]

export const quickPromptsPosUr = [
  'Dalda ki unit price kia hai?',
  'Checkout rush kab hai?',
  'Udhaar exposure kitna hai?',
  'Agar 5% discount doon to sales volume kya hoga?',
]
