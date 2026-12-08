import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatPercent } from '../lib/format'
import { CHART_SURFACE, type TeamDisplay } from '../lib/teams'
import { ChartTooltip } from './ChartTooltip'

/** Possession as one split bar (part-to-whole of two teams), direct-labeled on both ends. */
export function PossessionBar({ teams }: { teams: TeamDisplay[] }) {
  const [home, away] = teams
  const data = [{ name: 'Possession', t0: home.possession, t1: away.possession }]

  return (
    <section className="card">
      <h2 className="card__title">Possession</h2>
      <div className="possession__labels">
        {teams.map((t) => (
          <div key={t.index} className={`possession__label possession__label--${t.index}`}>
            <span className="possession__value">{formatPercent(t.possession, 1)}</span>
            <span className="possession__team">
              <span className="swatch swatch--sm" style={{ background: t.chartColor }} />
              <bdi>{t.name}</bdi>
            </span>
          </div>
        ))}
      </div>
      <div className="possession__chart">
        <ResponsiveContainer width="100%" height={36}>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <XAxis type="number" domain={[0, 100]} hide />
            <YAxis type="category" dataKey="name" hide />
            <Tooltip
              cursor={false}
              content={(props) => <ChartTooltip {...props} teams={teams} format={(v) => formatPercent(v, 1)} />}
            />
            {teams.map((t) => (
              <Bar
                key={t.index}
                dataKey={`t${t.index}`}
                stackId="possession"
                fill={t.chartColor}
                stroke={CHART_SURFACE}
                strokeWidth={2}
                radius={t.index === 0 ? [6, 0, 0, 6] : [0, 6, 6, 0]}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="card__note">Share of frames in which each team had a player on the ball.</p>
    </section>
  )
}
