import type { MatchStatus } from '../types/match'
import { Icon } from './Icon'
import { ProgressBar } from './ProgressBar'

type Step = 'upload' | 'queue' | 'analyze' | 'done'

const STEPS: { key: Step; label: string }[] = [
  { key: 'upload', label: 'Upload' },
  { key: 'queue', label: 'Queue' },
  { key: 'analyze', label: 'Detect & track' },
  { key: 'done', label: 'Stats ready' },
]

interface AnalysisProgressProps {
  /** null while the file is still uploading. */
  status: MatchStatus | null
  uploadPercent?: number
  analysisPercent: number
}

function currentStep(status: MatchStatus | null): Step {
  switch (status) {
    case null:
      return 'upload'
    case 'pending':
    case 'queued':
      return 'queue'
    case 'processing':
      return 'analyze'
    default:
      return 'done'
  }
}

function caption(status: MatchStatus | null, uploadPercent: number, analysisPercent: number) {
  switch (status) {
    case null:
      return `Uploading video… ${uploadPercent}%`
    case 'pending':
      return 'Waiting for the ML service…'
    case 'queued':
      return 'Queued — another match is being analyzed.'
    case 'processing':
      return analysisPercent < 5
        ? 'Learning team colors…'
        : `Tracking players and ball… ${analysisPercent}%`
    case 'done':
      return 'Analysis complete.'
    case 'failed':
      return 'Analysis failed.'
  }
}

/** Step tracker + bar for a match moving through upload → queue → analysis. */
export function AnalysisProgress({ status, uploadPercent = 100, analysisPercent }: AnalysisProgressProps) {
  const active = currentStep(status)
  const activeIndex = STEPS.findIndex((s) => s.key === active)
  const value = status === null ? uploadPercent : status === 'done' ? 100 : analysisPercent
  const waiting = status === 'pending' || status === 'queued'

  return (
    <div className="analysis">
      <ol className="steps">
        {STEPS.map((step, i) => {
          const state = i < activeIndex || status === 'done' ? 'done' : i === activeIndex ? 'active' : 'todo'
          return (
            <li key={step.key} className={`steps__item steps__item--${state}`}>
              <span className="steps__dot">{state === 'done' ? <Icon name="check" size={13} /> : i + 1}</span>
              {step.label}
            </li>
          )
        })}
      </ol>
      <ProgressBar value={value} indeterminate={waiting} label="Analysis progress" />
      <p className="analysis__caption" aria-live="polite">
        {caption(status, uploadPercent, analysisPercent)}
      </p>
    </div>
  )
}
