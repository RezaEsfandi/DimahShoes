/** The catalogue's whole state is its URL, so every filter is an ordinary link. */
export type CatalogState = {
  categories: string[]; sizes: string[]; colors: string[]
  onSale: boolean; search: string; sort: string; page: number
  minPrice?: number; maxPrice?: number
}
type Params = Record<string, string | string[] | undefined>

export const SORTS = [['newest', 'تازه‌ترین'], ['cheap', 'ارزان‌ترین'], ['dear', 'گران‌ترین'], ['popular', 'پرفروش‌ترین']] as const
const ORDERING: Record<string, string> = { newest: '-created_at', cheap: 'min_price', dear: '-min_price', popular: '-sales_count' }
/** Turns the amounts kept in the panel into "up to, between, over" filters. */
export function priceBands(steps: { amount: number }[]): { label: string; minPrice?: number; maxPrice?: number }[] {
  const marks = [...new Set(steps.map((step) => step.amount))].filter((amount) => amount > 0).sort((a, b) => a - b)
  const name = (amount: number) => (amount >= 1_000_000 ? `${(amount / 1_000_000).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} میلیون` : `${(amount / 1000).toLocaleString('fa-IR')} هزار`)
  return marks.length ? [
    { label: `تا ${name(marks[0])} تومان`, maxPrice: marks[0] },
    ...marks.slice(1).map((amount, index) => ({ label: `${name(marks[index])} تا ${name(amount)}`, minPrice: marks[index], maxPrice: amount })),
    { label: `بالای ${name(marks[marks.length - 1])}`, minPrice: marks[marks.length - 1] },
  ] : []
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? ''
const list = (value: string | string[] | undefined) => one(value).split(',').map((item) => item.trim()).filter(Boolean).slice(0, 20)
const amount = (value: string | string[] | undefined) => (/^\d{1,10}$/.test(one(value)) ? Number(one(value)) : undefined)

export function readCatalog(params: Params): CatalogState {
  const sort = one(params.sort)
  return {
    categories: list(params.categories), sizes: list(params.sizes), colors: list(params.colors),
    onSale: one(params.onSale) === 'true', search: one(params.search).trim().slice(0, 80),
    sort: sort in ORDERING ? sort : '', page: Math.max(1, Math.min(500, amount(params.page) ?? 1)),
    minPrice: amount(params.minPrice), maxPrice: amount(params.maxPrice),
  }
}

/** Link to the same catalogue with some fields changed. Anything but paging goes back to page one. */
export function catalogHref(state: CatalogState, change: Partial<CatalogState>): string {
  const next = { ...state, page: 1, ...change }
  const params: string[] = []
  const put = (key: string, value: string | number | undefined) => { if (value) params.push(`${key}=${encodeURIComponent(value).replace(/%2C/g, ',')}`) }
  put('categories', next.categories.join(','))
  put('sizes', next.sizes.join(','))
  put('colors', next.colors.join(','))
  put('minPrice', next.minPrice)
  put('maxPrice', next.maxPrice)
  if (next.onSale) put('onSale', 'true')
  put('search', next.search)
  put('sort', next.sort)
  if (next.page > 1) put('page', next.page)
  return `/products${params.length ? `?${params.join('&')}` : ''}`
}

export const toggle = (values: string[], value: string) => (values.includes(value) ? values.filter((item) => item !== value) : [...values, value])

export function apiQuery(state: CatalogState): string {
  const params = new URLSearchParams({ page: String(state.page), page_size: '24' })
  if (state.categories.length) params.set('category', state.categories.join(','))
  if (state.colors.length) params.set('color', state.colors.join(','))
  if (state.sizes.length) {
    params.set('size', state.sizes.join(','))
    params.set('in_stock', 'true') // Choosing a size means "in my size, now".
  }
  if (state.minPrice) params.set('min_price', String(state.minPrice))
  if (state.maxPrice) params.set('max_price', String(state.maxPrice))
  if (state.onSale) params.set('on_sale', 'true')
  if (state.search) params.set('search', state.search)
  if (state.sort) params.set('ordering', ORDERING[state.sort])
  return params.toString()
}
