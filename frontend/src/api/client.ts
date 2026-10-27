import axios, { isAxiosError, isCancel } from 'axios'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5218').replace(/\/$/, '')

export const http = axios.create({ baseURL: API_BASE_URL })

/** Absolute URL for a backend-relative path such as "/api/matches/1/video". */
export const apiUrl = (path: string) => `${API_BASE_URL}${path}`

interface ProblemDetails {
  title?: string
  detail?: string
  errors?: Record<string, string[]>
}

/** Human-readable message from an axios error or ASP.NET ProblemDetails response. */
export function getErrorMessage(error: unknown): string {
  if (isCancel(error)) return 'Cancelled.'
  if (isAxiosError<ProblemDetails>(error)) {
    if (!error.response) return `Can't reach the server at ${API_BASE_URL}. Is the backend running?`
    const problem = error.response.data
    const fieldErrors = problem?.errors ? Object.values(problem.errors).flat() : []
    if (fieldErrors.length) return fieldErrors.join(' ')
    if (error.response.status === 413) return 'The file is too large.'
    return problem?.detail ?? problem?.title ?? `Request failed (${error.response.status}).`
  }
  return error instanceof Error ? error.message : 'Something went wrong.'
}
