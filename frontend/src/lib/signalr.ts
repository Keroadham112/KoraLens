import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr'
import { API_BASE_URL } from '../api/client'
import type { MatchProgress } from '../types/match'

/** One shared connection to /hubs/matches for the whole app. */

export type HubStatus = 'connecting' | 'connected' | 'disconnected'

type ProgressHandler = (progress: MatchProgress) => void
type StatusHandler = (status: HubStatus) => void

const RETRY_MS = 5000

let connection: HubConnection | null = null
let status: HubStatus = 'disconnected'
let retryTimer: ReturnType<typeof setTimeout> | undefined
const progressHandlers = new Set<ProgressHandler>()
const statusHandlers = new Set<StatusHandler>()

function setStatus(next: HubStatus) {
  status = next
  statusHandlers.forEach((h) => h(next))
}

function getConnection(): HubConnection {
  if (connection) return connection

  connection = new HubConnectionBuilder()
    .withUrl(`${API_BASE_URL}/hubs/matches`)
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build()

  connection.on('MatchProgress', (p: MatchProgress) => progressHandlers.forEach((h) => h(p)))
  connection.onreconnecting(() => setStatus('connecting'))
  connection.onreconnected(() => setStatus('connected'))
  // Automatic reconnect gave up (or the server went away): keep retrying in the background.
  connection.onclose(() => {
    setStatus('disconnected')
    scheduleStart()
  })
  return connection
}

function scheduleStart() {
  clearTimeout(retryTimer)
  retryTimer = setTimeout(start, RETRY_MS)
}

function start() {
  const conn = getConnection()
  if (conn.state !== HubConnectionState.Disconnected) return
  setStatus('connecting')
  conn.start().then(
    () => setStatus('connected'),
    () => {
      setStatus('disconnected')
      scheduleStart()
    },
  )
}

/** Subscribe to MatchProgress events; returns an unsubscribe function. */
export function onMatchProgress(handler: ProgressHandler): () => void {
  progressHandlers.add(handler)
  start()
  return () => progressHandlers.delete(handler)
}

export function onHubStatus(handler: StatusHandler): () => void {
  statusHandlers.add(handler)
  handler(status)
  start()
  return () => statusHandlers.delete(handler)
}
