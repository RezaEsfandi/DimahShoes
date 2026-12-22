import 'server-only'
import { cache } from 'react'
import { fetchServerApi } from './server-api'
import type { Category, ProductCardData, ProductDetail, Review } from './catalog'

async function read<T>(path: string, fallback: T, revalidate = 30): Promise<T> {
  try {
    const response = await fetchServerApi(path, { next: { revalidate }, signal: AbortSignal.timeout(5000) })
    return response.ok ? await response.json() : fallback
  } catch { return fallback }
}

export const getCategories = cache(async () => (await read<{ results: Category[] }>('/categories/', { results: [] }, 60)).results)
export const getFeatured = () => read<ProductCardData[]>('/products/featured/', [])
export const getApprovedReviews = async () => (await read<{ results: Review[] }>('/reviews/?page_size=3', { results: [] })).results
export type ProductPage = { count: number; next: string | null; previous: string | null; results: ProductCardData[] }
export const getProducts = (query: string) => read<ProductPage | null>(`/products/?${query}`, null, 15)
export const getColors = async () => (await read<{ results: { name: string; hex_code: string }[] }>('/colors/?page_size=100', { results: [] }, 60)).results
export const getSimilar = (slug: string) => read<ProductCardData[]>(`/products/${encodeURIComponent(slug)}/similar/`, [])
export const getProductReviews = async (id: number) => (await read<{ results: Review[] }>(`/reviews/?product=${id}`, { results: [] })).results

/** 'missing' and 'offline' need different pages, so they are not both null. */
export const getProduct = cache(async (slug: string): Promise<ProductDetail | 'missing' | 'offline'> => {
  try {
    const response = await fetchServerApi(`/products/${encodeURIComponent(slug)}/`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (response.status === 404) return 'missing'
    return response.ok ? await response.json() : 'offline'
  } catch { return 'offline' }
})
