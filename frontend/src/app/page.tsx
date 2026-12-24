import { getHomeData } from '@/lib/home-data'
import { getPublishedStorefront } from '@/lib/published-storefront'
import HomeView from '@/views/HomeView'

export default async function HomePage() {
  const [content, data] = await Promise.all([getPublishedStorefront(), getHomeData()])
  return <HomeView content={content} {...data} />
}
