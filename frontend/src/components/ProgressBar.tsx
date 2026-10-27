interface ProgressBarProps {
  value: number
  label: string
  /** Animated stripes for "waiting" states where the percentage isn't moving yet. */
  indeterminate?: boolean
}

export function ProgressBar({ value, label, indeterminate = false }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div
      className={`progress${indeterminate ? ' progress--indeterminate' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : clamped}
    >
      <div className="progress__fill" style={{ width: indeterminate ? '100%' : `${clamped}%` }} />
    </div>
  )
}
