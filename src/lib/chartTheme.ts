import type { CSSProperties } from 'react'

/** Theme-aware Recharts styles via CSS variables */
export function chartTooltipStyle(): CSSProperties {
  return {
    background: 'var(--bp-chart-tooltip-bg)',
    border: '1px solid var(--bp-border)',
    borderRadius: 8,
    color: 'var(--bp-text)',
  }
}

export function chartTickFill() {
  return 'var(--bp-chart-tick)'
}
