import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductCard from '@/components/shop/ProductCard'
import ProductView from '@/components/shop/ProductView'
import { Crumbs, EmptyBox, Stars } from '@/components/ui/bits'
import { faDate, mediaUrl } from '@/lib/catalog'
import { siteUrl } from '@/lib/seo'
import { getProduct, getProductReviews, getSimilar } from '@/lib/server-catalog'

type Props = { params: Promise<{ slug: string }> }
const readSlug = async (params: Props['params']) => decodeURIComponent((await params).slug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct(await readSlug(params))
  if (typeof product === 'string') return { title: 'کفش', robots: { index: false } }
  const image = product.images.find((item) => item.is_primary) ?? product.images[0]
  return {
    title: product.meta_title ? { absolute: product.meta_title } : product.name,
    description: product.meta_description || product.short_description || product.description.slice(0, 160),
    alternates: { canonical: `/products/${encodeURIComponent(product.slug)}` },
    openGraph: { title: product.name, images: image ? [mediaUrl(image.image)] : [] },
  }
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct(await readSlug(params))
  if (product === 'missing') notFound()
  if (product === 'offline') return <div className="shop"><EmptyBox title="این جعبه باز نشد" action={<Link href="/products" className="btn-main">برگشت به قفسه‌ها</Link>}>ارتباط با انبار برقرار نشد. چند لحظه بعد صفحه را دوباره باز کنید.</EmptyBox></div>

  const [similar, reviews] = await Promise.all([getSimilar(product.slug), getProductReviews(product.id)])
  const { category } = product
  const average = reviews.length ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10 : 0
  const prices = product.variants.filter((variant) => variant.is_active).map((variant) => Number(variant.price))
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: product.name, description: product.description,
    image: product.images.map((image) => mediaUrl(image.image)), sku: product.slug,
    ...(prices.length ? { offers: {
      '@type': 'AggregateOffer', priceCurrency: 'IRR', lowPrice: Math.min(...prices) * 10, highPrice: Math.max(...prices) * 10, offerCount: prices.length,
      availability: `https://schema.org/${product.variants.some((variant) => variant.available_stock > 0) ? 'InStock' : 'OutOfStock'}`,
      url: `${siteUrl}/products/${encodeURIComponent(product.slug)}`,
    } } : {}),
    ...(reviews.length ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: average, reviewCount: reviews.length } } : {}),
  }

  return (
    <div className="shop pt-9">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <Crumbs items={[
        ...(category?.parent ? [{ label: category.parent.name, href: `/products?categories=${category.parent.slug}` }] : []),
        ...(category ? [{ label: category.name, href: `/products?categories=${category.slug}` }] : []), { label: product.name },
      ]} />
      <ProductView product={product} rating={reviews.length ? <Stars value={average} count={reviews.length} /> : null} />

      <div className="mt-16 grid gap-12 lg:grid-cols-[1.2fr_1fr]">
        <section><h2 className="sign text-3xl">دربارهٔ این کفش</h2><p className="mt-3 max-w-prose whitespace-pre-line text-[16px] leading-9">{product.description}</p></section>
        {Object.keys(product.specifications).length > 0 && (
          <section><h2 className="sign text-3xl">مشخصات</h2>
            <dl className="mt-3 divide-y divide-line border-y border-line">{Object.entries(product.specifications).map(([label, value]) => <div key={label} className="grid grid-cols-[110px_1fr] gap-4 py-2.5"><dt className="text-ink-soft">{label}</dt><dd>{value}</dd></div>)}</dl>
          </section>
        )}
      </div>

      <section className="mt-16" id="reviews">
        <h2 className="sign text-3xl">نظر خریدارها</h2>
        {reviews.length === 0 ? <p className="mt-2 text-ink-soft">هنوز کسی برای این کفش نظر ننوشته است. بعد از تحویل سفارش، از صفحهٔ همان سفارش می‌توانید بنویسید.</p> : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {reviews.map((review) => (
              <li key={review.id} className="max-w-3xl py-5">
                <Stars value={review.rating} /><h3 className="mt-1.5 font-bold">{review.title}</h3><p className="mt-1 whitespace-pre-line leading-8">{review.comment}</p>
                {/* eslint-disable-next-line @next/next/no-img-element -- customer photos of unknown size */}
                {review.images.length > 0 && <p className="mt-3 flex gap-2">{review.images.map((image) => <img key={image.id} src={mediaUrl(image.image)} alt="عکس خریدار" loading="lazy" className="h-24 w-24 rounded object-cover" />)}</p>}
                <p className="mt-2 text-sm text-ink-soft">{review.user.full_name}، {faDate(review.created_at)}{review.is_verified_purchase && '، خریدار همین کفش'}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {similar.length > 0 && <section className="mt-20"><h2 className="sign text-3xl">کنار همین در قفسه</h2><div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{similar.slice(0, 4).map((item) => <ProductCard key={item.id} product={item} />)}</div></section>}
    </div>
  )
}
