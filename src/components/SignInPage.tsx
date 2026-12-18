import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Sparkles,
  Store,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { ThemeToggle } from './ThemeToggle'

type Mode = 'signin' | 'signup'

export function SignInPage() {
  const { signIn, signUpStore, demoAccounts } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [storeName, setStoreName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [city, setCity] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setMode('signin')
    setEmail(demoEmail)
    setPassword(demoPassword)
    setError('')
  }

  const copyCreds = async (demoEmail: string, demoPassword: string) => {
    try {
      await navigator.clipboard.writeText(`${demoEmail} / ${demoPassword}`)
      setCopied(demoEmail)
      window.setTimeout(() => setCopied(null), 1600)
    } catch {
      /* ignore */
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    window.setTimeout(() => {
      const result =
        mode === 'signin'
          ? signIn(email, password)
          : signUpStore({ storeName, ownerName, email, password, city })
      if (!result.ok) setError(result.error ?? 'Unable to continue')
      setBusy(false)
    }, 420)
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-bp-bg text-bp-text">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-0 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[480px] w-[480px] rounded-full bg-violet-600/15 blur-[130px]" />
        <div className="absolute left-1/2 top-1/3 h-64 w-64 -translate-x-1/2 rounded-full bg-cyan-500/10 blur-[100px]" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(rgba(99,102,241,0.15) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <div className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2 lg:px-8">
        <section className="animate-fade-in space-y-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Enterprise Intelligence · Local-first
          </div>
          <div>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-bold text-white text-on-accent shadow-xl shadow-indigo-500/30">
                BP
              </div>
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-bp-heading sm:text-4xl">
                  BizPilot
                </h1>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-bp-muted">
                  Enterprise Intelligence
                </p>
              </div>
            </div>
            <p className="max-w-md text-lg font-medium leading-relaxed text-bp-text">
              Sign in with a licensed store account to unlock AI chat, strategic insights, and POS
              operational intelligence.
            </p>
          </div>

          <ul className="space-y-3 text-sm font-medium text-bp-muted">
            {[
              'Excel / CSV upload + Grocery POS live simulation',
              'Peak hours, velocity, payment mix & what-if pricing',
              'English + Roman Urdu assistant on your local data',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-bp-border/80 bg-bp-panel/70 p-4 backdrop-blur-md">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Demo store credentials (shared access)
            </p>
            <div className="space-y-2">
              {demoAccounts.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-col gap-2 rounded-xl border border-bp-border bg-bp-deep/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-bp-heading">{d.storeName}</p>
                    <p className="font-mono text-[11px] font-medium text-bp-text">
                      {d.email} · {d.password}
                    </p>
                    <p className="text-[10px] font-medium text-bp-muted">
                      {d.city} · {d.plan} · {d.ownerName}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCreds(d.email, d.password)}
                      className="inline-flex items-center gap-1 rounded-lg border border-bp-border px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-indigo-500/40"
                    >
                      <Copy className="h-3 w-3" />
                      {copied === d.email ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fillDemo(d.email, d.password)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/30"
                    >
                      Use
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="animate-fade-in-delay rounded-3xl border border-bp-border bg-bp-panel/80 p-6 shadow-2xl shadow-indigo-950/40 backdrop-blur-xl sm:p-8">
          <div className="mb-6 flex rounded-xl border border-bp-border bg-bp-deep p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin')
                setError('')
              }}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
                mode === 'signin' ? 'bg-indigo-500 text-white text-on-accent shadow-lg shadow-indigo-500/25' : 'text-slate-400'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup')
                setError('')
              }}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
                mode === 'signup' ? 'bg-violet-500 text-white text-on-accent shadow-lg shadow-violet-500/25' : 'text-slate-400'
              }`}
            >
              Sign up store
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    <Store className="h-3.5 w-3.5" /> Store name
                  </span>
                  <input
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Al-Noor Super Store"
                    className="w-full rounded-xl border border-bp-border bg-bp-deep px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                      <Building2 className="h-3.5 w-3.5" /> Owner name
                    </span>
                    <input
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      className="w-full rounded-xl border border-bp-border bg-bp-deep px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-400">City</span>
                    <input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Lahore"
                      className="w-full rounded-xl border border-bp-border bg-bp-deep px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </label>
                </div>
              </>
            )}

            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <Mail className="h-3.5 w-3.5" /> Work email
              </span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@store.pk"
                className="w-full rounded-xl border border-bp-border bg-bp-deep px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <Lock className="h-3.5 w-3.5" /> Password
              </span>
              <div className="relative">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-bp-border bg-bp-deep px-3.5 py-2.5 pr-11 text-sm text-white outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500 px-4 py-3 text-sm font-semibold text-white text-on-accent shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? 'Please wait…' : mode === 'signin' ? 'Enter workspace' : 'Create store access'}
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
            Access is intended for licensed buyers and demo evaluators. Store sign-up creates a local
            Starter workspace on this device.
          </p>
        </section>
      </div>
    </div>
  )
}
