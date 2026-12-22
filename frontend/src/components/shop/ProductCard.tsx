import Image from 'next/image'
import Link from 'next/link'
import { Price } from '@/components/ui/bits'
import { boxClass, boxFor, mediaUrl, type ProductCardData } from '@/lib/catalog'
import SizeRun from './SizeRun'
import WishButton from './WishButton'

/** The end of a shoebox: coloured card, a thumb hole, and a paper label with the size run. */
export default function ProductCard({ product, priority = false }: { product: ProductCardData; priority?: boolean }) {
  const first = product.primary_image ?? product.images[0]
  const second = product.images.find((image) => image.color === first?.color && image.id !== first?.id)
  return (
    <article className={`group relative flex flex-col rounded-box p-2 sm:p-3 ${boxClass[boxFor(product.category?.slug)]}`}>
      <div className="relative aspect-square">
        {first && <Image src={mediaUrl(first.image)} alt="" fill priority={priority} sizes="(min-width: 1024px) 300px, 46vw" className={`object-contain ${second ? 'transition-opacity duration-200 [@media(hover:hover)]:group-hover:opacity-0' : ''}`} />}
        {second && <Image src={mediaUrl(second.image)} alt="" fill sizes="(min-width: 1024px) 300px, 46vw" className="object-contain opacity-0 transition-opacity duration-200 [@media(hover:hover)]:group-hover:opacity-100" />}
      </div>
      <WishButton productId={product.id} name={product.name} className="absolute end-2 top-2 z-10 sm:end-3 sm:top-3" />
      <div className="mt-auto flex flex-col gap-1.5 rounded-[3px] bg-white px-2.5 pb-2.5 pt-2 sm:px-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-bold leading-6"><Link href={`/products/${product.slug}`} className="after:absolute after:inset-0 after:content-['']">{product.name}</Link></h3>
          <span className="mt-1.5 flex shrink-0 gap-1">
            <span className="sr-only">رنگ‌ها: {product.colors.map((color) => color.name).join('، ')}</span>
            {product.colors.map((color) => <span key={color.name} aria-hidden="true" title={color.name} className="h-3 w-3 rounded-full border border-ink/35" style={{ background: color.hex_code }} />)}
          </span>
        </div>
        {product.stock > 0 ? <Price value={product.price} was={product.old_price} /> : <span className="text-sm font-bold text-ink-soft">تمام شده</span>}
        <div className="border-t border-ink/70 pt-1.5"><SizeRun sizes={product.sizes} /></div>
      </div>
    </article>
  )
}
