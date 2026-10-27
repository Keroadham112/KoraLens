import type { TooltipContentProps } from 'recharts'
import type { TeamDisplay } from '../lib/teams'

interface ChartTooltipProps extends Partial<TooltipContentProps> {
  teams: TeamDisplay[]
  /** Heading; defaults to the hovered category label. */
  heading?: string
  format?: (value: number) => string
}

/** Dark tooltip: team swatch carries identity, values stay in text ink. */
export function ChartTooltip({ active, payload, label, teams, heading, format = String }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip__heading">{heading ?? label}</div>
      {payload.map((item) => {
        const team = teams.find((t) => `t${t.index}` === item.dataKey)
        if (!team || typeof item.value !== 'number') return null
        return (
          <div key={team.index} className="chart-tooltip__row">
            <span className="swatch swatch--sm" style={{ background: team.chartColor }} />
            <bdi>{team.name}</bdi>
            <strong>{format(item.value)}</strong>
          </div>
        )
      })}
    </div>
  )
}
