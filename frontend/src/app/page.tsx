import Image from 'next/image'
import Link from 'next/link'
import FootSizer from '@/components/shop/FootSizer'
import ProductCard from '@/components/shop/ProductCard'
import SizeRuler from '@/components/shop/SizeRuler'
import { Stars } from '@/components/ui/bits'
import { mediaUrl } from '@/lib/catalog'
import { getPublishedStorefront } from '@/lib/published-storefront'
import { getApprovedReviews, getCategories, getFeatured } from '@/lib/server-catalog'

export default async function HomePage() {
  const [content, categories, featured, reviews] = await Promise.all([getPublishedStorefront(), getCategories(), getFeatured(), getApprovedReviews()])
  const { home } = content
  const cells = home.categories.filter((item) => item.enabled)
  const shelves = categories.map((department) => ({
    department, cells: cells.filter((item) => new URL(item.href, 'http://x').searchParams.get('categories')?.startsWith(`${department.slug}-`)),
  })).filter((shelf) => shelf.cells.length)
  const stray = cells.filter((item) => !shelves.some((shelf) => shelf.cells.includes(item)))

  return (
    <>
      {home.hero.enabled && (
        <section className="relative overflow-hidden bg-box-blue">
          <div aria-hidden="true" className="absolute bottom-0 end-0 h-[calc(62px+28vw)] w-full bg-gum lg:h-full lg:w-[38%]" />
          <div className="shop relative grid lg:grid-cols-[1fr_1.35fr] lg:items-end">
            <div className="pb-6 pt-14 lg:pb-20 lg:pt-24">
              <h1 className="sign text-[52px] leading-[1.05] text-oxblood sm:text-7xl xl:text-[92px]">{home.hero.title.split(/(?<=،)\s+/).map((line) => <span key={line} className="block">{line} </span>)}</h1>
              <p className="mt-5 max-w-md text-[17px] leading-8">{home.hero.description}</p>
              <p className="mt-6 flex flex-wrap gap-x-7 gap-y-2 text-[17px]">
                {home.hero.primary_label && <Link href={home.hero.primary_href} className="font-bold underline decoration-oxblood decoration-2 underline-offset-8">{home.hero.primary_label}</Link>}
                {home.hero.secondary_label && <Link href={home.hero.secondary_href} className="font-bold underline decoration-oxblood decoration-2 underline-offset-8">{home.hero.secondary_label}</Link>}
              </p>
            </div>
            {home.hero.image && <Image src={mediaUrl(home.hero.image)} alt="یک کفش پاشنه‌بلند زنانه کنار یک نیم‌بوت مردانه" width={1800} height={760} priority sizes="(min-width: 1024px) 60vw, 100vw" className="step-on -mb-px w-full object-contain object-bottom" />}
          </div>
          <div className="relative border-t-[3px] border-ink bg-white"><div className="shop"><SizeRuler /></div></div>
        </section>
      )}

      {shelves.length > 0 && (
        <section className="shop pt-20" aria-labelledby="shelves">
          <h2 id="shelves" className="sr-only">{home.categories_title}</h2>
          <div className="space-y-16">
            {shelves.map(({ department, cells: items }, index) => (
              <div key={department.id} className="grid gap-y-6 lg:grid-cols-[190px_1fr]">
                <Link href={`/products?categories=${department.slug}`} className={`sign flex items-center justify-between rounded px-5 py-3 text-4xl text-white lg:me-6 lg:flex-col lg:items-start lg:justify-end lg:rounded-none lg:rounded-t lg:pb-4 lg:text-5xl ${index % 2 ? 'bg-navy hover:bg-ink' : 'bg-anar hover:bg-oxblood'}`}>
                  {department.name}<span className="font-sans text-sm font-bold underline underline-offset-4">همه را ببین</span>
                </Link>
                <Shelf items={items} />
              </div>
            ))}
          </div>
        </section>
      )}
      {stray.length > 0 && <section className="shop pt-16"><Shelf items={stray} /></section>}

      {home.best_sellers.enabled && featured.length > 0 && (
        <section className="shop pt-24" aria-labelledby="counter">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div><h2 id="counter" className="sign text-3xl sm:text-[42px]">{home.best_sellers.title}</h2>{home.best_sellers.subtitle && <p className="mt-1 text-ink-soft">{home.best_sellers.subtitle}</p>}</div>
            <Link href={home.best_sellers.href} className="link">{home.best_sellers.link_label}</Link>
          </div>
          <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{featured.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}</div>
        </section>
      )}

      {home.seasonal.enabled && (
        <section className="mt-24 overflow-hidden bg-oxblood text-white">
          <div className="shop grid items-end gap-x-10 lg:grid-cols-[1fr_1.5fr]">
            <div className="pt-14 lg:pb-16 lg:pt-20">
              {home.seasonal.eyebrow && <p>{home.seasonal.eyebrow}</p>}
              <h2 className="sign text-4xl sm:text-6xl">{home.seasonal.title}</h2>
              <p className="mt-4 max-w-md leading-8 text-white/90">{home.seasonal.description}</p>
              {home.seasonal.cta_label && <Link href={home.seasonal.cta_href} className="btn mt-7 bg-gum text-ink hover:bg-white">{home.seasonal.cta_label}</Link>}
            </div>
            {home.seasonal.image && <Image src={mediaUrl(home.seasonal.image)} alt="" width={1600} height={900} sizes="(min-width: 1024px) 60vw, 100vw" className="-mb-2 -mt-16 w-full sm:-mt-24 lg:mt-0" />}
          </div>
        </section>
      )}

      <section id="size" className="shop scroll-mt-6 pt-24"><FootSizer /></section>

      {home.story.enabled && (
        <section className="shop grid items-center gap-8 pt-24 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          {home.story.image && <Image src={mediaUrl(home.story.image)} alt="" width={1400} height={1000} sizes="(min-width: 1024px) 50vw, 100vw" className="w-full" />}
          <div>
            {home.story.eyebrow && <p>{home.story.eyebrow}</p>}
            <h2 className="sign text-3xl sm:text-[42px]">{home.story.title}</h2>
            <p className="mt-4 max-w-prose whitespace-pre-line text-[16px] leading-9">{home.story.description}</p>
            {home.story.cta_label && <Link href={home.story.cta_href} className="link mt-5 inline-block">{home.story.cta_label}</Link>}
          </div>
        </section>
      )}

      {home.testimonials.enabled && reviews.length > 0 && (
        <section className="shop pt-24">
          <h2 className="sign text-3xl sm:text-[42px]">{home.testimonials.title}</h2>
          <div className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {reviews.map((review) => (
              <blockquote key={review.id} className="border-t-2 border-ink pt-4">
                <Stars value={review.rating} /><p className="mt-2 line-clamp-5 leading-8">{review.comment}</p>
                <footer className="mt-3 text-sm text-ink-soft">{review.user.full_name}، دربارهٔ <Link href={`/products/${review.product_slug}`} className="underline">{review.product_name}</Link></footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {content.benefits.some((item) => item.enabled) && (
        <section className="shop pt-24" aria-labelledby="before">
          <h2 id="before" className="sign text-3xl sm:text-[42px]">{home.benefits_title}</h2>
          <dl className="mt-6 divide-y divide-line border-y border-line">
            {content.benefits.filter((item) => item.enabled).map((item) => <div key={item.title} className="grid gap-x-10 gap-y-1 py-5 sm:grid-cols-[280px_1fr]"><dt className="text-[17px] font-bold">{item.title}</dt><dd className="text-ink-soft">{item.description}</dd></div>)}
          </dl>
        </section>
      )}
    </>
  )
}

function Shelf({ items }: { items: { title: string; subtitle: string; image: string; href: string }[] }) {
  return (
    <ul className="grid grid-cols-3 gap-y-7 self-end lg:grid-cols-6">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="group block">
            <span className="flex h-24 items-end justify-center px-1 sm:h-36 lg:h-40"><Image src={mediaUrl(item.image)} alt="" width={560} height={396} sizes="(min-width: 1024px) 180px, 33vw" className="max-h-full w-auto object-contain object-bottom" /></span>
            <span className="board block" />
            <span className="mt-3 block text-center font-bold group-hover:underline">{item.title}</span>
            {item.subtitle && <span className="block text-center text-[13px] text-ink-soft">{item.subtitle}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
