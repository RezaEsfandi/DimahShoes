import Link from 'next/link'
import type { StorefrontContent } from '@/lib/storefront-content'

export default function FaqView({ content, editing = false }: { content: StorefrontContent; editing?: boolean }) {
  const page = content.pages.faq
  return (
    <div className="shop pt-12">
      <h1 data-edit="pages.faq.title" className="sign text-5xl sm:text-6xl">{page.title}</h1><p data-edit="pages.faq.description" className="mt-4 text-[17px]">{page.description}</p>
      <div className="mt-8 max-w-3xl divide-y divide-line border-y border-line">
        {page.items.map((item, index) => <details key={index} open={editing || undefined} className="group"><summary className="flex items-center justify-between gap-4 py-4 text-[17px] font-bold"><span data-edit={`pages.faq.items.${index}.question`}>{item.question}</span><span aria-hidden="true" className="text-2xl font-normal text-oxblood group-open:rotate-45">+</span></summary><p data-edit={`pages.faq.items.${index}.answer`} className="whitespace-pre-line pb-6 leading-8">{item.answer}</p></details>)}
      </div>
      <p className="mt-8"><b data-edit="pages.faq.cta_title">{page.cta_title}</b> <span data-edit="pages.faq.cta_description">{page.cta_description}</span> <Link href={page.cta_href} data-edit="pages.faq.cta_label" className="link">{page.cta_label}</Link></p>
    </div>
  )
}
