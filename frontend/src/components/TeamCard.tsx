import type { CSSProperties } from 'react'
import { formatPercent } from '../lib/format'
import { defaultTeamName, type TeamDisplay } from '../lib/teams'
import { EditableText } from './EditableText'

interface TeamCardProps {
  team: TeamDisplay
  /** Raw stored name ('' when unset) so the editor starts empty instead of "Team 0". */
  storedName: string
  onRename: (name: string) => Promise<void>
}

export function TeamCard({ team, storedName, onRename }: TeamCardProps) {
  return (
    <section className={`team-card team-card--${team.index}`} style={{ '--team': team.chartColor } as CSSProperties}>
      <div className="team-card__kit" title={`Shirt color ${team.shirtColor.toUpperCase()}`}>
        <span className="team-card__shirt" style={{ background: team.shirtColor }} />
      </div>
      <div className="team-card__body">
        <EditableText
          as="h3"
          className="team-card__name"
          value={storedName}
          placeholder={defaultTeamName(team.index)}
          label={`team ${team.index} name`}
          maxLength={100}
          onSave={onRename}
        />
        <p className="team-card__meta">
          <span className="ring" style={{ borderColor: team.markerColor }} aria-hidden="true" />
          Ring in video
        </p>
        <dl className="team-card__stats">
          <div>
            <dt>Possession</dt>
            <dd>{formatPercent(team.possession, 1)}</dd>
          </div>
          <div>
            <dt>Passes</dt>
            <dd>{team.passes}</dd>
          </div>
          <div>
            <dt>Ball lost</dt>
            <dd>{team.turnoversLost}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
