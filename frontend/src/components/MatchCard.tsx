import { Link } from 'react-router-dom'
import { formatDate } from '../lib/format'
import { teamName } from '../lib/teams'
import { isActive, type MatchSummary } from '../types/match'
import { Icon } from './Icon'
import { ProgressBar } from './ProgressBar'
import { StatusBadge } from './StatusBadge'

export function MatchCard({ match }: { match: MatchSummary }) {
  const active = isActive(match.status)
  const hasTeamNames = Boolean(match.team0Name || match.team1Name)

  return (
    <Link to={`/matches/${match.id}`} className="match-card">
      <div className="match-card__top">
        <StatusBadge status={match.status} />
        <time className="muted" dateTime={match.createdAt}>
          {formatDate(match.createdAt)}
        </time>
      </div>
      <h3 className="match-card__title" dir="auto">
        {match.title}
      </h3>
      {hasTeamNames && (
        <p className="match-card__teams">
          <bdi>{teamName(match, 0)}</bdi>
          <span className="vs">vs</span>
          <bdi>{teamName(match, 1)}</bdi>
        </p>
      )}
      {active && (
        <div className="match-card__progress">
          <ProgressBar
            value={match.progress}
            indeterminate={match.status !== 'processing'}
            label={`${match.title} progress`}
          />
          <span className="muted">{match.status === 'processing' ? `${match.progress}%` : 'Waiting…'}</span>
        </div>
      )}
      {match.status === 'failed' && match.error && (
        <p className="match-card__error" dir="auto">
          {match.error}
        </p>
      )}
      <span className="match-card__open">
        Open <Icon name="arrowRight" size={15} />
      </span>
    </Link>
  )
}
