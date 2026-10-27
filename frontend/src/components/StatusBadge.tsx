import type { MatchStatus } from '../types/match'
import { Icon, type IconName } from './Icon'

const STATUS: Record<MatchStatus, { label: string; icon: IconName }> = {
  pending: { label: 'Waiting', icon: 'clock' },
  queued: { label: 'Queued', icon: 'clock' },
  processing: { label: 'Analyzing', icon: 'target' },
  done: { label: 'Ready', icon: 'check' },
  failed: { label: 'Failed', icon: 'alert' },
}

export function StatusBadge({ status }: { status: MatchStatus }) {
  const { label, icon } = STATUS[status]
  return (
    <span className={`badge badge--${status}`}>
      <Icon name={icon} size={14} />
      {label}
    </span>
  )
}
