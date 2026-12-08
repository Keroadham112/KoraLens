import { useRetry } from '../hooks/useRetry'
import { describeFailure } from '../lib/failure'
import type { MatchDetail } from '../types/match'
import { Icon } from './Icon'

interface FailureNoticeProps {
  matchId: number
  error: string | null
  onRetried: (match: MatchDetail) => void
}

/** Friendly reason for a failed analysis, a Retry button, and the raw error behind a Details toggle. */
export function FailureNotice({ matchId, error, onRetried }: FailureNoticeProps) {
  const { busy, retryError, retry } = useRetry(matchId, onRetried)

  return (
    <section className="failure" role="alert">
      <div className="failure__main">
        <Icon name="alert" />
        <p dir="auto">{describeFailure(error)}</p>
        <button type="button" className="button button--small" onClick={() => void retry()} disabled={busy}>
          <Icon name="retry" size={15} />
          {busy ? 'Retrying…' : 'Retry'}
        </button>
      </div>
      {retryError && <p className="field-error">{retryError}</p>}
      {error && (
        <details className="failure__details">
          <summary>Details</summary>
          <pre dir="ltr">{error}</pre>
        </details>
      )}
    </section>
  )
}
