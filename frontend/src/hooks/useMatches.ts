import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { listMatches } from '../api/matches'
import type { MatchDetail, MatchSummary } from '../types/match'
import { useMatchProgress } from './useMatchProgress'

/** Match list, kept live by SignalR progress events. */
export function useMatches() {
  const [matches, setMatches] = useState<MatchSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchMatches = useCallback((signal?: AbortSignal) => {
    return listMatches(signal).then(
      (data) => {
        setMatches(data)
        setError(null)
        setLoading(false)
      },
      (e) => {
        if (signal?.aborted) return
        setError(getErrorMessage(e))
        setLoading(false)
      },
    )
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void fetchMatches(controller.signal)
    return () => controller.abort()
  }, [fetchMatches])

  const matchesRef = useRef(matches)
  useEffect(() => {
    matchesRef.current = matches
  })

  useMatchProgress((p) => {
    // A match uploaded from another tab, or one that just failed (error text): refetch for full data.
    if (!matchesRef.current.some((m) => m.id === p.matchId) || p.status === 'failed') {
      void fetchMatches()
      return
    }
    setMatches((current) =>
      current.map((m) => (m.id === p.matchId ? { ...m, status: p.status, progress: p.progress, error: null } : m)),
    )
  })

  const reload = useCallback(() => fetchMatches(), [fetchMatches])

  const remove = useCallback((id: number) => setMatches((current) => current.filter((m) => m.id !== id)), [])

  /** Swap in a match returned by the API (e.g. after Retry). */
  const replace = useCallback(
    ({ videoUrl: _videoUrl, stats: _stats, ...summary }: MatchDetail) =>
      setMatches((current) => current.map((m) => (m.id === summary.id ? summary : m))),
    [],
  )

  return { matches, loading, error, reload, remove, replace }
}
