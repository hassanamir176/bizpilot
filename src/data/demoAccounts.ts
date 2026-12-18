export interface StoreAccount {
  id: string
  storeName: string
  ownerName: string
  email: string
  password: string
  city: string
  plan: 'Demo' | 'Starter' | 'Enterprise'
  createdAt: string
  isDemo: boolean
}

/** Built-in demo stores — share these credentials with evaluators / buyers. */
export const DEMO_ACCOUNTS: StoreAccount[] = [
  {
    id: 'demo-almadina',
    storeName: 'Al-Madina Cash & Carry',
    ownerName: 'Hassan Raza',
    email: 'demo@almadina.pk',
    password: 'BizPilot2026!',
    city: 'Lahore',
    plan: 'Demo',
    createdAt: '2026-01-01T00:00:00.000Z',
    isDemo: true,
  },
  {
    id: 'demo-citymart',
    storeName: 'City Mart Grocery',
    ownerName: 'Ayesha Khan',
    email: 'owner@citymart.pk',
    password: 'DemoStore123',
    city: 'Karachi',
    plan: 'Demo',
    createdAt: '2026-01-01T00:00:00.000Z',
    isDemo: true,
  },
  {
    id: 'demo-buyer',
    storeName: 'BizPilot Buyer Sandbox',
    ownerName: 'Product Evaluator',
    email: 'buyer@bizpilot.app',
    password: 'TryBizPilot1',
    city: 'Islamabad',
    plan: 'Enterprise',
    createdAt: '2026-01-01T00:00:00.000Z',
    isDemo: true,
  },
]

export const AUTH_STORAGE_KEY = 'bizpilot.auth.session'
export const STORES_STORAGE_KEY = 'bizpilot.auth.stores'
