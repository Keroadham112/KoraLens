import { useEffect, useRef, useState } from 'react'
import { onHubStatus, onMatchProgress, type HubStatus } from '../lib/signalr'
import type { MatchProgress } from '../types/match'

/** Calls handler for every SignalR "MatchProgress" event while the component is mounted. */
export function useMatchProgress(handler: (progress: MatchProgress) => void) {
  const handlerRef = useRef(handler)
  useEffect(() => {
    handlerRef.current = handler
  })
  useEffect(() => onMatchProgress((p) => handlerRef.current(p)), [])
}

export function useHubStatus(): HubStatus {
  const [status, setStatus] = useState<HubStatus>('disconnected')
  useEffect(() => onHubStatus(setStatus), [])
  return status
}
