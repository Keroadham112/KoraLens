import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { matchVideoUrl } from '../api/matches'
import { AnalysisProgress } from '../components/AnalysisProgress'
import { DeleteMatchButton } from '../components/DeleteMatchButton'
import { EditableText } from '../components/EditableText'
import { EventsTimeline } from '../components/EventsTimeline'
import { FailureNotice } from '../components/FailureNotice'
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { PossessionBar } from '../components/PossessionBar'
import { StatsTable } from '../components/StatsTable'
import { StatusBadge } from '../components/StatusBadge'
import { TeamCard } from '../components/TeamCard'
import { TeamComparisonChart } from '../components/TeamComparisonChart'
import { useMatch } from '../hooks/useMatch'
import { formatDate, formatPercent } from '../lib/format'
import { teamDisplays, teamPalette } from '../lib/teams'
import { isActive } from '../types/match'

/** Start playback slightly before the event so the build-up is visible. */
const SEEK_LEAD_IN_SECONDS = 1

export function MatchDetailsPage() {
  const id = Number(useParams().id)
  const { match, loading, error, notFound, reload, update, replace } = useMatch(id)
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [videoError, setVideoError] = useState(false)

  const teams = useMemo(() => (match?.stats ? teamDisplays(match, match.stats) : null), [match])
  const usingFallbackColors = match?.stats ? teamPalette(match.stats).usingFallback : false

  const seek = (time: number) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = Math.max(0, time - SEEK_LEAD_IN_SECONDS)
    setCurrentTime(video.currentTime)
    void video.play().catch(() => {})
    video.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  if (!Number.isInteger(id) || notFound) {
    return (
      <EmptyState
        title="Match not found"
        action={
          <Link to="/" className="button">
            Back to matches
          </Link>
        }
      >
        It may have been removed, or the link is wrong.
      </EmptyState>
    )
  }
  if (loading && !match) return <Spinner label="Loading match…" />
  if (!match) {
    return (
      <ErrorBanner
        message={error ?? 'Could not load this match.'}
        action={
          <button type="button" className="button button--small" onClick={() => void reload()}>
            Retry
          </button>
        }
      />
    )
  }

  const videoUrl = matchVideoUrl(match)

  return (
    <div className="details">
      <Link to="/" className="back-link">
        <Icon name="arrowLeft" size={16} />
        All matches
      </Link>

      <header className="details__header">
        <div className="details__heading">
          <EditableText
            as="h1"
            className="details__title"
            value={match.title}
            label="match title"
            maxLength={200}
            required
            onSave={(title) => update({ title })}
          />
          <p className="muted">
            <time dateTime={match.createdAt}>{formatDate(match.createdAt)}</time>
          </p>
        </div>
        <div className="details__actions">
          <StatusBadge status={match.status} />
          <DeleteMatchButton match={match} onDeleted={() => navigate('/', { replace: true })} />
        </div>
      </header>

      {error && <ErrorBanner message={error} />}

      {isActive(match.status) && (
        <section className="card">
          <h2 className="card__title">Analyzing</h2>
          <AnalysisProgress status={match.status} analysisPercent={match.progress} />
        </section>
      )}

      {match.status === 'failed' && <FailureNotice matchId={match.id} error={match.error} onRetried={replace} />}

      {match.status === 'done' && match.stats && teams && (
        <div className="details-grid">
          <div className="details-grid__main">
            <section className="video-card">
              {videoUrl && !videoError ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onError={() => setVideoError(true)}
                />
              ) : (
                <div className="video-card__missing">
                  <Icon name="film" size={28} />
                  <span>The annotated video isn’t available.</span>
                </div>
              )}
            </section>
            <EventsTimeline
              events={match.stats.events}
              teams={teams}
              duration={duration}
              currentTime={currentTime}
              onSeek={seek}
              lookAhead={SEEK_LEAD_IN_SECONDS}
            />
          </div>

          <aside className="details-grid__side">
            <div className="team-cards">
              {teams.map((t) => (
                <TeamCard
                  key={t.index}
                  team={t}
                  storedName={(t.index === 0 ? match.team0Name : match.team1Name) ?? ''}
                  onRename={(name) => update(t.index === 0 ? { team0Name: name } : { team1Name: name })}
                />
              ))}
            </div>
            {usingFallbackColors && (
              <p className="card__note">
                The two shirt colors are too similar to tell apart in charts, so charts use the video’s ring
                colors.
              </p>
            )}
            <PossessionBar teams={teams} />
            <TeamComparisonChart teams={teams} />
            <div className="tiles">
              <div className="tile">
                <span className="tile__label">Ball detected</span>
                <span className="tile__value">{formatPercent(match.stats.ball_detection_rate * 100)}</span>
                <span className="tile__hint">of frames</span>
              </div>
              <div className="tile">
                <span className="tile__label">Events</span>
                <span className="tile__value">{match.stats.events.length}</span>
                <span className="tile__hint">passes &amp; turnovers</span>
              </div>
            </div>
            <StatsTable teams={teams} />
          </aside>
        </div>
      )}
    </div>
  )
}
