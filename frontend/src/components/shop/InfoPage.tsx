import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getPublishedStorefront } from '@/lib/published-storefront'
import type { InformationPageKey } from '@/lib/storefront-content'
import InfoView from '@/views/InfoView'

export const infoMetadata = (key: InformationPageKey) => async (): Promise<Metadata> => {
  const page = (await getPublishedStorefront()).pages[key]
  return { title: page.title, description: page.description, alternates: { canonical: `/${key}` } }
}

export default async function InfoPage({ page }: { page: InformationPageKey }) {
  const content = await getPublishedStorefront()
  if (!content.pages[page].enabled) notFound()
  return <InfoView content={content} name={page} />
}
