import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../api/client'
import { getMatch, uploadMatch } from '../api/matches'
import type { MatchStatus } from '../types/match'
import { useMatchProgress } from './useMatchProgress'

export type UploadPhase = 'idle' | 'uploading' | 'analyzing' | 'done' | 'failed'

export interface UploadState {
  phase: UploadPhase
  uploadPercent: number
  /** Status/progress of the match on the server once the upload finished. */
  matchStatus: MatchStatus | null
  analysisPercent: number
  matchId: number | null
  error: string | null
}

const initialState: UploadState = {
  phase: 'idle',
  uploadPercent: 0,
  matchStatus: null,
  analysisPercent: 0,
  matchId: null,
  error: null,
}

const FALLBACK_POLL_MS = 5000

/** Upload a video, then follow its analysis live via SignalR (with a polling fallback). */
export function useUpload() {
  const [state, setState] = useState<UploadState>(initialState)
  const abortRef = useRef<AbortController | null>(null)

  const applyStatus = useCallback((status: MatchStatus, progress: number, error?: string | null) => {
    setState((s) => {
      if (s.phase !== 'analyzing') return s
      if (status === 'done') return { ...s, phase: 'done', matchStatus: status, analysisPercent: 100 }
      if (status === 'failed')
        return { ...s, phase: 'failed', matchStatus: status, error: error ?? 'Analysis failed.' }
      return { ...s, matchStatus: status, analysisPercent: progress }
    })
  }, [])

  useMatchProgress((p) => {
    if (p.matchId !== state.matchId) return
    // A failure's message is only in the match details.
    if (p.status === 'failed') {
      void getMatch(p.matchId).then((m) => applyStatus(m.status, m.progress, m.error), () => applyStatus('failed', 0))
    } else applyStatus(p.status, p.progress)
  })

  useEffect(() => {
    if (state.phase !== 'analyzing' || state.matchId === null) return
    const id = state.matchId
    const timer = setInterval(() => {
      getMatch(id).then((m) => applyStatus(m.status, m.progress, m.error), () => {})
    }, FALLBACK_POLL_MS)
    return () => clearInterval(timer)
  }, [state.phase, state.matchId, applyStatus])

  useEffect(() => () => abortRef.current?.abort(), [])

  const start = useCallback(async (file: File, title: string) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setState({ ...initialState, phase: 'uploading' })
    try {
      const match = await uploadMatch(
        file,
        title,
        (percent) => setState((s) => ({ ...s, uploadPercent: percent })),
        controller.signal,
      )
      setState((s) => ({
        ...s,
        phase: 'analyzing',
        uploadPercent: 100,
        matchId: match.id,
        matchStatus: match.status,
        analysisPercent: match.progress,
      }))
    } catch (e) {
      if (controller.signal.aborted) return
      setState((s) => ({ ...s, phase: 'failed', error: getErrorMessage(e) }))
    }
  }, [])

  const cancel = useCallback(() => {
    abortRef.current?.abort()
    setState(initialState)
  }, [])

  const reset = useCallback(() => setState(initialState), [])

  return { state, start, cancel, reset }
}
