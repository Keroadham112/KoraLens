import { formatClock } from '../lib/format'
import type { TeamDisplay } from '../lib/teams'
import type { MatchEvent } from '../types/match'
import { Icon } from './Icon'

interface EventsTimelineProps {
  events: MatchEvent[]
  teams: TeamDisplay[]
  duration: number
  currentTime: number
  onSeek: (time: number) => void
  /** An event counts as current this many seconds before it happens (matches the seek lead-in). */
  lookAhead?: number
}

const describe = (e: MatchEvent) => (e.type === 'pass' ? 'Pass' : 'Ball lost')

/** Pitch-style track of events plus a clickable list; both seek the video. */
export function EventsTimeline({ events, teams, duration, currentTime, onSeek, lookAhead = 0 }: EventsTimelineProps) {
  const total = Math.max(duration, ...events.map((e) => e.time + 1), 1)
  // The most recent event at (or just ahead of) the playhead.
  const activeIndex = events.reduce((acc, e, i) => (e.time <= currentTime + lookAhead + 0.05 ? i : acc), -1)

  return (
    <section className="card">
      <div className="card__header">
        <h2 className="card__title">Events</h2>
        <ul className="legend">
          <li>
            <span className="marker-shape marker-shape--pass" /> Pass
          </li>
          <li>
            <span className="marker-shape marker-shape--turnover" /> Ball lost
          </li>
        </ul>
      </div>

      {events.length === 0 ? (
        <p className="muted">No passes or turnovers were detected in this clip.</p>
      ) : (
        <>
          <div className="timeline" aria-hidden="true">
            <div className="timeline__track" />
            <div className="timeline__playhead" style={{ insetInlineStart: `${(currentTime / total) * 100}%` }} />
            {events.map((e, i) => {
              const team = teams[e.team]
              return (
                <button
                  key={`${e.frame}-${i}`}
                  type="button"
                  tabIndex={-1}
                  className={`timeline__marker timeline__marker--${e.type}${i === activeIndex ? ' is-active' : ''}`}
                  style={{ insetInlineStart: `${(e.time / total) * 100}%`, background: team.chartColor }}
                  title={`${formatClock(e.time)} · ${describe(e)} · ${team.name}`}
                  onClick={() => onSeek(e.time)}
                />
              )
            })}
          </div>
          <div className="timeline__scale" aria-hidden="true">
            <span>0:00</span>
            <span>{formatClock(total)}</span>
          </div>

          <ol className="event-list">
            {events.map((e, i) => {
              const team = teams[e.team]
              return (
                <li key={`${e.frame}-${i}`}>
                  <button
                    type="button"
                    className={`event${i === activeIndex ? ' is-active' : ''}`}
                    onClick={() => onSeek(e.time)}
                    aria-label={`${formatClock(e.time)}: ${describe(e)} by ${team.name}, player ${e.from} to ${e.to}. Jump to this moment.`}
                  >
                    <span className="event__time">{formatClock(e.time)}</span>
                    <span className={`event__icon event__icon--${e.type}`} style={{ color: team.chartColor }}>
                      <Icon name={e.type === 'pass' ? 'pass' : 'swap'} size={16} />
                    </span>
                    <span className="event__text">
                      <strong>{describe(e)}</strong>
                      <span className="muted">
                        <bdi>{team.name}</bdi> · #{e.from} → #{e.to}
                      </span>
                    </span>
                    <Icon name="arrowRight" size={15} className="event__go" />
                  </button>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
