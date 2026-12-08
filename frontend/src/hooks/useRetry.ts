import { useState } from 'react'
import { getErrorMessage } from '../api/client'
import { retryMatch } from '../api/matches'
import type { MatchDetail } from '../types/match'

/** Re-queues a failed match and reports the updated (pending) match back. */
export function useRetry(matchId: number, onRetried: (match: MatchDetail) => void) {
  const [busy, setBusy] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)

  const retry = async () => {
    setBusy(true)
    setRetryError(null)
    try {
      onRetried(await retryMatch(matchId))
    } catch (e) {
      setRetryError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return { busy, retryError, retry }
}
