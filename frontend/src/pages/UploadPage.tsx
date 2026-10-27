import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnalysisProgress } from '../components/AnalysisProgress'
import { Dropzone } from '../components/Dropzone'
import { ErrorBanner } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { useUpload } from '../hooks/useUpload'

const TITLE_MAX = 200

export function UploadPage() {
  const navigate = useNavigate()
  const { state, start, cancel, reset } = useUpload()
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')

  const busy = state.phase === 'uploading' || state.phase === 'analyzing'
  const showProgress = state.phase !== 'idle' && !(state.phase === 'failed' && state.matchId === null)

  const startOver = () => {
    reset()
    setFile(null)
    setTitle('')
  }

  return (
    <div className="upload">
      <section className="hero">
        <p className="eyebrow">Match analysis</p>
        <h1>Upload a clip, get the story of the match.</h1>
        <p className="hero__lead">
          KoraLens tracks every player and the ball, splits the teams by shirt color, and measures possession,
          passes and turnovers.
        </p>
      </section>

      <form
        className="card upload__card"
        onSubmit={(e) => {
          e.preventDefault()
          if (file) void start(file, title)
        }}
      >
        <label className="field">
          <span className="field__label">
            Match title <span className="muted">(optional · Arabic or English)</span>
          </span>
          <input
            dir="auto"
            value={title}
            maxLength={TITLE_MAX}
            disabled={busy || state.phase === 'done'}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Al Ahly vs Zamalek · الأهلي ضد الزمالك"
          />
        </label>

        <Dropzone file={file} onFile={setFile} disabled={busy || state.phase === 'done'} />

        {showProgress && (
          <AnalysisProgress
            status={state.phase === 'uploading' ? null : state.matchStatus}
            uploadPercent={state.uploadPercent}
            analysisPercent={state.analysisPercent}
          />
        )}

        {state.phase === 'failed' && state.error && <ErrorBanner message={state.error} />}

        <div className="upload__actions">
          {state.phase === 'idle' && (
            <button type="submit" className="button button--primary" disabled={!file}>
              <Icon name="target" />
              Analyze match
            </button>
          )}
          {state.phase === 'uploading' && (
            <button type="button" className="button" onClick={cancel}>
              Cancel upload
            </button>
          )}
          {state.phase === 'analyzing' && state.matchId !== null && (
            <>
              <p className="muted">You can leave this page — analysis continues on the server.</p>
              <Link to={`/matches/${state.matchId}`} className="button">
                Open match page
              </Link>
            </>
          )}
          {state.phase === 'done' && state.matchId !== null && (
            <>
              <button type="button" className="button" onClick={startOver}>
                Upload another
              </button>
              <button
                type="button"
                className="button button--primary"
                onClick={() => navigate(`/matches/${state.matchId}`)}
              >
                View match stats
                <Icon name="arrowRight" />
              </button>
            </>
          )}
          {state.phase === 'failed' && (
            <>
              {state.matchId !== null && (
                <Link to={`/matches/${state.matchId}`} className="button">
                  Open match page
                </Link>
              )}
              <button type="button" className="button button--primary" onClick={reset}>
                Try again
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  )
}
