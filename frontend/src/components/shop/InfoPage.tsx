import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { mediaUrl } from '@/lib/catalog'
import { getPublishedStorefront } from '@/lib/published-storefront'
import type { InformationPageKey } from '@/lib/storefront-content'

export const infoMetadata = (key: InformationPageKey) => async (): Promise<Metadata> => {
  const page = (await getPublishedStorefront()).pages[key]
  return { title: page.title, description: page.description, alternates: { canonical: `/${key}` } }
}

export default async function InfoPage({ page: key }: { page: InformationPageKey }) {
  const page = (await getPublishedStorefront()).pages[key]
  if (!page.enabled) notFound()
  return (
    <article className="shop pt-12">
      <header className="max-w-3xl">{page.eyebrow && <p>{page.eyebrow}</p>}<h1 className="sign text-5xl sm:text-6xl">{page.title}</h1><p className="mt-4 text-[17px] leading-8">{page.description}</p></header>
      {page.image && <Image src={mediaUrl(page.image)} alt="" width={1400} height={1000} sizes="(min-width: 768px) 640px, 100vw" className="mt-8 w-full max-w-xl" />}
      <div className="mt-10 max-w-4xl divide-y divide-line border-y border-line">
        {page.sections.map((section) => <section key={section.title} className="grid gap-x-10 gap-y-2 py-7 md:grid-cols-[230px_1fr]"><h2 className="text-lg font-bold">{section.title}</h2><p className="whitespace-pre-line leading-8">{section.body}</p></section>)}
      </div>
      {page.cta_label && <p className="mt-8"><Link href={page.cta_href} className="btn-main">{page.cta_label}</Link></p>}
    </article>
  )
}
