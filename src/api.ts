export type User = {
  id: number
  username: string
  displayName: string
  isSuperadmin: boolean
}

export type Game = {
  id: number
  title: string
  platform: 'switch1' | 'switch2'
  coverUrl: string | null
  owner: { id: number; displayName: string } | null
  originalOwner: { id: number; displayName: string } | null
  assignedAt: string | null
  heldFor: string | null
  createdBy: number
  createdAt: string
  historyCount: number
}

export type HistoryEntry = {
  id: number
  kind: 'possession' | 'original'
  owner: { id: number; displayName: string }
  assignedBy: { id: number; displayName: string }
  assignedAt: string
  heldFor: string | null
  isFirst: boolean
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status}`)
  }
  return data as T
}

export const api = {
  me: () => request<{ user: User }>('/api/me'),
  login: (username: string, password: string) =>
    request<{ user: User }>('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/logout', { method: 'POST' }),
  users: () => request<{ users: User[] }>('/api/users'),
  createUser: (body: { username: string; displayName: string; password: string }) =>
    request<{ user: User }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resetPassword: (id: number, password: string) =>
    request<{ ok: boolean }>(`/api/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/users/me/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  games: (q = '') =>
    request<{ games: Game[] }>(`/api/games${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createGame: (body: { title: string; platform: string }) =>
    request<{ game: Game }>('/api/games', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  assign: (gameId: number, ownerUserId: number) =>
    request<{ game: Game }>(`/api/games/${gameId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ ownerUserId }),
    }),
  claimOriginal: (gameId: number) =>
    request<{ game: Game; history: HistoryEntry[] }>(
      `/api/games/${gameId}/claim-original`,
      { method: 'POST' }
    ),
  history: (gameId: number) =>
    request<{ gameId: number; title: string; history: HistoryEntry[] }>(
      `/api/games/${gameId}/history`
    ),
  deleteHistory: (gameId: number, historyId: number) =>
    request<{ game: Game; history: HistoryEntry[] }>(
      `/api/games/${gameId}/history/${historyId}`,
      { method: 'DELETE' }
    ),
  deleteGame: (gameId: number) =>
    request<{ ok: boolean }>(`/api/games/${gameId}`, { method: 'DELETE' }),
}
