import { useRef, useState, type DragEvent } from 'react'
import { formatBytes } from '../lib/format'
import { Icon } from './Icon'

const ACCEPTED_EXTENSIONS = ['.mp4', '.avi', '.mov', '.mkv', '.webm']

interface DropzoneProps {
  file: File | null
  onFile: (file: File | null) => void
  disabled?: boolean
}

const isAccepted = (file: File) => ACCEPTED_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(ext))

export function Dropzone({ file, onFile, disabled = false }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [rejected, setRejected] = useState<string | null>(null)

  const pick = (candidate: File | undefined) => {
    if (!candidate) return
    if (!isAccepted(candidate)) {
      setRejected(`"${candidate.name}" isn't a supported video (${ACCEPTED_EXTENSIONS.join(', ')}).`)
      return
    }
    setRejected(null)
    onFile(candidate)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled) pick(e.dataTransfer.files[0])
  }

  return (
    <div>
      <div
        className={`dropzone${dragging ? ' dropzone--active' : ''}${file ? ' dropzone--filled' : ''}${disabled ? ' dropzone--disabled' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label="Choose a match video"
      >
        <input
          ref={inputRef}
          type="file"
          accept={['video/*', ...ACCEPTED_EXTENSIONS].join(',')}
          hidden
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        {file ? (
          <div className="dropzone__file">
            <Icon name="film" size={28} />
            <div>
              <strong dir="auto">{file.name}</strong>
              <span>{formatBytes(file.size)} · click to change</span>
            </div>
            {!disabled && (
              <button
                type="button"
                className="icon-button"
                aria-label="Remove file"
                onClick={(e) => {
                  e.stopPropagation()
                  onFile(null)
                }}
              >
                <Icon name="x" />
              </button>
            )}
          </div>
        ) : (
          <div className="dropzone__empty">
            <span className="dropzone__icon">
              <Icon name="upload" size={26} />
            </span>
            <strong>Drop a match clip here</strong>
            <span>or click to browse · {ACCEPTED_EXTENSIONS.join(' ')}</span>
          </div>
        )}
      </div>
      {rejected && <p className="field-error">{rejected}</p>}
    </div>
  )
}
