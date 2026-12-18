import { jsPDF } from 'jspdf'
import { formatPkr } from './analytics'
import { COST_METHOD_LABELS } from './companyConfig'
import type { PnLStatement } from './pnlEngine'

function safeFilename(name: string) {
  return name.replace(/[^\w\-]+/g, '_').replace(/_+/g, '_').slice(0, 60) || 'Company'
}

function wrapText(doc: jsPDF, text: string, maxWidth: number) {
  return doc.splitTextToSize(text, maxWidth) as string[]
}

/** Generate and download a real PDF of the P&L statement. */
export function exportPnLToPdf(statement: PnLStatement) {
  const { meta, lines, totals } = statement
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 14
  const contentW = pageW - margin * 2
  let y = margin

  const ensureSpace = (need: number) => {
    if (y + need > pageH - margin) {
      doc.addPage()
      y = margin
    }
  }

  // Header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('Profit & Loss Statement', margin, y)
  y += 7

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(40, 40, 40)
  doc.text(meta.companyName, margin, y)
  y += 5
  doc.setFontSize(9)
  doc.setTextColor(80, 80, 80)
  doc.text(`Period: ${meta.period.label}  (${meta.period.start} to ${meta.period.end})`, margin, y)
  y += 4.5
  doc.text(`Cost method: ${COST_METHOD_LABELS[meta.costMethod]}`, margin, y)
  y += 4.5
  doc.text(`Generated: ${new Date(meta.generatedAt).toLocaleString()}`, margin, y)

  // Badge (right)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(4, 120, 87)
  const badge = meta.badge
  const badgeW = doc.getTextWidth(badge) + 6
  doc.roundedRect(pageW - margin - badgeW, margin - 2, badgeW, 7, 2, 2)
  doc.text(badge, pageW - margin - badgeW + 3, margin + 2.5)
  doc.setTextColor(0, 0, 0)
  y += 8

  // Warnings
  if (meta.warnings.length) {
    ensureSpace(8 + meta.warnings.length * 8)
    doc.setFillColor(255, 251, 235)
    doc.setDrawColor(245, 158, 11)
    const warnLines = meta.warnings.flatMap((w) => wrapText(doc, `! ${w}`, contentW - 4))
    const boxH = warnLines.length * 4 + 4
    doc.rect(margin, y, contentW, boxH, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(120, 80, 0)
    let wy = y + 4
    for (const wl of warnLines) {
      doc.text(wl, margin + 2, wy)
      wy += 4
    }
    doc.setTextColor(0, 0, 0)
    y += boxH + 4
  }

  // KPI strip
  ensureSpace(22)
  const kpis: [string, number][] = [
    ['Net revenue', totals.netRevenue],
    ['Gross profit', totals.grossProfit],
    ['Operating profit', totals.operatingProfit],
    [meta.framework === 'IFRS' ? 'Profit for period' : 'Net income', totals.netIncome],
  ]
  const kpiW = (contentW - 9) / 4
  kpis.forEach(([label, value], i) => {
    const x = margin + i * (kpiW + 3)
    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(x, y, kpiW, 16, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(label, x + 2, y + 5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(formatPkr(value), x + 2, y + 11)
  })
  y += 22

  // Table header
  ensureSpace(12)
  doc.setFillColor(241, 245, 249)
  doc.rect(margin, y, contentW, 7, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  doc.text('LINE ITEM', margin + 2, y + 4.5)
  doc.text('AMOUNT', pageW - margin - 2, y + 4.5, { align: 'right' })
  y += 9

  // Lines
  doc.setTextColor(15, 23, 42)
  for (const line of lines) {
    const indent = line.indent * 4
    const labelMax = contentW - 42 - indent
    const labelParts = wrapText(doc, line.label, labelMax)
    const rowH = Math.max(6, labelParts.length * 4 + 2)
    ensureSpace(rowH + 2)

    if (line.isTotal) {
      doc.setDrawColor(148, 163, 184)
      doc.setLineWidth(0.3)
      doc.line(margin, y - 1.5, pageW - margin, y - 1.5)
    }

    doc.setFont('helvetica', line.bold || line.isTotal ? 'bold' : 'normal')
    doc.setFontSize(9)
    labelParts.forEach((part, i) => {
      doc.text(part, margin + 2 + indent, y + 3.5 + i * 4)
    })
    doc.text(formatPkr(line.amount), pageW - margin - 2, y + 3.5, { align: 'right' })
    y += rowH
  }

  // Standards footer
  y += 4
  ensureSpace(28)
  doc.setDrawColor(203, 213, 225)
  doc.line(margin, y, pageW - margin, y)
  y += 6
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(15, 23, 42)
  doc.text('Standards reference & audit metadata', margin, y)
  y += 5

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(71, 85, 105)

  const footerBlocks = [
    ...meta.references.map((r) => `• ${r}`),
    meta.presentationNote,
    meta.collectibilityNote,
    meta.inventoryValuationNote,
    meta.writeDownPolicy,
    meta.ociNote,
    'BizPilot dual-standard P&L engine',
  ]

  for (const block of footerBlocks) {
    const parts = wrapText(doc, block, contentW)
    ensureSpace(parts.length * 3.6 + 2)
    for (const part of parts) {
      doc.text(part, margin, y)
      y += 3.6
    }
    y += 1.2
  }

  const filename = `PnL_${safeFilename(meta.companyName)}_${meta.period.start}_${meta.period.end}_${meta.framework}.pdf`
  doc.save(filename)
}
