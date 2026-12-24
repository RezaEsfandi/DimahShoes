/** @type {import('next').NextConfig} */
const remotePatterns = [
  { protocol: 'http', hostname: 'localhost' },
  { protocol: 'http', hostname: '127.0.0.1' },
  { protocol: 'https', hostname: '**.amazonaws.com' },
]

try {
  const apiUrl = new URL(process.env.NEXT_PUBLIC_API_URL || '')
  remotePatterns.push({
    protocol: apiUrl.protocol.replace(':', ''),
    hostname: apiUrl.hostname,
    ...(apiUrl.port ? { port: apiUrl.port } : {}),
  })
} catch {}

for (const host of (process.env.NEXT_PUBLIC_IMAGE_HOSTS || '').split(',').map((value) => value.trim()).filter(Boolean)) {
  remotePatterns.push({ protocol: 'https', hostname: host })
}

const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: __dirname,
  reactStrictMode: true,
  images: {
    remotePatterns,
    // Local Django media is loaded directly in the browser. The optimizer's
    // protection against fetching private network addresses remains enabled.
    unoptimized: ['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1').hostname,
    ),
  },
  poweredByHeader: false,
  async headers() {
    const headers = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    ]
    if ((process.env.NEXT_PUBLIC_SITE_URL || '').startsWith('https://')) {
      headers.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000' })
    }
    // The older header cannot name an allowed site, so /preview relies on frame-ancestors alone (src/proxy.ts).
    return [{ source: '/:path*', headers }, { source: '/((?!preview$).*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] }]
  },
}

module.exports = nextConfig
