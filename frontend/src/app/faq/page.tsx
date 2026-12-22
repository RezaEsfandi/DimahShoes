import type { Metadata } from 'next'
import Link from 'next/link'
import { getPublishedStorefront } from '@/lib/published-storefront'

export async function generateMetadata(): Promise<Metadata> {
  const page = (await getPublishedStorefront()).pages.faq
  return { title: page.title, description: page.description, alternates: { canonical: '/faq' } }
}

export default async function FaqPage() {
  const page = (await getPublishedStorefront()).pages.faq
  return (
    <div className="shop pt-12">
      <h1 className="sign text-5xl sm:text-6xl">{page.title}</h1><p className="mt-4 text-[17px]">{page.description}</p>
      <div className="mt-8 max-w-3xl divide-y divide-line border-y border-line">
        {page.items.map((item) => <details key={item.question} className="group"><summary className="flex items-center justify-between gap-4 py-4 text-[17px] font-bold"><span>{item.question}</span><span aria-hidden="true" className="text-2xl font-normal text-oxblood group-open:rotate-45">+</span></summary><p className="whitespace-pre-line pb-6 leading-8">{item.answer}</p></details>)}
      </div>
      <p className="mt-8"><b>{page.cta_title}</b> {page.cta_description} <Link href={page.cta_href} className="link">{page.cta_label}</Link></p>
    </div>
  )
}
