import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { UI_STRINGS, type UiLocale, type UiStringKey } from '../i18n/ui'

interface LocaleContextValue {
  locale: UiLocale
  setLocale: (locale: UiLocale) => void
  t: (key: UiStringKey) => string
  /** Roman Urdu or proper Urdu (any non-English UI) */
  isUr: boolean
  isRomanUrdu: boolean
  isUrduScript: boolean
}

const STORAGE_KEY = 'bizpilot.ui.locale'
const MIGRATION_KEY = 'bizpilot.ui.locale.v2'
const LocaleContext = createContext<LocaleContextValue | null>(null)

function readStored(): UiLocale {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    // v1 stored Roman Urdu as 'UR' — migrate once to 'RU' so 'UR' can mean script Urdu
    if (!localStorage.getItem(MIGRATION_KEY)) {
      localStorage.setItem(MIGRATION_KEY, '1')
      if (v === 'UR') {
        localStorage.setItem(STORAGE_KEY, 'RU')
        return 'RU'
      }
    }
    if (v === 'EN' || v === 'RU' || v === 'UR') return v
  } catch {
    /* ignore */
  }
  return 'EN'
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>(() => readStored())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, locale)
    document.documentElement.setAttribute('data-ui-locale', locale)
    document.documentElement.lang = locale === 'UR' ? 'ur' : 'en'
    document.documentElement.dir = locale === 'UR' ? 'rtl' : 'ltr'
  }, [locale])

  const setLocale = useCallback((next: UiLocale) => setLocaleState(next), [])

  const t = useCallback(
    (key: UiStringKey) => UI_STRINGS[locale][key] ?? UI_STRINGS.EN[key],
    [locale],
  )

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      isUr: locale === 'RU' || locale === 'UR',
      isRomanUrdu: locale === 'RU',
      isUrduScript: locale === 'UR',
    }),
    [locale, setLocale, t],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider')
  return ctx
}
