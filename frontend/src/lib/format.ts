/** 75.4 → "1:15" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export const formatDate = (iso: string) => dateFormat.format(new Date(iso))

export const formatPercent = (value: number, digits = 0) => `${value.toFixed(digits)}%`

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

/**
 * Rounds shares to `digits` decimals so they still add up to exactly 100 (largest-remainder method):
 * 42.5 / 57.5 at 0 digits gives 43 / 57 instead of 43 / 58.
 */
export function roundPercents(values: number[], digits = 0): number[] {
  const total = values.reduce((sum, v) => sum + v, 0)
  if (total <= 0) return values.map(() => 0)
  const scale = 10 ** digits
  const exact = values.map((v) => (v / total) * 100 * scale)
  const units = exact.map(Math.floor)
  const missing = 100 * scale - units.reduce((sum, u) => sum + u, 0)
  const byRemainder = exact.map((_, i) => i).sort((a, b) => exact[b] - units[b] - (exact[a] - units[a]))
  for (const i of byRemainder.slice(0, missing)) units[i] += 1
  return units.map((u) => u / scale)
}
