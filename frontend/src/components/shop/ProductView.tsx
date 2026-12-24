'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useContent } from '@/app/providers'
import { Price } from '@/components/ui/bits'
import { errorText } from '@/lib/api'
import { fa, mediaUrl, type ProductDetail, type Variant } from '@/lib/catalog'
import { notify, useMySize } from '@/lib/shopper'
import { addToCart } from '@/lib/use-cart-sync'
import FootSizer from './FootSizer'
import WishButton from './WishButton'

const inStock = (variant?: Variant) => Boolean(variant && variant.is_active && variant.available_stock > 0)

export default function ProductView({ product, rating }: { product: ProductDetail; rating: ReactNode }) {
  const variants = useMemo(() => product.variants.filter((variant) => variant.is_active), [product.variants])
  const colors = useMemo(() => [...new Map(variants.filter((v) => v.color).map((v) => [v.color!.id, v.color!])).values()], [variants])
  const sizes = useMemo(() => [...new Map(variants.filter((v) => v.size).map((v) => [v.size!.name, v.size!])).values()].sort((a, b) => a.order - b.order), [variants])
  const { size: mine } = useMySize()
  const content = useContent()

  const [colorId, setColorId] = useState<number | null>(() => (variants.find((v) => v.color && inStock(v)) ?? variants[0])?.color?.id ?? null)
  const [picked, setPicked] = useState<string | null>(null)
  const [shot, setShot] = useState(0)
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(false)
  const run = useRef<HTMLFieldSetElement>(null)
  const swipe = useRef<number | null>(null)

  const find = (size: string | null, color: number | null) => variants.find((v) => (v.size?.name ?? null) === size && (v.color?.id ?? null) === color)
  // Until the shopper picks, their remembered size is picked for them, if it is in the box.
  const size = sizes.length === 0 ? null : picked && inStock(find(picked, colorId)) ? picked : inStock(find(mine, colorId)) ? mine : null
  const variant = find(size, colorId)
  const ready = sizes.length === 0 || size !== null
  const soldOut = !variants.some(inStock)
  const color = colors.find((item) => item.id === colorId)
  const wanted = picked ?? mine
  const elsewhere = wanted && sizes.some((s) => s.name === wanted) && !inStock(find(wanted, colorId))
    ? colors.filter((item) => inStock(find(wanted, item.id))) : null

  const pictures = useMemo(() => {
    const own = product.images.filter((image) => image.color === colorId)
    const shared = product.images.filter((image) => !image.color)
    return own.length || shared.length ? [...own, ...shared] : product.images
  }, [product.images, colorId])
  const current = pictures[Math.min(shot, pictures.length - 1)]
  const shown = variant ?? variants.find(inStock) ?? variants[0]

  const chooseColor = (id: number) => { setColorId(id); setShot(0); setAdded(false) }
  const buy = async () => {
    if (!ready || !variant || !inStock(variant)) {
      setAsked(true)
      run.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      run.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true })
      return
    }
    setBusy(true)
    try {
      await addToCart({ variantId: variant.id, slug: product.slug, name: product.name, image: mediaUrl(pictures[0]?.image), price: Number(variant.price), quantity: 1, stock: variant.available_stock, size: variant.size?.name, color: variant.color?.name })
      setAdded(true)
      notify(`${product.name}${size ? `، شمارهٔ ${fa(size)}` : ''} به سبد رفت.`)
    } catch (error) { notify(errorText(error, 'به سبد اضافه نشد. دوباره امتحان کنید.'), 'bad') } finally { setBusy(false) }
  }

  return (
    <div className="mt-5 grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className={`relative overflow-hidden rounded-box bg-well`}>
          <div className="zoom relative mx-auto aspect-square max-h-[620px] max-w-[620px] touch-pan-y" onPointerDown={(event) => { swipe.current = event.pointerType === 'mouse' ? null : event.clientX }} onPointerUp={(event) => {
            const moved = swipe.current === null ? 0 : event.clientX - swipe.current
            swipe.current = null
            if (Math.abs(moved) > 40 && pictures.length > 1) setShot((Math.min(shot, pictures.length - 1) + (moved < 0 ? 1 : -1) + pictures.length) % pictures.length)
          }} onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            event.currentTarget.style.setProperty('--x', `${((event.clientX - box.left) / box.width) * 100}%`)
            event.currentTarget.style.setProperty('--y', `${((event.clientY - box.top) / box.height) * 100}%`)
          }}>
            {current && <Image key={current.id} src={mediaUrl(current.image)} alt={current.alt_text || product.name} fill priority sizes="(min-width: 1024px) 620px, 100vw" className="fade-on object-contain mix-blend-multiply" />}
          </div>
          <WishButton productId={product.id} name={product.name} className="absolute end-3 top-3" />
          {pictures.length > 1 && <span aria-hidden="true" className="absolute bottom-3 start-3 rounded bg-white/85 px-2 text-sm tabular-nums">{fa(Math.min(shot, pictures.length - 1) + 1)} از {fa(pictures.length)}</span>}
        </div>
        {pictures.length > 1 && (
          <ul className="no-bar -mx-1 mt-2 flex gap-2.5 overflow-x-auto p-1">
            {pictures.map((picture, index) => <li key={picture.id} className="shrink-0"><button type="button" onClick={() => setShot(index)} aria-label={picture.alt_text || `تصویر ${fa(index + 1)}`} aria-pressed={index === shot} className={`relative block h-[74px] w-[74px] overflow-hidden rounded bg-well ${index === shot ? 'ring-2 ring-ink ring-offset-2 ring-offset-page' : 'opacity-80 hover:opacity-100'}`}><Image src={mediaUrl(picture.image)} alt="" fill sizes="74px" className="object-contain mix-blend-multiply" /></button></li>)}
          </ul>
        )}
      </div>

      <div>
        <h1 className="sign text-4xl sm:text-5xl">{product.name}</h1>
        {product.short_description && <p className="mt-2 text-[17px] text-ink-soft">{product.short_description}</p>}
        {rating && <a href="#reviews" className="mt-2 inline-block">{rating}</a>}
        <p className="mt-5"><Price large value={shown?.price ?? product.base_price} was={shown?.compare_at_price && Number(shown.compare_at_price) > Number(shown.price) ? shown.compare_at_price : null} /></p>

        {colors.length > 0 && (
          <fieldset className="mt-7">
            <legend className="font-bold">رنگ: <span className="font-normal">{color?.name}</span></legend>
            <div className="mt-2.5 flex flex-wrap gap-3">
              {colors.map((item) => (
                <label key={item.id} title={item.name} className="cursor-pointer">
                  <input type="radio" name="color" className="peer sr-only" checked={item.id === colorId} onChange={() => chooseColor(item.id)} />
                  <span className="block h-10 w-10 rounded-full border border-ink/40 peer-checked:ring-[3px] peer-checked:ring-navy peer-checked:ring-offset-2 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-4 peer-focus-visible:outline-navy" style={{ background: item.hex_code }} /><span className="sr-only">{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {sizes.length > 0 && (
          <fieldset ref={run} className="mt-7" aria-describedby="size-note">
            <legend className="font-bold">شماره{size && <>: <span className="font-normal">{fa(size)}</span></>}</legend>
            <div className={`mt-2.5 flex border-t-2 bg-well ${asked && !ready ? 'border-anar outline outline-2 outline-anar' : 'border-ink'}`}>
              {sizes.map((item) => {
                const available = inStock(find(item.name, colorId))
                return (
                  <label key={item.name} className={`ruler-tick relative flex-1 pb-3 pt-5 text-center text-xl font-bold ${available ? 'cursor-pointer hover:bg-ink hover:text-white' : 'cursor-not-allowed text-ink/50 line-through'} has-[:checked]:bg-oxblood has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-navy`}>
                    <input type="radio" name="size" className="sr-only" disabled={!available} checked={item.name === size} onChange={() => { setPicked(item.name); setAsked(false); setAdded(false) }} />
                    {fa(item.name)}{!available && <span className="sr-only"> تمام شده</span>}
                  </label>
                )
              })}
            </div>
            <div id="size-note" className="mt-2.5 space-y-1 text-sm" aria-live="polite">
              {asked && !ready && <p className="font-bold text-anar">اول شماره را انتخاب کنید.</p>}
              {variant && size && variant.available_stock <= 2 && inStock(variant) && <p className="font-bold text-anar">از این شماره فقط {fa(variant.available_stock)} جفت مانده.</p>}
              {elsewhere && wanted && (elsewhere.length > 0
                ? <p>شمارهٔ {fa(wanted)} در این رنگ تمام شده؛ {elsewhere.map((item, index) => <span key={item.id}>{index > 0 && ' و '}<button type="button" onClick={() => chooseColor(item.id)} className="link">{item.name}</button></span>)} موجود است.</p>
                : <p>شمارهٔ {fa(wanted)} این مدل در هیچ رنگی نمانده است.</p>)}
              {product.specifications['قالب'] && <p className="text-ink-soft">قالب: {product.specifications['قالب']}</p>}
            </div>
            <details className="group mt-3"><summary className="link inline-block text-sm">شماره‌ام را نمی‌دانم</summary><div className="mt-4 rounded-box border border-line bg-white p-4"><FootSizer compact sizes={sizes.map((item) => item.name)} /></div></details>
          </fieldset>
        )}

        <div className="z-20 mt-7 flex gap-3 max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:border-t max-lg:border-line max-lg:bg-page max-lg:px-4 max-lg:py-3 sm:max-lg:-mx-6 sm:max-lg:px-6">
          <button type="button" onClick={buy} disabled={busy || soldOut} className="btn-main min-h-[54px] flex-1 text-[17px]">{soldOut ? 'تمام شده' : busy ? 'در حال افزودن…' : ready || !asked ? 'افزودن به سبد' : 'شماره را انتخاب کنید'}</button>
          {added && <Link href="/cart" className="btn-line min-h-[54px]">دیدن سبد</Link>}
        </div>

        <ul className="mt-8 divide-y divide-line border-y border-line text-sm">
          {content.benefits.filter((item) => item.enabled).map((item) => <li key={item.title} className="py-3"><b>{item.title}.</b> <span className="text-ink-soft">{item.description}</span></li>)}
        </ul>
      </div>
    </div>
  )
}
