import { useState, type ElementType } from 'react'
import { getErrorMessage } from '../api/client'
import { Icon } from './Icon'

interface EditableTextProps {
  value: string
  /** Shown (muted) when value is empty, e.g. a default team name. */
  placeholder?: string
  label: string
  maxLength: number
  onSave: (value: string) => Promise<void>
  as?: ElementType
  className?: string
  /** Disallow saving an empty value (titles); team names may be cleared. */
  required?: boolean
}

/**
 * Inline-editable text for user content in Arabic or English: dir="auto" picks
 * right-to-left or left-to-right from the first strong character.
 */
export function EditableText({
  value,
  placeholder,
  label,
  maxLength,
  onSave,
  as: Tag = 'span',
  className,
  required = false,
}: EditableTextProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const begin = () => {
    setDraft(value)
    setError(null)
    setEditing(true)
  }

  const save = async () => {
    const next = draft.trim()
    if (next === value.trim()) return setEditing(false)
    if (required && !next) return setError('This can’t be empty.')
    setSaving(true)
    try {
      await onSave(next)
      setEditing(false)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <span className={`editable ${className ?? ''}`}>
        <Tag dir="auto" className={value ? undefined : 'editable__placeholder'}>
          {value || placeholder}
        </Tag>
        <button type="button" className="icon-button editable__edit" onClick={begin} aria-label={`Edit ${label}`}>
          <Icon name="pencil" size={15} />
        </button>
      </span>
    )
  }

  return (
    <form
      className={`editable editable--editing ${className ?? ''}`}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <input
        dir="auto"
        autoFocus
        aria-label={label}
        value={draft}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={saving}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
      />
      <button type="submit" className="icon-button icon-button--accent" disabled={saving} aria-label="Save">
        <Icon name="check" size={16} />
      </button>
      <button type="button" className="icon-button" onClick={() => setEditing(false)} aria-label="Cancel">
        <Icon name="x" size={16} />
      </button>
      {error && <span className="field-error">{error}</span>}
    </form>
  )
}
