import defaults from '@/content/storefront-defaults.json'

export type StorefrontContent = typeof defaults & {
  navigation_auto_categories: boolean
  footer: typeof defaults.footer & { copyright: string }
  home: typeof defaults.home & { categories_title: string; categories_subtitle: string; benefits_title: string; benefits_subtitle: string }
}
export type InformationPageKey = 'about' | 'privacy' | 'returns' | 'shipping'
export const storefrontDefaults = defaults as StorefrontContent

export function isPublishedStorefrontLink(content: StorefrontContent, href: string): boolean {
  const path = href.split(/[?#]/)[0].replace(/\/$/, '').slice(1)
  return !['about', 'privacy', 'returns', 'shipping'].includes(path) || content.pages[path as InformationPageKey].enabled
}

// Stored content is validated by Django. Keep a complete local fallback when
// the API is unavailable or an older server returns a partial response.
function mergeValue(fallback: unknown, value: unknown): unknown {
  if (Array.isArray(fallback)) {
    if (!Array.isArray(value)) return fallback
    return value.map(item => fallback.length ? mergeValue(fallback[0], item) : item)
  }
  if (fallback && typeof fallback === 'object') {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
    return Object.fromEntries(Object.entries(fallback).map(([key, item]) => [key, mergeValue(item, source[key])]))
  }
  return typeof fallback === typeof value ? value : fallback
}

export function mergeStorefrontContent(value: unknown): StorefrontContent {
  if (!value || typeof value !== 'object' || (value as { version?: number }).version !== 1) return storefrontDefaults
  return mergeValue(storefrontDefaults, value) as StorefrontContent
}
