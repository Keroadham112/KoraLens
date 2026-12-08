import { Link } from 'react-router-dom'
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { MatchCard } from '../components/MatchCard'
import { useMatches } from '../hooks/useMatches'

export function MatchesPage() {
  const { matches, loading, error, reload, remove, replace } = useMatches()

  return (
    <div className="matches">
      <div className="page-header">
        <div>
          <p className="eyebrow">Library</p>
          <h1>Matches</h1>
        </div>
        <Link to="/upload" className="button button--primary">
          <Icon name="upload" />
          Upload match
        </Link>
      </div>

      {error && (
        <ErrorBanner
          message={error}
          action={
            <button type="button" className="button button--small" onClick={() => void reload()}>
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <Spinner label="Loading matches…" />
      ) : matches.length === 0 && !error ? (
        <EmptyState
          title="No matches yet"
          action={
            <Link to="/upload" className="button button--primary">
              Upload your first clip
            </Link>
          }
        >
          Upload a broadcast clip to see possession, passes and turnovers.
        </EmptyState>
      ) : (
        <div className="match-grid">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} onDeleted={remove} onRetried={replace} />
          ))}
        </div>
      )}
    </div>
  )
}
