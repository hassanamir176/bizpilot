function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    return <span key={i}>{part}</span>
  })
}

function parseTable(block: string) {
  const lines = block.trim().split('\n').filter(Boolean)
  if (lines.length < 2 || !lines[0].includes('|')) return null

  const rows = lines.map((l) =>
    l
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim()),
  )

  const cleaned = rows.filter((r) => !r.every((c) => /^[-:]+$/.test(c)))
  if (cleaned.length < 2) return null
  const [header, ...body] = cleaned
  return { header, body }
}

export function MarkdownContent({ content }: { content: string }) {
  const blocks = content.split(/\n\n+/)

  return (
    <div className="chat-markdown text-sm text-slate-200">
      {blocks.map((block, bi) => {
        const table = parseTable(block)
        if (table) {
          return (
            <div key={bi} className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    {table.header.map((h, i) => (
                      <th key={i}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.body.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>{renderInline(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }

        const lines = block.split('\n')
        return (
          <div key={bi}>
            {lines.map((line, li) => {
              if (line.trim().startsWith('- ')) {
                return (
                  <p key={li} className="pl-2">
                    • {renderInline(line.trim().slice(2))}
                  </p>
                )
              }
              return <p key={li}>{renderInline(line)}</p>
            })}
          </div>
        )
      })}
    </div>
  )
}
