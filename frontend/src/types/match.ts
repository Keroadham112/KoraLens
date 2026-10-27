export type MatchStatus = 'pending' | 'queued' | 'processing' | 'done' | 'failed'

export type TeamIndex = 0 | 1
export type TeamKey = 'team_0' | 'team_1'
export type PerTeam<T> = Record<TeamKey, T>

export interface MatchEvent {
  frame: number
  time: number
  type: 'pass' | 'turnover'
  /** Team that made the pass, or that lost the ball on a turnover. */
  team: TeamIndex
  from: number
  to: number
}

/** Stats JSON contract produced by ml-service/analyzer.py. */
export interface MatchStats {
  possession_percent: PerTeam<number>
  passes: PerTeam<number>
  turnovers_lost: PerTeam<number>
  ball_detection_rate: number
  team_colors: PerTeam<string>
  events: MatchEvent[]
}

export interface MatchSummary {
  id: number
  title: string
  team0Name: string | null
  team1Name: string | null
  createdAt: string
  status: MatchStatus
  progress: number
  error: string | null
}

export interface MatchDetail extends MatchSummary {
  videoUrl: string | null
  stats: MatchStats | null
}

/** SignalR "MatchProgress" payload. */
export interface MatchProgress {
  matchId: number
  status: MatchStatus
  progress: number
}

export interface UpdateMatchRequest {
  title?: string
  team0Name?: string
  team1Name?: string
}

export const ACTIVE_STATUSES: readonly MatchStatus[] = ['pending', 'queued', 'processing']

export const isActive = (status: MatchStatus) => ACTIVE_STATUSES.includes(status)
