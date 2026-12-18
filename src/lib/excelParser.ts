import * as XLSX from 'xlsx'
import type { Customer, DatasetMeta, Payment, PosTransaction, Sale } from '../types'

export interface ParsedWorkbook {
  customers: Customer[]
  payments: Payment[]
  sales: Sale[]
  posTransactions: PosTransaction[]
  datasets: DatasetMeta[]
  rawSheets: Record<string, Record<string, unknown>[]>
}

function normalizeKey(key: string) {
  return key.toLowerCase().replace(/[\s_\-./]+/g, '')
}

function pick(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row)
  for (const candidate of candidates) {
    const target = normalizeKey(candidate)
    const found = entries.find(([k]) => normalizeKey(k) === target)
    if (found && found[1] != null && found[1] !== '') return found[1]
  }
  for (const candidate of candidates) {
    const target = normalizeKey(candidate)
    const found = entries.find(([k]) => normalizeKey(k).includes(target) || target.includes(normalizeKey(k)))
    if (found && found[1] != null && found[1] !== '') return found[1]
  }
  return undefined
}

function asString(v: unknown, fallback = '') {
  if (v == null) return fallback
  return String(v).trim()
}

function asNumber(v: unknown, fallback = 0) {
  if (typeof v === 'number' && !Number.isNaN(v)) return v
  const n = Number(String(v ?? '').replace(/[,₨$PKR\s]/gi, ''))
  return Number.isFinite(n) ? n : fallback
}

function rowKeys(rows: Record<string, unknown>[]) {
  if (!rows.length) return ''
  return Object.keys(rows[0]).map(normalizeKey).join('|')
}

function looksLikePos(sheetName: string, rows: Record<string, unknown>[]) {
  const name = sheetName.toLowerCase()
  const keys = rowKeys(rows)
  if (name.includes('pos') || name.includes('ticket') || name.includes('grocery')) return true
  const hasReceipt = keys.includes('receipt') || keys.includes('receiptid') || keys.includes('billno')
  const hasItem = keys.includes('item') || keys.includes('sku') || keys.includes('product')
  const hasQty = keys.includes('qty') || keys.includes('quantity')
  const hasCashier = keys.includes('cashier') || keys.includes('terminal') || keys.includes('counter')
  return hasReceipt && hasItem && hasQty && (hasCashier || keys.includes('discount') || keys.includes('billtotal'))
}

function detectKind(
  sheetName: string,
  rows: Record<string, unknown>[],
): 'customers' | 'payments' | 'sales' | 'pos' | 'generic' {
  if (looksLikePos(sheetName, rows)) return 'pos'
  const name = sheetName.toLowerCase()
  if (name.includes('customer') || name.includes('client')) return 'customers'
  if (name.includes('payment') || name.includes('collection')) return 'payments'
  if (name.includes('sale') || name.includes('order') || name.includes('invoice') || name.includes('product')) return 'sales'

  if (!rows.length) return 'generic'
  const keys = rowKeys(rows)
  if (keys.includes('phone') || keys.includes('email')) {
    if (keys.includes('amount') || keys.includes('method')) return 'payments'
    if (keys.includes('product') || keys.includes('qty') || keys.includes('quantity')) return 'sales'
    return 'customers'
  }
  if (keys.includes('amount') && (keys.includes('method') || keys.includes('status'))) return 'payments'
  if (keys.includes('product') || keys.includes('item') || keys.includes('total')) return 'sales'
  return 'generic'
}

function mapCustomers(rows: Record<string, unknown>[], filePrefix: string): Customer[] {
  return rows.map((row, i) => ({
    id: asString(pick(row, ['id', 'customerId', 'customer_id', 'code']), `${filePrefix}-C${i + 1}`),
    name: asString(pick(row, ['name', 'customer', 'customerName', 'client']), `Customer ${i + 1}`),
    city: asString(pick(row, ['city', 'branch', 'location', 'region']), 'Unknown'),
    phone: asString(pick(row, ['phone', 'mobile', 'contact', 'contactNumber', 'phoneNumber']), '—'),
    email: asString(pick(row, ['email', 'mail']), undefined as unknown as string) || undefined,
  }))
}

function mapPayments(rows: Record<string, unknown>[], filePrefix: string): Payment[] {
  return rows.map((row, i) => {
    const amount = asNumber(pick(row, ['amount', 'paid', 'payment', 'value', 'total']))
    const statusRaw = asString(pick(row, ['status']), amount > 0 ? 'received' : 'pending').toLowerCase()
    const status: Payment['status'] =
      statusRaw.includes('pend') || statusRaw.includes('udhaar')
        ? 'pending'
        : statusRaw.includes('partial')
          ? 'partial'
          : 'received'
    return {
      id: asString(pick(row, ['id', 'paymentId']), `${filePrefix}-P${i + 1}`),
      customerId: asString(pick(row, ['customerId', 'customer_id', 'code']), `${filePrefix}-CX`),
      customerName: asString(pick(row, ['customerName', 'customer', 'name', 'client']), 'Unknown'),
      amount,
      method: asString(pick(row, ['method', 'paymentMethod', 'mode', 'paymentMode']), 'Cash'),
      date: asString(pick(row, ['date', 'paymentDate', 'createdAt']), new Date().toISOString().slice(0, 10)),
      status,
    }
  })
}

function mapSales(rows: Record<string, unknown>[], filePrefix: string): Sale[] {
  return rows.map((row, i) => {
    const quantity = asNumber(pick(row, ['quantity', 'qty', 'qtyWeight', 'weight']), 1)
    const unitPrice = asNumber(pick(row, ['unitPrice', 'price', 'sellingPrice', 'rate']))
    const total = asNumber(pick(row, ['total', 'amount', 'revenue', 'sales', 'lineTotal']), quantity * unitPrice)
    return {
      id: asString(pick(row, ['id', 'saleId', 'invoice']), `${filePrefix}-S${i + 1}`),
      customerId: asString(pick(row, ['customerId', 'customer_id']), `${filePrefix}-CX`),
      customerName: asString(pick(row, ['customerName', 'customer', 'name', 'client']), 'Unknown'),
      product: asString(pick(row, ['product', 'item', 'sku', 'productName']), `Product ${i + 1}`),
      quantity,
      unitPrice: unitPrice || (quantity ? total / quantity : 0),
      total,
      city: asString(pick(row, ['city', 'branch', 'store', 'location']), 'Unknown'),
      date: asString(pick(row, ['date', 'saleDate', 'createdAt']), new Date().toISOString().slice(0, 10)),
      paymentMethod:
        asString(pick(row, ['paymentMethod', 'method', 'paymentMode', 'mode']), undefined as unknown as string) ||
        undefined,
    }
  })
}

function excelDateToIso(v: unknown): string {
  if (v == null || v === '') return new Date().toISOString()
  if (typeof v === 'number') {
    // Excel serial date
    const epoch = Date.UTC(1899, 11, 30)
    return new Date(epoch + v * 86400000).toISOString()
  }
  const s = String(v).trim()
  const parsed = Date.parse(s)
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString()
  return new Date().toISOString()
}

function mapPosLines(rows: Record<string, unknown>[], filePrefix: string): PosTransaction[] {
  const keys = rowKeys(rows)
  const has = (frag: string) => keys.includes(frag)

  return rows.map((row, i) => {
    const qty = asNumber(pick(row, ['quantity', 'qty', 'qtyWeight', 'weight']), 0)
    const unitPrice = asNumber(pick(row, ['unitPrice', 'unitprice', 'price', 'sellingPrice', 'rate', 'mrp']))
    const discountRaw = pick(row, ['discount', 'discountAmount', 'lineDiscount', 'disc'])
    const discountPresent = discountRaw != null && discountRaw !== ''
    const discount = discountPresent ? asNumber(discountRaw) : 0
    const lineTotal = asNumber(
      pick(row, ['lineTotal', 'linetotal', 'amount', 'total', 'netAmount', 'revenue']),
      Math.max(0, qty * unitPrice - discount),
    )
    const billTotal = asNumber(pick(row, ['billTotal', 'billtotal', 'receiptTotal', 'grandTotal', 'invoiceTotal']), lineTotal)
    const costRaw = pick(row, ['costPrice', 'cost', 'purchasePrice', 'cogs'])
    const costPresent = costRaw != null && costRaw !== ''

    const presentFields: string[] = []
    if (pick(row, ['receiptId', 'receipt', 'billNo', 'invoice', 'ticketId'])) presentFields.push('receiptId')
    if (pick(row, ['timestamp', 'date', 'datetime', 'createdAt', 'saleDate', 'time'])) presentFields.push('timestamp')
    if (pick(row, ['item', 'itemName', 'sku', 'product', 'productName'])) presentFields.push('item')
    if (has('qty') || has('quantity')) presentFields.push('qty')
    if (unitPrice > 0 || has('unitprice') || has('price')) presentFields.push('unitPrice')
    if (discountPresent) presentFields.push('discount')
    if (pick(row, ['billTotal', 'billtotal', 'receiptTotal', 'grandTotal'])) presentFields.push('billTotal')
    if (pick(row, ['paymentMethod', 'paymentMode', 'method', 'mode', 'payType'])) presentFields.push('paymentMode')
    if (pick(row, ['customerName', 'customer', 'client', 'name'])) presentFields.push('customerName')
    if (pick(row, ['cashierId', 'cashier', 'terminal', 'terminalId', 'counter', 'counterId'])) presentFields.push('cashierId')
    if (pick(row, ['city', 'branch', 'store', 'location'])) presentFields.push('city')
    if (costPresent) presentFields.push('costPrice')

    return {
      id: asString(pick(row, ['id', 'lineId']), `${filePrefix}-POS${i + 1}`),
      receiptId: asString(pick(row, ['receiptId', 'receipt', 'billNo', 'invoice', 'ticketId']), `${filePrefix}-R${i + 1}`),
      timestamp: excelDateToIso(pick(row, ['timestamp', 'date', 'datetime', 'createdAt', 'saleDate', 'time'])),
      item: asString(pick(row, ['item', 'itemName', 'sku', 'product', 'productName']), ''),
      qty,
      unitPrice,
      discount,
      lineTotal,
      billTotal,
      paymentMode: asString(pick(row, ['paymentMethod', 'paymentMode', 'method', 'mode', 'payType']), 'Unknown'),
      customerName: asString(pick(row, ['customerName', 'customer', 'client', 'name']), 'Unknown'),
      cashierId: asString(pick(row, ['cashierId', 'cashier', 'terminal', 'terminalId', 'counter', 'counterId']), 'Unknown'),
      city: asString(pick(row, ['city', 'branch', 'store', 'location']), 'Unknown'),
      costPrice: costPresent ? asNumber(costRaw) : undefined,
      presentFields,
    }
  })
}

export async function parseExcelFiles(files: FileList | File[]): Promise<ParsedWorkbook> {
  const fileArr = Array.from(files)
  const customers: Customer[] = []
  const payments: Payment[] = []
  const sales: Sale[] = []
  const posTransactions: PosTransaction[] = []
  const datasets: DatasetMeta[] = []
  const rawSheets: Record<string, Record<string, unknown>[]> = {}

  for (const file of fileArr) {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array' })
    const sheetNames: string[] = []
    let totalRows = 0
    const prefix = file.name.replace(/\.[^.]+$/, '').slice(0, 12)
    let parsedAsPos = false

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName]
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
      sheetNames.push(sheetName)
      totalRows += rows.length
      rawSheets[`${file.name}::${sheetName}`] = rows

      const kind = detectKind(`${file.name} ${sheetName}`, rows)
      if (kind === 'pos') {
        posTransactions.push(...mapPosLines(rows, prefix))
        parsedAsPos = true
      } else if (kind === 'customers') customers.push(...mapCustomers(rows, prefix))
      else if (kind === 'payments') payments.push(...mapPayments(rows, prefix))
      else if (kind === 'sales') sales.push(...mapSales(rows, prefix))
      else {
        const keys = rowKeys(rows)
        if (looksLikePos(sheetName, rows)) {
          posTransactions.push(...mapPosLines(rows, prefix))
          parsedAsPos = true
        } else if (keys.includes('amount') || keys.includes('total') || keys.includes('price')) {
          sales.push(...mapSales(rows, prefix))
        } else if (keys.includes('phone') || keys.includes('city')) {
          customers.push(...mapCustomers(rows, prefix))
        } else {
          sales.push(...mapSales(rows, prefix))
        }
      }
    }

    datasets.push({
      id: `upload-${file.name}-${Date.now()}`,
      name: file.name,
      kind: parsedAsPos ? 'pos' : 'upload',
      rows: totalRows,
      sheets: sheetNames,
      loadedAt: new Date().toISOString(),
      description: parsedAsPos
        ? `POS upload · standard retail fields mapped`
        : `Uploaded workbook · ${sheetNames.length} sheet(s)`,
    })
  }

  return { customers, payments, sales, posTransactions, datasets, rawSheets }
}
