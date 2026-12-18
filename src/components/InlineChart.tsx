import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatPkr } from '../lib/analytics'
import { chartTickFill, chartTooltipStyle } from '../lib/chartTheme'
import type { ChatChartSpec } from '../types'

const COLORS = ['#6366f1', '#8b5cf6', '#22c55e', '#38bdf8', '#f59e0b', '#f472b6']

export function InlineChart({ chart }: { chart: ChatChartSpec }) {
  if (chart.type === 'donut') {
    return (
      <div className="mt-3 rounded-lg border border-bp-border bg-bp-deep p-3">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-indigo-300">{chart.title}</p>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chart.data}
                dataKey="value"
                nameKey="name"
                innerRadius={48}
                outerRadius={72}
                paddingAngle={2}
              >
                {chart.data.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => formatPkr(Number(value ?? 0))}
                contentStyle={chartTooltipStyle()}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    )
  }

  return (
    <div className="mt-3 rounded-lg border border-bp-border bg-bp-deep p-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-indigo-300">{chart.title}</p>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart.data} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: chartTickFill(), fontSize: 11 }}
              interval={0}
              angle={-18}
              textAnchor="end"
              height={50}
            />
            <YAxis tick={{ fill: chartTickFill(), fontSize: 11 }} width={56} />
            <Tooltip
              formatter={(value) => formatPkr(Number(value ?? 0))}
              contentStyle={chartTooltipStyle()}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]}>
              {chart.data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
