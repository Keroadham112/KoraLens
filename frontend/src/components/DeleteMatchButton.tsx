import { useState } from 'react'
import { getErrorMessage } from '../api/client'
import { deleteMatch } from '../api/matches'
import { isActive, type MatchSummary } from '../types/match'
import { ConfirmDialog } from './ConfirmDialog'
import { Icon } from './Icon'

interface DeleteMatchButtonProps {
  match: Pick<MatchSummary, 'id' | 'title' | 'status'>
  /** "icon" for match cards, "button" for the details header. */
  variant?: 'icon' | 'button'
  onDeleted: () => void
}

export function DeleteMatchButton({ match, variant = 'button', onDeleted }: DeleteMatchButtonProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await deleteMatch(match.id)
      setOpen(false)
      onDeleted()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button"
          className="icon-button icon-button--danger"
          onClick={() => setOpen(true)}
          aria-label={`Delete ${match.title}`}
          title="Delete match"
        >
          <Icon name="trash" size={16} />
        </button>
      ) : (
        <button type="button" className="button button--small button--ghost-danger" onClick={() => setOpen(true)}>
          <Icon name="trash" size={15} />
          Delete
        </button>
      )}
      <ConfirmDialog
        open={open}
        title="Delete this match?"
        confirmLabel="Delete match"
        busy={busy}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={() => {
          setOpen(false)
          setError(null)
        }}
      >
        <p>
          <bdi className="confirm-dialog__strong">{match.title}</bdi> and its uploaded and annotated videos will be
          permanently removed.
        </p>
        {isActive(match.status) && <p>Analysis still in progress on the ML service will finish, but its result is discarded.</p>}
      </ConfirmDialog>
    </>
  )
}
