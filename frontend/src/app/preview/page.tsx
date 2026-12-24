import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminOrigin } from '@/lib/admin-origin'
import { getHomeData } from '@/lib/home-data'
import { isPreviewPage } from './pages'
import Preview from './Preview'

export const metadata: Metadata = { title: 'پیش‌نمایش', robots: { index: false, follow: false } }

/** The shop as the panel shows it for editing. It holds nothing private: drafts arrive from the panel's window. */
export default async function PreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const origin = adminOrigin()
  const { page = 'home' } = await searchParams
  if (!origin || !isPreviewPage(page)) notFound()
  return <Preview page={page} panel={origin} home={page === 'home' ? await getHomeData() : null} />
}
