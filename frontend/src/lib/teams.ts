import type { MatchStats, MatchSummary, TeamIndex, TeamKey } from '../types/match'
import { contrast, deltaE } from './color'
import { roundPercents } from './format'

export const TEAM_INDICES: readonly TeamIndex[] = [0, 1]
export const teamKey = (i: TeamIndex): TeamKey => (i === 0 ? 'team_0' : 'team_1')

/** Ellipse colors the analyzer draws in the annotated video (analyzer.TEAM_DRAW_COLORS). */
export const VIDEO_MARKER_COLORS: Record<TeamIndex, string> = { 0: '#00BFFF', 1: '#FF1493' }

/** Card surface the charts sit on; keep in sync with --surface in index.css. */
export const CHART_SURFACE = '#111a2b'

const MIN_TEAM_DELTA_E = 15
const MIN_SURFACE_CONTRAST = 3

/** Matches the labels burned into the annotated video ("Team 0" / "Team 1"). */
export const defaultTeamName = (i: TeamIndex) => `Team ${i}`

export function teamName(match: Pick<MatchSummary, 'team0Name' | 'team1Name'>, i: TeamIndex): string {
  return (i === 0 ? match.team0Name : match.team1Name) || defaultTeamName(i)
}

/** Everything the stats components need to show one team. */
export interface TeamDisplay {
  index: TeamIndex
  name: string
  /** Real shirt color (swatch). */
  shirtColor: string
  /** Ellipse color in the annotated video. */
  markerColor: string
  /** Color for chart marks. */
  chartColor: string
  /** Percent with one decimal; the two teams sum to exactly 100. */
  possession: number
  passes: number
  turnoversLost: number
}

export function teamDisplays(match: Pick<MatchSummary, 'team0Name' | 'team1Name'>, stats: MatchStats): TeamDisplay[] {
  const palette = teamPalette(stats)
  // One decimal, normalized so the two shown values always add up to 100.0.
  const possession = roundPercents(TEAM_INDICES.map((i) => stats.possession_percent[teamKey(i)]), 1)
  return TEAM_INDICES.map((i) => ({
    index: i,
    name: teamName(match, i),
    shirtColor: palette.shirt[i],
    markerColor: VIDEO_MARKER_COLORS[i],
    chartColor: palette.chart[i],
    possession: possession[i],
    passes: stats.passes[teamKey(i)],
    turnoversLost: stats.turnovers_lost[teamKey(i)],
  }))
}

export interface TeamPalette {
  /** Real shirt colors from KMeans. */
  shirt: Record<TeamIndex, string>
  /** Colors used for chart marks: shirt colors when they are distinguishable, else video marker colors. */
  chart: Record<TeamIndex, string>
  usingFallback: boolean
}

/**
 * Shirt colors are data, not a designed palette: two similar kits or a near-black kit
 * on the dark surface would be unreadable, so fall back to the video marker colors.
 */
export function teamPalette(stats: Pick<MatchStats, 'team_colors'>): TeamPalette {
  const shirt = { 0: stats.team_colors.team_0, 1: stats.team_colors.team_1 }
  const distinct = deltaE(shirt[0], shirt[1]) >= MIN_TEAM_DELTA_E
  const visible = TEAM_INDICES.every((i) => contrast(shirt[i], CHART_SURFACE) >= MIN_SURFACE_CONTRAST)
  const usingFallback = !(distinct && visible)
  return { shirt, chart: usingFallback ? VIDEO_MARKER_COLORS : shirt, usingFallback }
}
