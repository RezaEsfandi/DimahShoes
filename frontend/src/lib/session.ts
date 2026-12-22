import { create } from 'zustand'
import { browserApiUrl } from './api-base'

export type User = { id: number; mobile: string; full_name: string; email: string; avatar?: string | null }
type Status = 'loading' | 'guest' | 'member'

/**
 * The access token lives in this module and nowhere else. The refresh token is
 * an HttpOnly cookie that this code cannot read. HINT only records that a
 * session probably exists, so guests do not trigger a refused request.
 */
const HINT = 'dimah-signed-in'
let accessToken: string | null = null
let inFlight: Promise<string | null> | null = null

export const useSession = create<{ status: Status; user: User | null }>(() => ({ status: 'loading', user: null }))

export const getAccessToken = () => accessToken

export function openSession(token: string, user: User) {
  accessToken = token
  localStorage.setItem(HINT, '1')
  useSession.setState({ status: 'member', user })
}

export function closeSession() {
  accessToken = null
  localStorage.removeItem(HINT)
  useSession.setState({ status: 'guest', user: null })
}

/** Drops the session without telling the page, for a sign-out that ends in a full page load. */
export function forgetSession() {
  accessToken = null
  localStorage.removeItem(HINT)
}

export function updateSessionUser(user: Partial<User>) {
  useSession.setState((state) => (state.user ? { user: { ...state.user, ...user } } : state))
}

async function requestRefresh(): Promise<string | null> {
  const response = await fetch(`${browserApiUrl()}/auth/refresh/`, { method: 'POST', credentials: 'include' })
  if (response.status === 401 || response.status === 403) {
    closeSession()
    return null
  }
  // A network or server fault is not a sign-out: keep the hint and let the caller fail.
  if (!response.ok) throw new Error(`Session refresh failed: ${response.status}`)
  const data = await response.json()
  openSession(data.access, data.user)
  return data.access
}

/** The cookie rotates on use, so tabs take turns and one tab asks only once at a time. */
export function refreshSession(): Promise<string | null> {
  if (inFlight) return inFlight
  const attempt = async (): Promise<string | null> => (navigator.locks ? navigator.locks.request('dimah-session', requestRefresh) : requestRefresh())
  const running = attempt().finally(() => { inFlight = null })
  inFlight = running
  return running
}

export async function restoreSession() {
  if (!localStorage.getItem(HINT)) return closeSession()
  try { await refreshSession() } catch { useSession.setState({ status: 'guest', user: null }) }
}
