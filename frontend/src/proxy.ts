import { NextRequest, NextResponse } from 'next/server'
import { adminOrigin } from '@/lib/admin-origin'

const LOOPBACK = new Set(['localhost', '127.0.0.1'])

function apiOrigins(): string {
  const url = new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1')
  if (!LOOPBACK.has(url.hostname)) return url.origin
  return [...LOOPBACK].map((host) => `${url.protocol}//${host}${url.port ? `:${url.port}` : ''}`).join(' ')
}

export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const dev = process.env.NODE_ENV === 'development'
  const secure = (process.env.NEXT_PUBLIC_SITE_URL || '').startsWith('https://')
  const api = apiOrigins()
  const imageHosts = (process.env.NEXT_PUBLIC_IMAGE_HOSTS || '').split(',').map((host) => host.trim()).filter(Boolean).map((host) => `https://${host}`).join(' ')
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Development tooling injects <style> tags; production allows only nonced ones.
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' data: blob: https://trustseal.enamad.ir ${api} ${imageHosts}`.trim(),
    "font-src 'self'",
    `connect-src 'self' ${api}${dev ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Only the panel may frame the shop, and only its editing copy, where nothing can be bought or submitted.
    `frame-ancestors ${(request.nextUrl.pathname === '/preview' && adminOrigin()) || "'none'"}`,
    ...(secure ? ['upgrade-insecure-requests'] : []),
  ].join('; ')

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

export const config = {
  matcher: [{
    source: '/((?!_next/static|_next/image|images/|favicon.ico).*)',
    missing: [{ type: 'header', key: 'next-router-prefetch' }, { type: 'header', key: 'purpose', value: 'prefetch' }],
  }],
}
