export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1').replace(/\/$/, '')

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * The session cookie is SameSite=Strict, and browsers treat localhost and
 * 127.0.0.1 as different sites. During development, follow the page's own host.
 */
export function browserApiUrl(): string {
  if (typeof window === 'undefined') return API_URL
  const url = new URL(API_URL)
  if (LOOPBACK.has(url.hostname) && LOOPBACK.has(window.location.hostname)) url.hostname = window.location.hostname
  return url.href.replace(/\/$/, '')
}
