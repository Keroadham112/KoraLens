import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CHART_SURFACE, type TeamDisplay } from '../lib/teams'
import { ChartTooltip } from './ChartTooltip'

/** Passes and turnovers per team: grouped bars on a single count axis. */
export function TeamComparisonChart({ teams }: { teams: TeamDisplay[] }) {
  const data = [
    { metric: 'Passes', t0: teams[0].passes, t1: teams[1].passes },
    { metric: 'Ball lost', t0: teams[0].turnoversLost, t1: teams[1].turnoversLost },
  ]
  const max = Math.max(1, ...data.flatMap((d) => [d.t0, d.t1]))

  return (
    <section className="card">
      <div className="card__header">
        <h2 className="card__title">Passes &amp; turnovers</h2>
        <ul className="legend">
          {teams.map((t) => (
            <li key={t.index}>
              <span className="swatch swatch--sm" style={{ background: t.chartColor }} />
              <bdi>{t.name}</bdi>
            </li>
          ))}
        </ul>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 24, right: 8, bottom: 0, left: -24 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="metric" tickLine={false} axisLine={{ stroke: 'var(--border)' }} tick={{ fill: 'var(--text-muted)', fontSize: 13 }} />
          <YAxis
            allowDecimals={false}
            domain={[0, Math.ceil(max * 1.15)]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
          />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={(props) => <ChartTooltip {...props} teams={teams} />} />
          {teams.map((t) => (
            <Bar
              key={t.index}
              dataKey={`t${t.index}`}
              name={t.name}
              fill={t.chartColor}
              stroke={CHART_SURFACE}
              strokeWidth={2}
              radius={[4, 4, 0, 0]}
              maxBarSize={44}
              isAnimationActive={false}
            >
              <LabelList dataKey={`t${t.index}`} position="top" fill="var(--text)" fontSize={13} fontWeight={600} />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </section>
  )
}
