/** The one site allowed to frame /preview. Without it the preview does not exist. */
export function adminOrigin(): string | null {
  const api = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1')
  const value = process.env.ADMIN_ORIGIN || (['localhost', '127.0.0.1'].includes(api.hostname) && api.port === '8300' ? 'http://localhost:3302' : '')
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname) ? url.origin : null
  } catch { return null }
}
