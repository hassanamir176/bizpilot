import type { Customer, Payment, Sale, DatasetMeta } from '../types'

export const seedCustomers: Customer[] = [
  { id: 'C001', name: 'Ahmed Traders', city: 'Lahore', phone: '0300-1112233', email: 'ahmed@traders.pk' },
  { id: 'C002', name: 'Karachi Supplies Co', city: 'Karachi', phone: '0321-4455667', email: 'orders@ksc.pk' },
  { id: 'C003', name: 'Islamabad Tech Hub', city: 'Islamabad', phone: '0333-9988776', email: 'info@itech.pk' },
  { id: 'C004', name: 'Punjab Wholesale', city: 'Lahore', phone: '0345-1122334', email: 'sales@punjabw.pk' },
  { id: 'C005', name: 'Sindh Distributors', city: 'Karachi', phone: '0312-5566778', email: 'contact@sindhd.pk' },
  { id: 'C006', name: 'Ali Traders', city: 'Lahore', phone: '0301-7788990', email: 'ali@traders.pk' },
]

export const seedPayments: Payment[] = [
  { id: 'P001', customerId: 'C001', customerName: 'Ahmed Traders', amount: 12000, method: 'Bank Transfer', date: '2026-11-01', status: 'received' },
  { id: 'P002', customerId: 'C002', customerName: 'Karachi Supplies Co', amount: 8000, method: 'Cash', date: '2026-11-03', status: 'received' },
  { id: 'P003', customerId: 'C004', customerName: 'Punjab Wholesale', amount: 7000, method: 'Cheque', date: '2026-11-05', status: 'received' },
  { id: 'P004', customerId: 'C005', customerName: 'Sindh Distributors', amount: 5000, method: 'Bank Transfer', date: '2026-11-08', status: 'received' },
  { id: 'P005', customerId: 'C003', customerName: 'Islamabad Tech Hub', amount: 0, method: 'Udhaar', date: '2026-11-10', status: 'pending' },
  { id: 'P006', customerId: 'C006', customerName: 'Ali Traders', amount: 4500, method: 'Cash', date: '2026-11-12', status: 'received' },
]

export const seedSales: Sale[] = [
  { id: 'S001', customerId: 'C001', customerName: 'Ahmed Traders', product: 'Widget A', quantity: 20, unitPrice: 1000, total: 20000, city: 'Lahore', date: '2026-10-28', paymentMethod: 'Bank Transfer' },
  { id: 'S002', customerId: 'C002', customerName: 'Karachi Supplies Co', product: 'Widget A', quantity: 15, unitPrice: 1000, total: 15000, city: 'Karachi', date: '2026-10-29', paymentMethod: 'Cash' },
  { id: 'S003', customerId: 'C004', customerName: 'Punjab Wholesale', product: 'Widget C', quantity: 10, unitPrice: 950, total: 9500, city: 'Lahore', date: '2026-11-01', paymentMethod: 'Cheque' },
  { id: 'S004', customerId: 'C005', customerName: 'Sindh Distributors', product: 'Widget C', quantity: 7, unitPrice: 1000, total: 7000, city: 'Karachi', date: '2026-11-02', paymentMethod: 'Bank Transfer' },
  { id: 'S005', customerId: 'C003', customerName: 'Islamabad Tech Hub', product: 'Widget B', quantity: 5, unitPrice: 1200, total: 6000, city: 'Islamabad', date: '2026-11-04', paymentMethod: 'Udhaar' },
  { id: 'S006', customerId: 'C002', customerName: 'Karachi Supplies Co', product: 'Widget B', quantity: 5, unitPrice: 1100, total: 5500, city: 'Karachi', date: '2026-11-06', paymentMethod: 'Cash' },
  { id: 'S007', customerId: 'C006', customerName: 'Ali Traders', product: 'Widget A', quantity: 8, unitPrice: 1000, total: 8000, city: 'Lahore', date: '2026-11-11', paymentMethod: 'Cash' },
]

/** Baseline KPIs: Revenue 63k, Payments 32k, Outstanding 31k, Customers 5 */
export const seedDatasets: DatasetMeta[] = [
  {
    id: 'ds-customers',
    name: 'customers.xlsx',
    kind: 'seed',
    rows: seedCustomers.length,
    sheets: ['Customers'],
    loadedAt: new Date().toISOString(),
    description: 'Customer master with city & contact',
  },
  {
    id: 'ds-payments',
    name: 'payments.xlsx',
    kind: 'seed',
    rows: seedPayments.length,
    sheets: ['Payments'],
    loadedAt: new Date().toISOString(),
    description: 'Payment receipts and methods',
  },
  {
    id: 'ds-sales',
    name: 'sales.xlsx',
    kind: 'seed',
    rows: seedSales.length,
    sheets: ['Sales'],
    loadedAt: new Date().toISOString(),
    description: 'Sales orders by product & city',
  },
]

/**
 * Al-Madina Cash & Carry demo catalog — every SKU has realistic PKR cost (COGS)
 * and shelf selling price so P&L gross margin is demo-ready.
 */
export const grocerySampleItems = [
  { item: 'Dalda Cooking Oil 5L', costPrice: 2280, sellingPrice: 2750, category: 'Oils' },
  { item: 'Sufi Cooking Oil 5L', costPrice: 2150, sellingPrice: 2590, category: 'Oils' },
  { item: 'Tapal Danedar 950g', costPrice: 1020, sellingPrice: 1290, category: 'Tea' },
  { item: 'Lipton Yellow Label 475g', costPrice: 680, sellingPrice: 850, category: 'Tea' },
  { item: 'Olpers Milk 1L', costPrice: 295, sellingPrice: 355, category: 'Dairy' },
  { item: 'Nestle Milkpak 1L', costPrice: 300, sellingPrice: 360, category: 'Dairy' },
  { item: 'Super Kernel Basmati 5kg', costPrice: 1520, sellingPrice: 1920, category: 'Staples' },
  { item: 'Falak Basmati 5kg', costPrice: 1380, sellingPrice: 1750, category: 'Staples' },
  { item: 'Loose Sugar (kg)', costPrice: 148, sellingPrice: 185, category: 'Staples' },
  { item: 'National Salt 800g', costPrice: 58, sellingPrice: 90, category: 'Staples' },
  { item: 'Shan Biryani Masala', costPrice: 95, sellingPrice: 140, category: 'Spices' },
  { item: 'National Ketchup 1kg', costPrice: 310, sellingPrice: 420, category: 'Sauces' },
  { item: 'Lifebuoy Soap 3-Pack', costPrice: 225, sellingPrice: 295, category: 'Personal Care' },
  { item: 'Safeguard Soap 3-Pack', costPrice: 240, sellingPrice: 310, category: 'Personal Care' },
  { item: 'Nestle Everyday 400g', costPrice: 545, sellingPrice: 680, category: 'Dairy' },
  { item: 'Lux Soap 3-Pack', costPrice: 230, sellingPrice: 300, category: 'Personal Care' },
  { item: 'Surf Excel 1kg', costPrice: 520, sellingPrice: 680, category: 'Household' },
  { item: 'Ariel 1kg', costPrice: 540, sellingPrice: 710, category: 'Household' },
  { item: 'Mezan Canola Oil 5L', costPrice: 2050, sellingPrice: 2480, category: 'Oils' },
  { item: 'Colgate MaxFresh 150g', costPrice: 210, sellingPrice: 290, category: 'Personal Care' },
]

export const groceryPaymentModes = ['Cash', 'Bank Transfer', 'Cheque', 'Udhaar']
/** Branch mix: Lahore is Al-Madina flagship (heavier volume in simulator) */
export const groceryCities = ['Lahore', 'Lahore', 'Lahore', 'Karachi', 'Islamabad']

/** Grocery sample contacts — phones so chat can answer “Ali ka number kia hai?” etc. */
export const groceryCustomerDirectory: { name: string; phone: string; city: string }[] = [
  { name: 'Walk-in Customer', phone: '—', city: 'Lahore' },
  { name: 'Bismillah Store', phone: '0300-2244668', city: 'Lahore' },
  { name: 'Al-Noor Kiryana', phone: '0321-7788001', city: 'Karachi' },
  { name: 'City Mart', phone: '0333-1122445', city: 'Islamabad' },
  { name: 'Family General Store', phone: '0345-6677889', city: 'Lahore' },
  { name: 'Madina Traders', phone: '0312-9900112', city: 'Karachi' },
  { name: 'Ali Kiryana', phone: '0302-5588147', city: 'Lahore' },
  { name: 'Ali Traders', phone: '0301-7788990', city: 'Lahore' },
  { name: 'Rehmat General Store', phone: '0305-4411223', city: 'Lahore' },
  { name: 'Safa Mini Mart', phone: '0331-8899001', city: 'Islamabad' },
]

export const groceryCustomers = groceryCustomerDirectory.map((c) => c.name)

const groceryPhoneByName = new Map(
  groceryCustomerDirectory.map((c) => [c.name.toLowerCase(), c]),
)

/** Resolve phone/city for a grocery POS customer name (case-insensitive). */
export function lookupGroceryContact(name: string) {
  return groceryPhoneByName.get(name.trim().toLowerCase()) ?? null
}
