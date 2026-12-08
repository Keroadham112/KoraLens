import { Link } from 'react-router-dom'
import { useRetry } from '../hooks/useRetry'
import { describeFailure } from '../lib/failure'
import { formatDate } from '../lib/format'
import { teamName } from '../lib/teams'
import { isActive, type MatchDetail, type MatchSummary } from '../types/match'
import { DeleteMatchButton } from './DeleteMatchButton'
import { Icon } from './Icon'
import { ProgressBar } from './ProgressBar'
import { StatusBadge } from './StatusBadge'

interface MatchCardProps {
  match: MatchSummary
  onDeleted: (id: number) => void
  onRetried: (match: MatchDetail) => void
}

/** Whole card is clickable through the title link's ::after overlay; the action buttons sit above it. */
export function MatchCard({ match, onDeleted, onRetried }: MatchCardProps) {
  const active = isActive(match.status)
  const hasTeamNames = Boolean(match.team0Name || match.team1Name)
  const { busy, retryError, retry } = useRetry(match.id, onRetried)

  return (
    <article className="match-card">
      <div className="match-card__top">
        <StatusBadge status={match.status} />
        <time className="muted" dateTime={match.createdAt}>
          {formatDate(match.createdAt)}
        </time>
      </div>
      <h3 className="match-card__title" dir="auto">
        <Link to={`/matches/${match.id}`} className="match-card__link">
          {match.title}
        </Link>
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
      {match.status === 'failed' && <p className="match-card__error">{describeFailure(match.error)}</p>}
      {retryError && <p className="field-error">{retryError}</p>}
      <div className="match-card__footer">
        <span className="match-card__open" aria-hidden="true">
          Open <Icon name="arrowRight" size={15} />
        </span>
        <div className="match-card__actions">
          {match.status === 'failed' && (
            <button type="button" className="button button--small" onClick={() => void retry()} disabled={busy}>
              <Icon name="retry" size={14} />
              {busy ? 'Retrying…' : 'Retry'}
            </button>
          )}
          <DeleteMatchButton match={match} variant="icon" onDeleted={() => onDeleted(match.id)} />
        </div>
      </div>
    </article>
  )
}
