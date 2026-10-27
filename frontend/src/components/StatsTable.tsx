import { formatPercent } from '../lib/format'
import type { TeamDisplay } from '../lib/teams'

/** Plain-table view of the charted numbers (screen readers, copy/paste). */
export function StatsTable({ teams }: { teams: TeamDisplay[] }) {
  const rows: { label: string; value: (t: TeamDisplay) => string }[] = [
    { label: 'Possession', value: (t) => formatPercent(t.possession, 1) },
    { label: 'Passes', value: (t) => String(t.passes) },
    { label: 'Ball lost', value: (t) => String(t.turnoversLost) },
  ]
  return (
    <details className="stats-table">
      <summary>Show numbers as a table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            {teams.map((t) => (
              <th key={t.index} scope="col">
                <bdi>{t.name}</bdi>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {teams.map((t) => (
                <td key={t.index}>{r.value(t)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
