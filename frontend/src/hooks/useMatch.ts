import { useCallback, useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { getErrorMessage } from '../api/client'
import { getMatch, updateMatch } from '../api/matches'
import { isActive, type MatchDetail, type UpdateMatchRequest } from '../types/match'
import { useMatchProgress } from './useMatchProgress'

const FALLBACK_POLL_MS = 5000

interface MatchState {
  /** Which match id this state belongs to, so navigating between matches never shows stale data. */
  id: number
  match: MatchDetail | null
  error: string | null
  notFound: boolean
}

/** One match with live progress; refetches the full details when analysis finishes. */
export function useMatch(id: number) {
  const [state, setState] = useState<MatchState>({ id, match: null, error: null, notFound: false })

  const fetchMatch = useCallback(
    (signal?: AbortSignal) =>
      getMatch(id, signal).then(
        (match) => setState({ id, match, error: null, notFound: false }),
        (e) => {
          if (signal?.aborted) return
          const notFound = isAxiosError(e) && e.response?.status === 404
          setState((s) => ({
            id,
            match: s.id === id ? s.match : null,
            error: notFound ? null : getErrorMessage(e),
            notFound,
          }))
        },
      ),
    [id],
  )

  useEffect(() => {
    const controller = new AbortController()
    void fetchMatch(controller.signal)
    return () => controller.abort()
  }, [fetchMatch])

  const current = state.id === id ? state : { id, match: null, error: null, notFound: false }
  const { match } = current

  useMatchProgress((p) => {
    if (p.matchId !== id) return
    if (p.status === 'done' || p.status === 'failed') void fetchMatch()
    else
      setState((s) =>
        s.id === id && s.match
          ? { ...s, match: { ...s.match, status: p.status, progress: p.progress, error: null } }
          : s,
      )
  })

  // Safety net if the SignalR connection is down while the match is being analyzed.
  const active = match ? isActive(match.status) : false
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => void fetchMatch(), FALLBACK_POLL_MS)
    return () => clearInterval(timer)
  }, [active, fetchMatch])

  const update = useCallback(
    async (changes: UpdateMatchRequest) => {
      const updated = await updateMatch(id, changes)
      setState({ id, match: updated, error: null, notFound: false })
    },
    [id],
  )

  const reload = useCallback(() => fetchMatch(), [fetchMatch])

  /** Swap in a match returned by the API (e.g. after Retry). */
  const replace = useCallback(
    (updated: MatchDetail) => setState({ id, match: updated, error: null, notFound: false }),
    [id],
  )

  return {
    match,
    loading: !match && !current.error && !current.notFound,
    error: current.error,
    notFound: current.notFound,
    reload,
    update,
    replace,
  }
}
