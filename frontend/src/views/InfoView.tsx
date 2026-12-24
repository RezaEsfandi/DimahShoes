import Image from 'next/image'
import Link from 'next/link'
import { mediaUrl } from '@/lib/catalog'
import type { InformationPageKey, StorefrontContent } from '@/lib/storefront-content'

export default function InfoView({ content, name }: { content: StorefrontContent; name: InformationPageKey }) {
  const page = content.pages[name]
  const at = `pages.${name}`
  return (
    <article className="shop pt-12">
      <header className="max-w-3xl">{page.eyebrow && <p data-edit={`${at}.eyebrow`}>{page.eyebrow}</p>}<h1 data-edit={`${at}.title`} className="sign text-5xl sm:text-6xl">{page.title}</h1><p data-edit={`${at}.description`} className="mt-4 text-[17px] leading-8">{page.description}</p></header>
      {page.image && <Image src={mediaUrl(page.image)} alt="" data-edit={`${at}.image`} width={1400} height={1000} sizes="(min-width: 768px) 640px, 100vw" className="mt-8 w-full max-w-xl" />}
      <div className="mt-10 max-w-4xl divide-y divide-line border-y border-line">
        {page.sections.map((section, index) => <section key={index} className="grid gap-x-10 gap-y-2 py-7 md:grid-cols-[230px_1fr]"><h2 data-edit={`${at}.sections.${index}.title`} className="text-lg font-bold">{section.title}</h2><p data-edit={`${at}.sections.${index}.body`} className="whitespace-pre-line leading-8">{section.body}</p></section>)}
      </div>
      {page.cta_label && <p className="mt-8"><Link href={page.cta_href} data-edit={`${at}.cta_label`} className="btn-main">{page.cta_label}</Link></p>}
    </article>
  )
}
