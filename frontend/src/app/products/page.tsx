import type { Metadata } from 'next'
import Link from 'next/link'
import MySizeHint from '@/components/shop/MySizeHint'
import ProductCard from '@/components/shop/ProductCard'
import { Crumbs, EmptyBox } from '@/components/ui/bits'
import { fa, sizesOf, type Category } from '@/lib/catalog'
import { apiQuery, catalogHref, priceBands, readCatalog, SORTS, toggle, type CatalogState } from '@/lib/catalog-query'
import { getPublishedStorefront } from '@/lib/published-storefront'
import { getCategories, getColors, getProducts } from '@/lib/server-catalog'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function heading(state: CatalogState, categories: Category[]) {
  const all = categories.flatMap((parent) => [{ ...parent, name: `کفش ${parent.name}` }, ...parent.children])
  const names = state.categories.map((slug) => all.find((item) => item.slug === slug)?.name).filter(Boolean)
  if (state.search) return `جست‌وجوی «${state.search}»`
  if (names.length) return names.join(' و ')
  if (state.onSale) return 'حراج'
  return 'همهٔ کفش‌ها'
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const state = readCatalog(await searchParams)
  const title = heading(state, await getCategories())
  return {
    title: state.sizes.length ? `${title}، شمارهٔ ${state.sizes.map(fa).join(' و ')}` : title,
    alternates: { canonical: catalogHref(state, { sizes: [], colors: [], sort: '', minPrice: undefined, maxPrice: undefined, page: state.page }) },
    ...(state.search ? { robots: { index: false } } : {}),
  }
}

export default async function ProductsPage({ searchParams }: Props) {
  const state = readCatalog(await searchParams)
  const [categories, colors, data, content] = await Promise.all([getCategories(), getColors(), getProducts(apiQuery(state)), getPublishedStorefront()])
  // Inside a department the ruler is that department's; otherwise it is the whole shop's.
  const chosen = categories.filter((item) => [item, ...item.children].some((entry) => state.categories.includes(entry.slug)))
  const sizes = sizesOf(chosen.length ? chosen : categories)
  const title = heading(state, categories)
  const parent = categories.find((item) => item.children.some((child) => child.slug === state.categories[0]))
  const narrowed = Boolean(state.colors.length || state.onSale || state.minPrice || state.maxPrice || state.sizes.length)
  const filters = <Filters state={state} categories={categories} colors={colors} bands={priceBands(content.catalog.price_steps)} />

  return (
    <div className="shop pt-9">
      <Crumbs items={[...(parent && state.categories.length === 1 ? [{ label: parent.name, href: `/products?categories=${parent.slug}` }] : []), { label: title }]} />
      <h1 className="sign mt-3 text-4xl sm:text-6xl">{title}</h1>

      {sizes.length > 0 && <nav aria-label="فیلتر شمارهٔ پا" className="ruler no-bar mt-6 border-t-2 border-ink bg-well" style={{ '--sizes': sizes.length } as React.CSSProperties}>
        {sizes.map((size) => {
          const on = state.sizes.includes(size)
          return <Link key={size} href={catalogHref(state, { sizes: toggle(state.sizes, size) })} scroll={false} aria-current={on || undefined} aria-label={`شمارهٔ ${fa(size)}${on ? '، انتخاب شده' : ''}`} className={`ruler-tick relative pb-2.5 pt-5 text-center text-[17px] font-bold sm:text-xl ${on ? 'bg-oxblood text-white' : 'hover:bg-ink hover:text-white'}`}>{fa(size)}</Link>
        })}
      </nav>}
      <MySizeHint state={state} sizes={sizes} />

      <div className="mt-6 grid gap-x-10 lg:grid-cols-[220px_1fr]">
        <aside aria-label="فیلترها">
          <details className="mb-5 rounded border border-ink/40 lg:hidden"><summary className="flex min-h-[46px] items-center justify-between px-4 font-bold">دسته، رنگ و قیمت<span aria-hidden="true">{state.colors.length || state.onSale || state.minPrice || state.maxPrice ? 'فعال' : '+'}</span></summary><div className="px-4 pb-5">{filters}</div></details>
          <div className="sticky top-24 hidden lg:block">{filters}</div>
        </aside>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line pb-3 text-sm">
            <p>{data ? `${fa(data.count)} مدل` : ''}{narrowed && <Link href={catalogHref(state, { sizes: [], colors: [], onSale: false, minPrice: undefined, maxPrice: undefined })} className="ms-4 underline">پاک‌کردن فیلترها</Link>}</p>
            <nav aria-label="ترتیب" className="no-bar -mx-1 flex max-w-full overflow-x-auto">
              {SORTS.map(([key, label]) => <Link key={key} href={catalogHref(state, { sort: state.sort === key ? '' : key })} aria-current={state.sort === key || undefined} className={`whitespace-nowrap px-2.5 py-1 ${state.sort === key ? 'font-bold underline decoration-oxblood decoration-2 underline-offset-8' : 'text-ink-soft hover:text-ink'}`}>{label}</Link>)}
            </nav>
          </div>

          {!data ? (
            <EmptyBox title="قفسه‌ها باز نشد" action={<Link href={catalogHref(state, {})} className="btn-main">دوباره امتحان کن</Link>}>ارتباط با انبار برقرار نشد. چند لحظه بعد دوباره امتحان کنید.</EmptyBox>
          ) : data.results.length === 0 ? (
            <EmptyBox title="چیزی به این مشخصات نداریم" action={<Link href={state.search ? '/products' : catalogHref(state, { sizes: [], colors: [], onSale: false, minPrice: undefined, maxPrice: undefined })} className="btn-main">{state.search ? 'همهٔ کفش‌ها' : 'برداشتن فیلترها'}</Link>}>
              {state.sizes.length ? `شمارهٔ ${state.sizes.map(fa).join(' و ')} با این فیلترها تمام شده است.` : 'یکی از فیلترها را بردارید یا کلمهٔ دیگری را امتحان کنید.'}
            </EmptyBox>
          ) : (
            <>
              <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-5 xl:grid-cols-3">{data.results.map((product, index) => <ProductCard key={product.id} product={product} priority={index < 3} />)}</div>
              {(data.previous || data.next) && (
                <nav aria-label="صفحه‌ها" className="mt-10 flex items-center justify-center gap-4">
                  {data.previous && <Link href={catalogHref(state, { page: state.page - 1 })} className="btn-line">صفحهٔ قبل</Link>}
                  <span>صفحهٔ {fa(state.page)}</span>
                  {data.next && <Link href={catalogHref(state, { page: state.page + 1 })} className="btn-line">صفحهٔ بعد</Link>}
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Filters({ state, categories, colors, bands }: { state: CatalogState; categories: Category[]; colors: { name: string; hex_code: string }[]; bands: ReturnType<typeof priceBands> }) {
  const isOn = (slug: string) => state.categories.length === 1 && state.categories[0] === slug
  return (
    <div className="space-y-7">
      <div>
        <h2 className="sr-only">دسته</h2>
        {categories.map((parent) => (
          <div key={parent.id} className="mb-4">
            <Link href={catalogHref(state, { categories: isOn(parent.slug) ? [] : [parent.slug] })} aria-current={isOn(parent.slug) || undefined} className={`sign text-xl ${isOn(parent.slug) ? 'text-oxblood underline underline-offset-8' : 'hover:text-oxblood'}`}>{parent.name}</Link>
            <ul className="mt-1.5 border-s border-line ps-3 max-lg:grid max-lg:grid-cols-2">
              {parent.children.map((child) => <li key={child.id}><Link href={catalogHref(state, { categories: isOn(child.slug) ? [parent.slug] : [child.slug] })} aria-current={isOn(child.slug) || undefined} className={`block py-1 ${isOn(child.slug) ? 'font-bold text-oxblood' : 'hover:underline'}`}>{child.name}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div>
        <h2 className="font-bold">رنگ</h2>
        <ul className="mt-2.5 flex flex-wrap gap-2">
          {colors.map((color) => {
            const on = state.colors.includes(color.name)
            return <li key={color.name}><Link href={catalogHref(state, { colors: toggle(state.colors, color.name) })} scroll={false} title={color.name} aria-label={`رنگ ${color.name}${on ? '، انتخاب شده' : ''}`} aria-current={on || undefined} className={`block h-8 w-8 rounded-full border border-ink/40 ${on ? 'ring-[3px] ring-navy ring-offset-2 ring-offset-page' : 'hover:ring-2 hover:ring-ink/40 hover:ring-offset-2 hover:ring-offset-page'}`} style={{ background: color.hex_code }} /></li>
          })}
        </ul>
      </div>
      <div>
        <h2 className="font-bold">قیمت</h2>
        <ul className="mt-1.5">
          {bands.map((band) => {
            const on = state.minPrice === band.minPrice && state.maxPrice === band.maxPrice
            return <li key={band.label}><Link href={catalogHref(state, on ? { minPrice: undefined, maxPrice: undefined } : { minPrice: band.minPrice, maxPrice: band.maxPrice })} scroll={false} aria-current={on || undefined} className={`block py-1 ${on ? 'font-bold text-oxblood' : 'hover:underline'}`}>{band.label}</Link></li>
          })}
        </ul>
        <Link href={catalogHref(state, { onSale: !state.onSale })} scroll={false} aria-current={state.onSale || undefined} className={`mt-1 block py-1 ${state.onSale ? 'font-bold text-oxblood' : 'text-anar hover:underline'}`}>فقط حراجی‌ها</Link>
      </div>
    </div>
  )
}
