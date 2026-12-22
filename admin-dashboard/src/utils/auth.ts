import axios from 'axios'

export const API_URL: string = (import.meta as any).env?.VITE_API_URL || 'http://localhost:8300/api/v1'

export interface AuthUser { id: number; name: string; email: string; role: string }

/**
 * The short-lived access token stays in memory. The refresh token is an HttpOnly
 * cookie, so script on this page (ours or injected) can never read it.
 */
let accessToken: string | null = null
let currentUser: AuthUser | null = null
let inFlight: Promise<boolean> | null = null
const cookies = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 15000 })

const keep = (data: { access: string; user: AuthUser }) => { accessToken = data.access; currentUser = data.user }
const forget = () => { accessToken = null; currentUser = null }

async function requestRefresh(): Promise<boolean> {
  try {
    keep((await cookies.post('/auth/admin/refresh/')).data)
    return true
  } catch (error: any) {
    if ([401, 403].includes(error.response?.status)) { forget(); return false }
    throw error
  }
}

export const authUtils = {
  getToken: () => accessToken,
  getCurrentUser: () => currentUser,

  /** The cookie rotates on use, so tabs take turns and a tab asks only once at a time. */
  refresh(): Promise<boolean> {
    if (inFlight) return inFlight
    const attempt = async (): Promise<boolean> => (navigator.locks ? navigator.locks.request('dimah-staff-session', requestRefresh) : requestRefresh())
    const running = attempt().finally(() => { inFlight = null })
    inFlight = running
    return running
  },

  async login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      keep((await cookies.post('/auth/admin/login/', { email, password })).data)
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.response?.data?.message || error.response?.data?.detail || 'ورود انجام نشد. اتصال اینترنت را بررسی کنید.' }
    }
  },

  /** Throws when the server did not end the session, so the page never claims a sign-out that did not happen. */
  async logout(): Promise<void> {
    await cookies.post('/auth/admin/logout/')
    forget()
  },
}
