export type Picture = { id: number; image: string; alt_text?: string; is_primary?: boolean; color?: number | null; order?: number }
export type SizeCell = { name: string; in_stock: boolean }
export type Swatch = { id: number; name: string; hex_code: string }
export type CategoryRef = { id: number; name: string; slug: string; parent?: { id: number; name: string; slug: string } | null }
export type Category = { id: number; name: string; slug: string; description: string; image: string | null; sizes: string[]; children: Category[] }

export type ProductCardData = {
  id: number; name: string; slug: string; short_description?: string
  category?: CategoryRef | null
  price: number | string; old_price?: number | string | null
  images: Picture[]; primary_image?: Picture | null
  sizes: SizeCell[]; colors: Swatch[]; stock: number
}
export type Variant = {
  id: number; sku: string; price: number | string; compare_at_price?: number | string | null
  available_stock: number; is_active: boolean
  size?: { id: number; name: string; order: number } | null
  color?: { id: number; name: string; hex_code: string } | null
}
export type ProductDetail = {
  meta_title: string
  meta_description: string
  id: number; name: string; slug: string; description: string; short_description?: string
  category?: CategoryRef | null; brand?: { name: string } | null
  base_price: number | string; images: Picture[]; variants: Variant[]
  specifications: Record<string, string>
}
export type Review = {
  id: number; rating: number; title: string; comment: string; created_at: string
  user: { full_name: string }; product_name: string; product_slug: string; is_verified_purchase: boolean; is_approved: boolean
  images: { id: number; image: string }[]
}

/** Every size sold in the given departments, in order. The list itself is kept in the panel. */
export function sizesOf(departments: Category[]): string[] {
  const all = [...new Set(departments.flatMap((item) => item.sizes ?? []))]
  return all.every((size) => Number.isFinite(Number(size))) ? all.sort((a, b) => Number(a) - Number(b)) : all
}

/** Drops deleted or hidden categories from a link written in the panel; null when nothing is left to open. */
export function liveHref(href: string, categories: Category[]): string | null {
  const [path, query = ''] = href.split('?')
  const params = new URLSearchParams(query)
  const wanted = params.get('categories')
  if (path !== '/products' || !wanted) return href
  const known = new Set(categories.flatMap((item) => [item.slug, ...item.children.map((child) => child.slug)]))
  const left = wanted.split(',').filter((slug) => known.has(slug))
  if (!left.length) return null
  params.set('categories', left.join(','))
  return `${path}?${params.toString().replace(/%2C/g, ',')}`
}

const persianDigits = '۰۱۲۳۴۵۶۷۸۹'
export const fa = (value: number | string) => String(value).replace(/\d/g, (digit) => persianDigits[Number(digit)])
/** Phone keyboards type Persian or Arabic digits; the API wants ASCII. */
export const ascii = (value: string) => value
  .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
  .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))

export const toman = (value: number | string) => Math.round(Number(value) || 0).toLocaleString('fa-IR')
export const faDate = (value: string) => new Date(value).toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Paris points: two thirds of a centimetre, measured on a last 1.5cm longer than the foot. */
export const sizeForFoot = (centimetres: number) => Math.round((centimetres + 1.5) * 1.5)

/** A JPEG has no transparency, so it is a scene that fills its frame. PNG and WebP cut-outs stand on the wall instead. */
export const isPhoto = (value?: string | null) => /\.jpe?g($|\?)/i.test(value ?? '')

export function mediaUrl(value?: string | null): string {
  if (!value) return '/placeholder-product.svg'
  if (value.startsWith('/media/')) return `${new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1').origin}${value}`
  return value
}
