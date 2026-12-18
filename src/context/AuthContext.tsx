import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  AUTH_STORAGE_KEY,
  DEMO_ACCOUNTS,
  STORES_STORAGE_KEY,
  type StoreAccount,
} from '../data/demoAccounts'

interface SessionUser {
  id: string
  email: string
  storeName: string
  ownerName: string
  city: string
  plan: StoreAccount['plan']
}

interface AuthContextValue {
  user: SessionUser | null
  isAuthenticated: boolean
  signIn: (email: string, password: string) => { ok: boolean; error?: string }
  signUpStore: (input: {
    storeName: string
    ownerName: string
    email: string
    password: string
    city: string
  }) => { ok: boolean; error?: string }
  signOut: () => void
  demoAccounts: StoreAccount[]
}

const AuthContext = createContext<AuthContextValue | null>(null)

function loadStores(): StoreAccount[] {
  try {
    const raw = localStorage.getItem(STORES_STORAGE_KEY)
    const custom: StoreAccount[] = raw ? JSON.parse(raw) : []
    const byEmail = new Map<string, StoreAccount>()
    for (const a of [...DEMO_ACCOUNTS, ...custom]) {
      byEmail.set(a.email.toLowerCase(), a)
    }
    return [...byEmail.values()]
  } catch {
    return [...DEMO_ACCOUNTS]
  }
}

function loadSession(): SessionUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as SessionUser) : null
  } catch {
    return null
  }
}

function toSession(account: StoreAccount): SessionUser {
  return {
    id: account.id,
    email: account.email,
    storeName: account.storeName,
    ownerName: account.ownerName,
    city: account.city,
    plan: account.plan,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => loadSession())
  const [stores, setStores] = useState<StoreAccount[]>(() => loadStores())

  const persistStores = useCallback((next: StoreAccount[]) => {
    setStores(next)
    const customOnly = next.filter((s) => !s.isDemo)
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(customOnly))
  }, [])

  const signIn = useCallback(
    (email: string, password: string) => {
      const account = stores.find((s) => s.email.toLowerCase() === email.trim().toLowerCase())
      if (!account || account.password !== password) {
        return { ok: false, error: 'Invalid email or password. Use a licensed or demo store account.' }
      }
      const session = toSession(account)
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
      setUser(session)
      return { ok: true }
    },
    [stores],
  )

  const signUpStore = useCallback(
    (input: {
      storeName: string
      ownerName: string
      email: string
      password: string
      city: string
    }) => {
      const email = input.email.trim().toLowerCase()
      if (!input.storeName.trim() || !input.ownerName.trim() || !email || !input.password) {
        return { ok: false, error: 'Please fill all required store fields.' }
      }
      if (input.password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' }
      }
      if (stores.some((s) => s.email.toLowerCase() === email)) {
        return { ok: false, error: 'An account with this email already exists. Sign in instead.' }
      }

      const account: StoreAccount = {
        id: `store-${Date.now()}`,
        storeName: input.storeName.trim(),
        ownerName: input.ownerName.trim(),
        email,
        password: input.password,
        city: input.city.trim() || 'Pakistan',
        plan: 'Starter',
        createdAt: new Date().toISOString(),
        isDemo: false,
      }
      persistStores([...stores, account])
      const session = toSession(account)
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
      setUser(session)
      return { ok: true }
    },
    [persistStores, stores],
  )

  const signOut = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      signIn,
      signUpStore,
      signOut,
      demoAccounts: DEMO_ACCOUNTS,
    }),
    [user, signIn, signUpStore, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
