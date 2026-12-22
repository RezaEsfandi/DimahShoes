import 'server-only'
import { cache } from 'react'
import { fetchServerApi } from './server-api'
import { mergeStorefrontContent, storefrontDefaults } from './storefront-content'

export const getPublishedStorefront = cache(async () => {
  try {
    const response = await fetchServerApi('/auth/storefront/', { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    return response.ok ? mergeStorefrontContent(await response.json()) : storefrontDefaults
  } catch { return storefrontDefaults }
})
