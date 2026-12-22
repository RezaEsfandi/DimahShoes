import type { MetadataRoute } from 'next'
import { publicRoutes, siteUrl } from '@/lib/seo'
import { fetchServerApi } from '@/lib/server-api'
import { getPublishedStorefront } from '@/lib/published-storefront'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const content = await getPublishedStorefront()
  const disabled = new Set(['about', 'shipping', 'returns', 'privacy'].filter(key => !content.pages[key as 'about'].enabled).map(key => `/${key}`))
  const entries: MetadataRoute.Sitemap = publicRoutes.filter(path => !disabled.has(path)).map(path => ({ url: `${siteUrl}${path}`, changeFrequency: 'weekly', priority: path === '/' ? 1 : 0.7 }))
  let page = 1
  try {
    while (page <= 500) {
      const response = await fetchServerApi(`/products/?page=${page}&page_size=100`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      if (!response.ok) break
      const data = await response.json()
      for (const product of data.results || []) entries.push({ url: `${siteUrl}/products/${encodeURIComponent(product.slug)}`, changeFrequency: 'weekly', priority: 0.8 })
      if (!data.next) break
      page += 1
    }
  } catch {
    // Public information pages remain discoverable during an API outage.
  }
  return entries
}
