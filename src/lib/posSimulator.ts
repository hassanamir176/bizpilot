import {
  groceryCities,
  groceryCustomerDirectory,
  groceryCustomers,
  groceryPaymentModes,
  grocerySampleItems,
  lookupGroceryContact,
} from '../data/seedData'
import type { Customer, DatasetMeta, Payment, PosConfig, PosTransaction } from '../types'

function rand<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export const groceryCashiers = ['T1-Ayesha', 'T2-Bilal', 'T3-Sana', 'T4-Imran', 'T5-Hassan']

/** Peak-biased hour weights (9–21): lunch + evening rush heavier */
const HOUR_WEIGHTS: { hour: number; w: number }[] = [
  { hour: 9, w: 1 },
  { hour: 10, w: 2 },
  { hour: 11, w: 3 },
  { hour: 12, w: 5 },
  { hour: 13, w: 6 },
  { hour: 14, w: 4 },
  { hour: 15, w: 3 },
  { hour: 16, w: 3 },
  { hour: 17, w: 5 },
  { hour: 18, w: 7 },
  { hour: 19, w: 8 },
  { hour: 20, w: 6 },
  { hour: 21, w: 3 },
]

function pickWeightedHour() {
  const total = HOUR_WEIGHTS.reduce((s, h) => s + h.w, 0)
  let r = Math.random() * total
  for (const h of HOUR_WEIGHTS) {
    r -= h.w
    if (r <= 0) return h.hour
  }
  return 18
}

export const defaultPosConfig: PosConfig = {
  shopName: 'Al-Madina Cash & Carry',
  posType: 'sqlite',
  syncIntervalSec: 4,
  liveFeed: false,
  mapping: {
    receiptId: 'Receipt ID',
    timestamp: 'Date / Timestamp',
    customer: 'Customer Name',
    item: 'Item Name / SKU',
    qty: 'Quantity',
    unitPrice: 'Unit Price',
    discount: 'Discount',
    billTotal: 'Bill Total',
    paymentMode: 'Payment Method',
    cashierId: 'Cashier / Terminal ID',
    city: 'City / Branch',
    costPrice: 'Cost Price',
  },
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function makeTimestamp(baseDayOffset = 0, live = false) {
  const d = new Date()
  if (live) return d.toISOString()
  d.setDate(d.getDate() - baseDayOffset)
  d.setHours(pickWeightedHour(), randInt(0, 59), randInt(0, 59), 0)
  return d.toISOString()
}

function findItem(name: string) {
  return grocerySampleItems.find((i) => i.item === name) ?? grocerySampleItems[0]
}

const STANDARD_FIELDS = [
  'receiptId',
  'timestamp',
  'item',
  'qty',
  'unitPrice',
  'discount',
  'billTotal',
  'paymentMode',
  'customerName',
  'cashierId',
  'city',
  'costPrice',
] as const

function pickCustomer(paymentMode: string) {
  const named = groceryCustomers.filter((c) => c !== 'Walk-in Customer')
  if (Math.random() < 0.18) return 'Ali Kiryana'
  if (paymentMode.toLowerCase() === 'udhaar') return rand(named)
  // ~45% walk-in for cash-and-carry realism
  if (Math.random() < 0.45) return 'Walk-in Customer'
  return rand(named)
}

/** Build one multi-line receipt with shared bill header fields + COGS on every line */
export function createPosReceipt(opts?: {
  live?: boolean
  dayOffset?: number
  injectHygieneIssue?: boolean
  forceCustomer?: string
  forceCity?: string
  forceItems?: string[]
}): PosTransaction[] {
  const live = opts?.live ?? false
  const lineCount = opts?.forceItems?.length ?? randInt(1, 4)
  const paymentMode = rand(groceryPaymentModes)
  const city = opts?.forceCity ?? rand(groceryCities)
  const cashierId = rand(groceryCashiers)
  const customerName = opts?.forceCustomer ?? pickCustomer(paymentMode)
  const receiptId = `R-${randInt(10000, 99999)}`
  const timestamp = makeTimestamp(opts?.dayOffset ?? randInt(0, 29), live)

  const catalog = [...grocerySampleItems].sort(() => Math.random() - 0.5)
  const products = opts?.forceItems
    ? opts.forceItems.map((n) => findItem(n))
    : catalog.slice(0, lineCount)

  const lines: Omit<PosTransaction, 'billTotal'>[] = []
  for (const product of products) {
    let qty = product.item.includes('Loose') ? randInt(2, 10) : randInt(1, 4)
    const unitPrice = product.sellingPrice
    const costPrice = product.costPrice
    let discount = 0
    if (Math.random() < 0.3) {
      discount = round2(unitPrice * qty * (randInt(2, 12) / 100))
    }
    // occasional unusual discount for leakage demo
    if (opts?.injectHygieneIssue && Math.random() < 0.08) {
      discount = round2(unitPrice * qty * (randInt(22, 40) / 100))
    }

    let item = product.item
    if (opts?.injectHygieneIssue && Math.random() < 0.08) {
      const issue = randInt(0, 2)
      if (issue === 0) item = ''
      if (issue === 1) qty = 0
    }

    const lineTotal = round2(Math.max(0, qty * unitPrice - discount))
    lines.push({
      id: `POS-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      receiptId,
      timestamp,
      item,
      qty,
      unitPrice,
      discount,
      lineTotal,
      paymentMode,
      customerName,
      cashierId,
      city,
      costPrice,
      live,
      presentFields: [...STANDARD_FIELDS],
    })
  }

  const billTotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0))
  const mismatch = opts?.injectHygieneIssue && Math.random() < 0.1
  return lines.map((l, i) => ({
    ...l,
    billTotal: mismatch && i === 0 ? round2(billTotal + randInt(40, 180)) : billTotal,
  }))
}

export function createPosTransaction(live = false): PosTransaction {
  return createPosReceipt({ live })[0]
}

export function createPosTransactionsBatch(live = false): PosTransaction[] {
  return createPosReceipt({ live })
}

function curatedDemoReceipts(): PosTransaction[] {
  const out: PosTransaction[] = []

  // Flagship Lahore — Ali Kiryana stocking oil + staples (clear COGS)
  const aliStamp = makeTimestamp(2)
  const aliRid = 'R-ALI9001'
  const aliLines = [
    { item: 'Dalda Cooking Oil 5L', qty: 4 },
    { item: 'Loose Sugar (kg)', qty: 10 },
    { item: 'National Salt 800g', qty: 6 },
    { item: 'Tapal Danedar 950g', qty: 2 },
  ].map((row, idx) => {
    const p = findItem(row.item)
    const discount = idx === 0 ? 100 : 0
    const lineTotal = round2(row.qty * p.sellingPrice - discount)
    return {
      id: `POS-ali-${idx}`,
      receiptId: aliRid,
      timestamp: aliStamp,
      item: p.item,
      qty: row.qty,
      unitPrice: p.sellingPrice,
      discount,
      lineTotal,
      billTotal: 0,
      paymentMode: 'Cash',
      customerName: 'Ali Kiryana',
      cashierId: 'T1-Ayesha',
      city: 'Lahore',
      costPrice: p.costPrice,
      presentFields: [...STANDARD_FIELDS],
    } satisfies Omit<PosTransaction, 'billTotal'> & { billTotal: number }
  })
  const aliBill = round2(aliLines.reduce((s, l) => s + l.lineTotal, 0))
  out.push(...aliLines.map((l) => ({ ...l, billTotal: aliBill })))

  // Classic basket pair: oil + sugar
  const pairStamp = makeTimestamp(5)
  const pairRid = 'R-PAIR440'
  const oil = findItem('Dalda Cooking Oil 5L')
  const sugar = findItem('Loose Sugar (kg)')
  const pair = [
    {
      id: 'POS-pair-oil',
      receiptId: pairRid,
      timestamp: pairStamp,
      item: oil.item,
      qty: 2,
      unitPrice: oil.sellingPrice,
      discount: 80,
      lineTotal: round2(2 * oil.sellingPrice - 80),
      billTotal: 0,
      paymentMode: 'Cash',
      customerName: 'Walk-in Customer',
      cashierId: 'T2-Bilal',
      city: 'Lahore',
      costPrice: oil.costPrice,
      presentFields: [...STANDARD_FIELDS],
    },
    {
      id: 'POS-pair-sugar',
      receiptId: pairRid,
      timestamp: pairStamp,
      item: sugar.item,
      qty: 8,
      unitPrice: sugar.sellingPrice,
      discount: 0,
      lineTotal: round2(8 * sugar.sellingPrice),
      billTotal: 0,
      paymentMode: 'Cash',
      customerName: 'Walk-in Customer',
      cashierId: 'T2-Bilal',
      city: 'Lahore',
      costPrice: sugar.costPrice,
      presentFields: [...STANDARD_FIELDS],
    },
  ]
  const pairBill = round2(pair.reduce((s, l) => s + l.lineTotal, 0))
  out.push(...pair.map((l) => ({ ...l, billTotal: pairBill })))

  // Milk + tea pairs across branches
  for (let i = 0; i < 5; i++) {
    const ts = makeTimestamp(randInt(1, 20))
    const rid = `R-TEA${800 + i}`
    const milk = findItem('Olpers Milk 1L')
    const tea = findItem('Tapal Danedar 950g')
    const city = i % 2 === 0 ? 'Lahore' : i === 1 ? 'Karachi' : 'Islamabad'
    const customer = i === 0 ? 'Ali Kiryana' : rand(groceryCustomers)
    const milkLine = {
      id: `POS-tea-${i}-m`,
      receiptId: rid,
      timestamp: ts,
      item: milk.item,
      qty: 3,
      unitPrice: milk.sellingPrice,
      discount: 0,
      lineTotal: round2(3 * milk.sellingPrice),
      billTotal: 0,
      paymentMode: rand(['Cash', 'Bank Transfer', 'Cash']),
      customerName: customer,
      cashierId: rand(groceryCashiers),
      city,
      costPrice: milk.costPrice,
      presentFields: [...STANDARD_FIELDS],
    }
    const teaLine = {
      ...milkLine,
      id: `POS-tea-${i}-t`,
      item: tea.item,
      qty: 1,
      unitPrice: tea.sellingPrice,
      discount: 30,
      lineTotal: round2(tea.sellingPrice - 30),
      costPrice: tea.costPrice,
    }
    const bill = round2(milkLine.lineTotal + teaLine.lineTotal)
    out.push({ ...milkLine, billTotal: bill }, { ...teaLine, billTotal: bill })
  }

  // Udhaar / credit exposure for collection demos
  const udhaarStamp = makeTimestamp(8)
  const udhaarRid = 'R-UDH220'
  const basmati = findItem('Super Kernel Basmati 5kg')
  const oil2 = findItem('Sufi Cooking Oil 5L')
  const udhaarLines = [
    {
      id: 'POS-udh-1',
      receiptId: udhaarRid,
      timestamp: udhaarStamp,
      item: basmati.item,
      qty: 6,
      unitPrice: basmati.sellingPrice,
      discount: 0,
      lineTotal: round2(6 * basmati.sellingPrice),
      billTotal: 0,
      paymentMode: 'Udhaar',
      customerName: 'Bismillah Store',
      cashierId: 'T3-Sana',
      city: 'Lahore',
      costPrice: basmati.costPrice,
      presentFields: [...STANDARD_FIELDS],
    },
    {
      id: 'POS-udh-2',
      receiptId: udhaarRid,
      timestamp: udhaarStamp,
      item: oil2.item,
      qty: 3,
      unitPrice: oil2.sellingPrice,
      discount: 150,
      lineTotal: round2(3 * oil2.sellingPrice - 150),
      billTotal: 0,
      paymentMode: 'Udhaar',
      customerName: 'Bismillah Store',
      cashierId: 'T3-Sana',
      city: 'Lahore',
      costPrice: oil2.costPrice,
      presentFields: [...STANDARD_FIELDS],
    },
  ]
  const udhaarBill = round2(udhaarLines.reduce((s, l) => s + l.lineTotal, 0))
  out.push(...udhaarLines.map((l) => ({ ...l, billTotal: udhaarBill })))

  // Karachi & Islamabad branch volume
  out.push(
    ...createPosReceipt({
      dayOffset: 3,
      forceCity: 'Karachi',
      forceCustomer: 'Al-Noor Kiryana',
      forceItems: ['Falak Basmati 5kg', 'Mezan Canola Oil 5L', 'Surf Excel 1kg'],
    }),
  )
  out.push(
    ...createPosReceipt({
      dayOffset: 6,
      forceCity: 'Islamabad',
      forceCustomer: 'Safa Mini Mart',
      forceItems: ['Nestle Everyday 400g', 'Colgate MaxFresh 150g', 'Lifebuoy Soap 3-Pack'],
    }),
  )

  return out
}

function paymentsFromPos(txns: PosTransaction[]): Payment[] {
  const byReceipt = new Map<string, { customer: string; mode: string; total: number; date: string }>()
  for (const t of txns) {
    const cur = byReceipt.get(t.receiptId)
    if (!cur) {
      byReceipt.set(t.receiptId, {
        customer: t.customerName,
        mode: t.paymentMode,
        total: t.billTotal || t.lineTotal,
        date: t.timestamp.slice(0, 10),
      })
    }
  }
  const payments: Payment[] = []
  let i = 0
  for (const [rid, r] of byReceipt) {
    i += 1
    const isUdhaar = r.mode.toLowerCase().includes('udhaar') || r.mode.toLowerCase().includes('credit')
    if (isUdhaar) {
      // Partial collection on some credit tickets
      const collected = Math.random() < 0.35 ? round2(r.total * 0.4) : 0
      if (collected > 0) {
        payments.push({
          id: `GP-${i}`,
          customerId: `G-${r.customer}`,
          customerName: r.customer,
          amount: collected,
          method: 'Cash',
          date: r.date,
          status: 'partial',
        })
      } else {
        payments.push({
          id: `GP-${i}`,
          customerId: `G-${r.customer}`,
          customerName: r.customer,
          amount: 0,
          method: 'Udhaar',
          date: r.date,
          status: 'pending',
        })
      }
    } else if (r.customer !== 'Walk-in Customer' && Math.random() < 0.55) {
      payments.push({
        id: `GP-${i}`,
        customerId: `G-${r.customer}`,
        customerName: r.customer,
        amount: r.total,
        method: r.mode,
        date: r.date,
        status: 'received',
      })
    }
    void rid
  }
  return payments
}

export function buildGroceryCustomers(): Customer[] {
  return groceryCustomerDirectory
    .filter((c) => c.name !== 'Walk-in Customer')
    .map((c, i) => ({
      id: `G${String(i + 1).padStart(3, '0')}`,
      name: c.name,
      city: c.city,
      phone: c.phone,
      email: `${c.name.toLowerCase().replace(/\s+/g, '.')}@demo.pk`,
    }))
}

export function buildGrocerySampleDataset(receiptCount = 55): {
  transactions: PosTransaction[]
  dataset: DatasetMeta
  payments: Payment[]
  customers: Customer[]
} {
  const transactions: PosTransaction[] = [...curatedDemoReceipts()]

  // Spread ~55 random receipts across last 30 days for MTD/QTD/YTD P&L demos
  for (let i = 0; i < receiptCount; i++) {
    transactions.push(
      ...createPosReceipt({
        dayOffset: randInt(0, 29),
        injectHygieneIssue: i % 12 === 0,
      }),
    )
  }

  // Guarantee every catalog SKU appears at least once with COGS (P&L / velocity completeness)
  for (const product of grocerySampleItems) {
    const has = transactions.some((t) => t.item === product.item)
    if (!has) {
      transactions.push(
        ...createPosReceipt({
          dayOffset: randInt(0, 14),
          forceItems: [product.item],
          forceCity: 'Lahore',
        }),
      )
    }
  }

  const customers = buildGroceryCustomers()
  // Ensure Ali contact is always present with phone for chat demos
  if (!customers.some((c) => c.name === 'Ali Kiryana')) {
    const ali = lookupGroceryContact('Ali Kiryana')
    if (ali) {
      customers.push({
        id: 'G-ALI',
        name: ali.name,
        city: ali.city,
        phone: ali.phone,
      })
    }
  }

  const payments = paymentsFromPos(transactions)

  return {
    transactions,
    payments,
    customers,
    dataset: {
      id: 'ds-grocery-pos',
      name: 'Al-Madina Grocery POS',
      kind: 'pos',
      rows: transactions.length,
      sheets: ['POS Lines', 'Receipts', 'COGS'],
      loadedAt: new Date().toISOString(),
      description:
        'Al-Madina Cash & Carry demo POS — full Cost Price (COGS) on every SKU, 30-day branch mix, Ali Kiryana contact',
    },
  }
}

export function posTypeLabel(type: PosConfig['posType']) {
  switch (type) {
    case 'sqlite':
      return 'Local Windows POS / SQLite'
    case 'folder':
      return 'Auto-Export Folder (.xlsx/.csv)'
    case 'cloud':
      return 'Cloud POS Sync'
  }
}

/** Sensible Al-Madina P&L accruals for client demos */
export const AL_MADINA_PNL_DEFAULTS = {
  companyName: 'Al-Madina Cash & Carry',
  taxRatePct: 29,
  monthlyDepreciation: 18500,
  periodFinanceCosts: 6200,
  periodAccruedOpex: 24500,
  periodPrepaidDeferral: 3500,
  salesTaxRatePct: 0,
  notes: 'Demo profile: IFRS for SMEs · Weighted Average inventory · Al-Madina Lahore flagship + Karachi / Islamabad branches.',
}
