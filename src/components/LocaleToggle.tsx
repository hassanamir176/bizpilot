import { ChevronDown, Languages } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../context/LocaleContext'
import { localeLabel, type UiLocale } from '../i18n/ui'

const OPTIONS: UiLocale[] = ['EN', 'RU', 'UR']

export function LocaleToggle() {
  const { locale, setLocale, t } = useLocale()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const pick = (next: UiLocale) => {
    setLocale(next)
    setOpen(false)
  }

  return (
    <div className="relative z-50" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex items-center gap-1.5 rounded-full border border-bp-border bg-bp-deep px-3 py-1.5 text-xs font-semibold text-bp-heading transition hover:border-indigo-500/40"
        title={t('language')}
      >
        <Languages className="h-3.5 w-3.5 text-bp-indigo" />
        <span className={locale === 'UR' ? 'font-urdu' : undefined}>{localeLabel(locale, t)}</span>
        <ChevronDown className={`h-3 w-3 text-bp-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute right-0 top-full z-[100] mt-2 w-48 rounded-xl border border-bp-border bg-bp-panel py-1 shadow-2xl shadow-black/40 ring-1 ring-black/10"
        >
          {OPTIONS.map((id) => (
            <button
              key={id}
              type="button"
              role="option"
              aria-selected={locale === id}
              onClick={() => pick(id)}
              className={`flex w-full border-t border-bp-border px-3 py-2.5 text-left text-xs font-semibold transition first:border-t-0 hover:bg-bp-deep ${
                locale === id ? 'text-bp-indigo' : 'text-bp-heading'
              } ${id === 'UR' ? 'font-urdu text-sm' : ''}`}
            >
              {localeLabel(id, t)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
