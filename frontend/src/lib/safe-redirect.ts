/** Only same-origin paths survive; `//evil`, `/\evil`, schemes and control characters do not. */
export function safeRedirect(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback
  try {
    const url = new URL(value, 'https://self.invalid')
    if (url.origin !== 'https://self.invalid' || url.pathname.startsWith('//') || url.pathname.startsWith('/auth/')) return fallback
    return url.pathname + url.search
  } catch { return fallback }
}
