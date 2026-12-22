type ServerApiConfig = { publicApiUrl: string; internalApiUrl?: string }

function apiBase(value: string): URL {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Invalid API base URL')
  }
  return url
}

// Pure request construction is separately testable; only the server-only wrapper
// reads private environment configuration and actually sends these requests.
export function serverApiRequest(path: string, options: RequestInit, config: ServerApiConfig): { url: string; init: RequestInit } {
  let decoded: string
  try { decoded = decodeURIComponent(path.split('?')[0]) }
  catch { throw new Error('Invalid API path') }
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('#') || decoded.includes('\\') || decoded.split('/').includes('..') || /[\u0000-\u001f\u007f]/.test(decoded)) {
    throw new Error('Invalid API path')
  }
  const publicBase = apiBase(config.publicApiUrl)
  const target = config.internalApiUrl ? apiBase(config.internalApiUrl) : publicBase
  const headers = new Headers(options.headers)
  headers.delete('host')
  headers.delete('x-forwarded-proto')
  headers.delete('x-forwarded-host')
  if (config.internalApiUrl) {
    // Django trusts forwarding headers only behind the private deployment proxy.
    // Preserve the public origin for secure redirects and absolute media URLs.
    headers.set('X-Forwarded-Host', publicBase.host)
    headers.set('X-Forwarded-Proto', publicBase.protocol.slice(0, -1))
  }
  return { url: `${target.href.replace(/\/$/, '')}${path}`, init: { ...options, headers, redirect: 'manual' } }
}
