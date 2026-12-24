import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import CategoryWall from '@/components/shop/CategoryWall'
import FootSizer from '@/components/shop/FootSizer'
import LaceList from '@/components/shop/LaceList'
import ProductCard from '@/components/shop/ProductCard'
import Showcase, { type ShowcaseShoe } from '@/components/shop/Showcase'
import SizeRuler from '@/components/shop/SizeRuler'
import { Stars } from '@/components/ui/bits'
import { isPhoto, liveHref, mediaUrl, sizesOf, type Category, type ProductCardData, type Review } from '@/lib/catalog'
import type { StorefrontContent } from '@/lib/storefront-content'

export type HomeData = { categories: Category[]; featured: ProductCardData[]; stocked: ProductCardData[]; reviews: Review[] }

/** Only what the showcase draws: one side view per colour, and the sizes with a pair left. */
function forShowcase(product: ProductCardData): ShowcaseShoe {
  const views = product.colors.flatMap((color) => {
    const image = product.images.find((item) => item.color === color.id)
    return image ? [{ color: color.name, hex: color.hex_code, image: mediaUrl(image.image) }] : []
  })
  const main = product.primary_image ?? product.images[0]
  if (!views.length && main) views.push({ color: '', hex: '#8a8a8a', image: mediaUrl(main.image) })
  views.sort((a, b) => Number(b.image === mediaUrl(main?.image)) - Number(a.image === mediaUrl(main?.image)))
  return {
    id: product.id, slug: product.slug, name: product.name, price: product.price, was: product.old_price, views,
    department: product.category?.parent?.slug ?? product.category?.slug ?? '',
    sizes: product.sizes.filter((size) => size.in_stock).map((size) => size.name),
  }
}

/** The whole home page from its data. The server draws it for shoppers, the panel's preview draws it again on every keystroke. */
export default function HomeView({ content, categories, featured, stocked, reviews }: HomeData & { content: StorefrontContent }) {
  const { home } = content
  const sizes = sizesOf(categories)
  // Buttons that point at a deleted category disappear; a banner about nothing else goes with them.
  const link = (href: string) => (categories.length ? liveHref(href, categories) : href)
  const [primary, secondary, best, seasonal, story] = [home.hero.primary_href, home.hero.secondary_href, home.best_sellers.href, home.seasonal.cta_href, home.story.cta_href].map(link)
  const shoes = home.hero.live
    ? [...new Map([...featured, ...stocked].map((product) => [product.slug, product])).values()].map(forShowcase)
      .filter((shoe) => shoe.views.length)
    : []
  // Departments take turns, so the opening line-up is never all of one kind.
  const turn = new Map(shoes.map((shoe) => [shoe, shoes.filter((other) => other.department === shoe.department).indexOf(shoe)]))
  const rank = (slug: string) => categories.findIndex((item) => item.slug === slug)
  shoes.sort((a, b) => turn.get(a)! - turn.get(b)! || rank(a.department) - rank(b.department))
  const departments = categories.filter((item) => shoes.some((shoe) => shoe.department === item.slug)).map(({ slug, name, sizes: run }) => ({ slug, name, sizes: run }))

  const sections: Record<string, ReactNode> = {
    hero: home.hero.enabled && (shoes.length ? <Showcase title={home.hero.title} description={home.hero.description} shoes={shoes} departments={departments} sizes={sizes} /> : (
        <section className="bg-well">
          <div className={`relative ${isPhoto(home.hero.image) ? 'lg:min-h-[560px]' : ''}`}>
          {isPhoto(home.hero.image) && <Image src={mediaUrl(home.hero.image)} alt="" data-edit="home.hero.image" width={2000} height={1000} priority sizes="(min-width: 1024px) 60vw, 100vw" className="h-[46vw] w-full object-cover lg:absolute lg:inset-y-0 lg:end-0 lg:h-full lg:w-[58%]" />}
          <div className="shop relative grid lg:grid-cols-[1fr_1.35fr] lg:items-end">
            <div className="pb-6 pt-14 lg:pb-20 lg:pt-24">
              <h1 data-edit="home.hero.title" className="sign text-[52px] leading-none sm:text-7xl xl:text-[92px]">{home.hero.title}</h1>
              <p data-edit="home.hero.description" className="mt-5 max-w-md text-[17px] leading-8">{home.hero.description}</p>
              <p className="mt-6 flex flex-wrap gap-x-7 gap-y-2 text-[17px]">
                {home.hero.primary_label && primary && <Link href={primary} data-edit="home.hero.primary_label" className="link">{home.hero.primary_label}</Link>}
                {home.hero.secondary_label && secondary && <Link href={secondary} data-edit="home.hero.secondary_label" className="link">{home.hero.secondary_label}</Link>}
              </p>
            </div>
            {home.hero.image && !isPhoto(home.hero.image) && <Image src={mediaUrl(home.hero.image)} alt="" data-edit="home.hero.image" width={1800} height={760} priority sizes="(min-width: 1024px) 60vw, 100vw" className="w-full object-contain object-bottom" />}
          </div>
          </div>
          <div className="border-t border-ink bg-white"><div className="shop"><SizeRuler /></div></div>
        </section>
      )),

    departments: home.categories_enabled && categories.length > 0 && (
        <section className="shop pt-20" aria-labelledby="departments">
          <h2 id="departments" data-edit="home.categories_title" className="sign text-4xl sm:text-6xl">{home.categories_title}</h2>
          {home.categories_subtitle && <p data-edit="home.categories_subtitle" className="mt-2 text-ink-soft">{home.categories_subtitle}</p>}
          <div data-manage="categories" className="mt-8 space-y-14">{categories.map((department, index) => <CategoryWall key={department.id} department={department} index={index} />)}</div>
        </section>
      ),

    best_sellers: home.best_sellers.enabled && featured.length > 0 && (
        <section className="shop pt-24" aria-labelledby="counter">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div><h2 id="counter" data-edit="home.best_sellers.title" className="sign text-3xl sm:text-5xl">{home.best_sellers.title}</h2>{home.best_sellers.subtitle && <p data-edit="home.best_sellers.subtitle" className="mt-1 text-ink-soft">{home.best_sellers.subtitle}</p>}</div>
            <Link href={best ?? '/products'} data-edit="home.best_sellers.link_label" className="link">{home.best_sellers.link_label}</Link>
          </div>
          <div className="mt-7 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-5 lg:grid-cols-4">{featured.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}</div>
        </section>
      ),

    seasonal: home.seasonal.enabled && seasonal !== null && (
        <section className="mt-24 overflow-hidden bg-oxblood text-white">
          <div className="shop grid items-end gap-x-10 lg:grid-cols-[1fr_1.5fr]">
            <div className="pt-14 lg:pb-16 lg:pt-20">
              {home.seasonal.eyebrow && <p data-edit="home.seasonal.eyebrow">{home.seasonal.eyebrow}</p>}
              <h2 data-edit="home.seasonal.title" className="sign text-4xl sm:text-6xl">{home.seasonal.title}</h2>
              <p data-edit="home.seasonal.description" className="mt-4 max-w-md leading-8 text-white/90">{home.seasonal.description}</p>
              {home.seasonal.cta_label && <Link href={seasonal} data-edit="home.seasonal.cta_label" className="btn mt-7 bg-brass text-ink hover:bg-white">{home.seasonal.cta_label}</Link>}
            </div>
            {home.seasonal.image && <Image src={mediaUrl(home.seasonal.image)} alt="" data-edit="home.seasonal.image" width={1600} height={900} sizes="(min-width: 1024px) 60vw, 100vw" className={isPhoto(home.seasonal.image) ? 'my-10 aspect-[16/10] w-full object-cover lg:my-0' : 'mx-auto -mb-[12%] -mt-[16%] w-full max-w-[760px] object-contain lg:-mt-[10%]'} />}
          </div>
        </section>
      ),

    size: home.size_enabled && sizes.length > 0 && <section id="size" className="shop scroll-mt-6 pt-24"><FootSizer /></section>,

    story: home.story.enabled && (
        <section className="shop grid items-center gap-8 pt-24 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          {home.story.image && <Image src={mediaUrl(home.story.image)} alt="" data-edit="home.story.image" width={1400} height={1000} sizes="(min-width: 1024px) 50vw, 100vw" className="w-full" />}
          <div>
            {home.story.eyebrow && <p data-edit="home.story.eyebrow">{home.story.eyebrow}</p>}
            <h2 data-edit="home.story.title" className="sign text-3xl sm:text-5xl">{home.story.title}</h2>
            <p data-edit="home.story.description" className="mt-4 max-w-prose whitespace-pre-line text-[16px] leading-9">{home.story.description}</p>
            {home.story.cta_label && story && <Link href={story} data-edit="home.story.cta_label" className="link mt-5 inline-block">{home.story.cta_label}</Link>}
          </div>
        </section>
      ),

    testimonials: home.testimonials.enabled && reviews.length > 0 && (
        <section className="shop pt-24">
          <h2 data-edit="home.testimonials.title" className="sign text-3xl sm:text-5xl">{home.testimonials.title}</h2>
          <div data-manage="reviews" className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {reviews.map((review) => (
              <blockquote key={review.id} className="border-t-2 border-ink pt-4">
                <Stars value={review.rating} /><p className="mt-2 line-clamp-5 leading-8">{review.comment}</p>
                <footer className="mt-3 text-sm text-ink-soft">{review.user.full_name}، دربارهٔ <Link href={`/products/${review.product_slug}`} className="underline">{review.product_name}</Link></footer>
              </blockquote>
            ))}
          </div>
        </section>
      ),

    benefits: content.benefits.some((item) => item.enabled) && (
        <section className="shop pt-24" aria-labelledby="before">
          <h2 id="before" data-edit="home.benefits_title" className="sign text-3xl sm:text-5xl">{home.benefits_title}</h2>
          <div className="mt-9"><LaceList items={content.benefits.map((item, index) => ({ ...item, edit: `benefits.${index}` })).filter((item) => item.enabled)} /></div>
        </section>
      ),
  }
  // The order is the shop's own choice; the marks let the panel's preview move a section where it stands.
  return home.order.map((id) => sections[id] && <div key={id} data-section={id}>{sections[id]}</div>)
}
