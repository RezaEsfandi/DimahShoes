export type Picture = { id: number; image: string; alt_text?: string; is_primary?: boolean; color?: number | null; order?: number }
export type SizeCell = { name: string; in_stock: boolean }
export type Swatch = { name: string; hex_code: string }
export type CategoryRef = { id: number; name: string; slug: string; parent?: { id: number; name: string; slug: string } | null }
export type Category = { id: number; name: string; slug: string; children: Category[] }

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

export const SIZE_RUN = Array.from({ length: 11 }, (_, index) => String(36 + index))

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

/** The cardboard a shoe comes in. Colour follows the kind of shoe, so shelves can be read at a glance. */
export type Box = 'blue' | 'rose' | 'gum' | 'moss'
export function boxFor(slug?: string): Box {
  const kind = slug?.split('-')[1]
  if (kind === 'heels' || kind === 'formal') return 'rose'
  if (kind === 'boots' || kind === 'giveh') return 'gum'
  if (kind === 'sandals' || kind === 'loafers') return 'moss'
  return 'blue'
}
export const boxClass: Record<Box, string> = { blue: 'bg-box-blue', rose: 'bg-box-rose', gum: 'bg-box-gum', moss: 'bg-box-moss' }

export function mediaUrl(value?: string | null): string {
  if (!value) return '/placeholder-product.svg'
  if (value.startsWith('/media/')) return `${new URL(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8300/api/v1').origin}${value}`
  return value
}
