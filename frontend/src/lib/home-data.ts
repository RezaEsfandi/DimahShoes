import 'server-only'
import { getApprovedReviews, getCategories, getFeatured, getProducts } from './server-catalog'

export async function getHomeData() {
  const [categories, featured, stocked, reviews] = await Promise.all([getCategories(), getFeatured(), getProducts('page_size=48&in_stock=true'), getApprovedReviews()])
  return { categories, featured, stocked: stocked?.results ?? [], reviews }
}
