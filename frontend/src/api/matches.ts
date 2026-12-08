import type { MatchDetail, MatchSummary, UpdateMatchRequest } from '../types/match'
import { apiUrl, http } from './client'

export async function listMatches(signal?: AbortSignal): Promise<MatchSummary[]> {
  const { data } = await http.get<MatchSummary[]>('/api/matches', { signal })
  return data
}

export async function getMatch(id: number, signal?: AbortSignal): Promise<MatchDetail> {
  const { data } = await http.get<MatchDetail>(`/api/matches/${id}`, { signal })
  return data
}

export async function uploadMatch(
  video: File,
  title: string,
  onUploadProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<MatchDetail> {
  const form = new FormData()
  form.append('video', video)
  if (title.trim()) form.append('title', title.trim())

  const { data } = await http.post<MatchDetail>('/api/matches', form, {
    signal,
    onUploadProgress: (e) => {
      if (onUploadProgress && e.total) onUploadProgress(Math.round((e.loaded / e.total) * 100))
    },
  })
  return data
}

export async function updateMatch(id: number, changes: UpdateMatchRequest): Promise<MatchDetail> {
  const { data } = await http.patch<MatchDetail>(`/api/matches/${id}`, changes)
  return data
}

export async function deleteMatch(id: number): Promise<void> {
  await http.delete(`/api/matches/${id}`)
}

/** Re-queues a failed match; the backend worker resubmits it to the ML service. */
export async function retryMatch(id: number): Promise<MatchDetail> {
  const { data } = await http.post<MatchDetail>(`/api/matches/${id}/retry`)
  return data
}

export const matchVideoUrl = (match: Pick<MatchDetail, 'videoUrl'>) =>
  match.videoUrl ? apiUrl(match.videoUrl) : null
