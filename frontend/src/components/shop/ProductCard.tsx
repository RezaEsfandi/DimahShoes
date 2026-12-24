'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { Price } from '@/components/ui/bits'
import { mediaUrl, type ProductCardData } from '@/lib/catalog'
import SizeRun from './SizeRun'
import WishButton from './WishButton'

/** Colour dots change the shoe in place, and the size run says what is left before anyone clicks. */
export default function ProductCard({ product, priority = false }: { product: ProductCardData; priority?: boolean }) {
  const start = product.primary_image ?? product.images[0]
  const [color, setColor] = useState(start?.color ?? null)
  const own = product.images.filter((image) => image.color === color)
  const first = color === start?.color ? start : own[0] ?? start
  const second = own.find((image) => image.id !== first?.id)
  const dots = product.colors.filter((item) => product.images.some((image) => image.color === item.id))
  return (
    <article data-manage={`products/edit/${product.id}`} className="group relative flex flex-col">
      <div className="relative aspect-square overflow-hidden bg-well">
        {first && <Image key={first.id} src={mediaUrl(first.image)} alt="" fill priority={priority} sizes="(min-width: 1024px) 320px, 46vw" className={`fade-on object-contain mix-blend-multiply transition-[opacity,transform] duration-500 ${second ? '[@media(hover:hover)]:group-hover:-translate-x-[12%] [@media(hover:hover)]:group-hover:opacity-0' : ''}`} />}
        {second && <Image key={second.id} src={mediaUrl(second.image)} alt="" fill sizes="(min-width: 1024px) 320px, 46vw" className="translate-x-[12%] object-contain opacity-0 mix-blend-multiply transition-[opacity,transform] duration-500 [@media(hover:hover)]:group-hover:translate-x-0 [@media(hover:hover)]:group-hover:opacity-100" />}
      </div>
      <WishButton productId={product.id} name={product.name} className="absolute end-1.5 top-1.5 z-10 sm:end-2.5 sm:top-2.5" />
      <div className="flex flex-1 flex-col gap-1 pt-3">
        <h3 className="font-bold leading-6"><Link href={`/products/${product.slug}`} className="after:absolute after:inset-0 after:content-['']">{product.name}</Link></h3>
        {product.stock > 0 ? <Price value={product.price} was={product.old_price} /> : <span className="text-sm font-bold text-ink-soft">تمام شده</span>}
        <div className="mt-auto">
          {dots.length > 1 ? (
            <div role="group" aria-label={`رنگ‌های ${product.name}`} className="relative z-10 -ms-1.5 flex w-fit">
              {dots.map((item) => <button key={item.id} type="button" title={item.name} aria-label={`رنگ ${item.name}`} aria-pressed={item.id === color} onClick={() => setColor(item.id)} onPointerEnter={(event) => { if (event.pointerType === 'mouse') setColor(item.id) }} className="grid h-9 w-8 place-items-center"><span className={`h-4 w-4 rounded-full border border-ink/35 ${item.id === color ? 'ring-1 ring-ink ring-offset-2' : ''}`} style={{ background: item.hex_code }} /></button>)}
            </div>
          ) : <span className="block h-9" />}
          <div className="border-t border-line pt-1.5"><SizeRun sizes={product.sizes} /></div>
        </div>
      </div>
    </article>
  )
}
