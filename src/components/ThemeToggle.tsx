import { Moon, Sun } from 'lucide-react'
import { useLocale } from '../context/LocaleContext'
import { useTheme } from '../context/ThemeContext'

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme, isDark } = useTheme()
  const { t } = useLocale()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? t('light') : t('dark')}
      aria-label={isDark ? t('light') : t('dark')}
      className={`inline-flex items-center gap-2 rounded-full border border-bp-border bg-bp-deep font-semibold text-bp-heading transition hover:border-indigo-500/40 ${
        compact ? 'p-2' : 'px-3 py-1.5 text-xs'
      }`}
    >
      {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-bp-indigo" />}
      {!compact && <span>{theme === 'dark' ? t('light') : t('dark')}</span>}
    </button>
  )
}
