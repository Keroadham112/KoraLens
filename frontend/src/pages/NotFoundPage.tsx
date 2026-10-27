import { Link } from 'react-router-dom'
import { EmptyState } from '../components/Feedback'

export function NotFoundPage() {
  return (
    <EmptyState
      title="Off the pitch"
      action={
        <Link to="/" className="button">
          Back to matches
        </Link>
      }
    >
      This page doesn’t exist.
    </EmptyState>
  )
}
