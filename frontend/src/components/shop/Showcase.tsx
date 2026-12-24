'use client'

import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Price } from '@/components/ui/bits'
import { fa } from '@/lib/catalog'
import { useMySize } from '@/lib/shopper'

export type ShowcaseShoe = {
  id: number; slug: string; name: string; department: string; price: number | string; was?: number | string | null
  sizes: string[]; views: { color: string; hex: string; image: string }[]
}
type Props = { title: string; description: string; shoes: ShowcaseShoe[]; departments: { slug: string; name: string; sizes: string[] }[]; sizes: string[] }

const DWELL = 5200

/** Black and grey shoes would give a dull wall, so they stand in front of slate blue. */
function wallTone(hex: string) {
  const [r, g, b] = (hex.match(/[0-9a-f]{2}/gi) ?? ['8a', '8a', '8a']).map((part) => parseInt(part, 16))
  return Math.max(r, g, b) - Math.min(r, g, b) < 26 ? '#6f92a3' : hex
}

/** A studio wall and a size ruler. Whatever size is under the marker, only shoes in stock in it walk on. */
export default function Showcase({ title, description, shoes, departments, sizes }: Props) {
  const { size: mine, set: remember } = useMySize()
  const [department, setDepartment] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [view, setView] = useState(0)
  const [step, setStep] = useState<1 | -1>(1)
  const [playing, setPlaying] = useState(true)
  const [resting, setResting] = useState(false)
  const swipe = useRef<number | null>(null)

  const place = departments.find((item) => item.slug === department)
  // A department without sizes (bags, socks) simply shows everything it has.
  const run = place ? place.sizes : sizes
  const here = useMemo(() => shoes.filter((shoe) => !department || shoe.department === department), [shoes, department])
  const count = (value: string) => here.filter((shoe) => shoe.sizes.includes(value)).length
  const wanted = [chosen, mine].find((value) => value && run.includes(value) && count(value))
  const size = wanted ?? run.reduce<string | null>((best, value) => (count(value) > (best ? count(best) : 0) ? value : best), null)
  const line = size ? here.filter((shoe) => shoe.sizes.includes(size)) : here
  const at = line.length ? index % line.length : 0
  const shoe = line[at]
  const look = shoe?.views[view] ?? shoe?.views[0]
  const next = line[(at + 1) % line.length]

  // The shoe that was on stage a moment ago stays mounted just long enough to walk off.
  const onStage = shoe ? `${shoe.slug}|${look?.image}` : ''
  const [stage, setStage] = useState({ now: onStage, before: '' })
  if (stage.now !== onStage) setStage({ now: onStage, before: stage.now })
  const [oldSlug, oldImage] = stage.before.split('|')
  const recolour = oldSlug === shoe?.slug

  const go = (direction: 1 | -1) => { setStep(direction); setView(0); setIndex((at + direction + line.length) % line.length) }
  const take = (direction: 1 | -1) => { setPlaying(false); go(direction) }
  const pick = (value: string) => { setPlaying(false); setStep(run.indexOf(value) >= run.indexOf(size ?? '') ? 1 : -1); setView(0); setIndex(0); setChosen(value); remember(value) }
  const enter = (slug: string | null) => { setPlaying(false); setStep(1); setView(0); setIndex(0); setDepartment(slug) }

  const running = playing && !resting && line.length > 1
  useEffect(() => {
    if (!running || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => { if (!document.hidden) { setStep(1); setView(0); setIndex((value) => value + 1) } }, DWELL)
    return () => clearTimeout(timer)
  }, [running, onStage])

  if (!shoe || !look) return null
  const all = `/products?${[department && `categories=${encodeURIComponent(department)}`, size && `sizes=${encodeURIComponent(size)}`].filter(Boolean).join('&')}`

  return (
    <section aria-label={title} className="showcase relative overflow-hidden" style={{ '--tone': wallTone(look.hex), '--from': step } as React.CSSProperties}>
      {/* Paints the wall behind each picture, then multiplies: white photo grounds vanish and the numeral stays behind the shoe. */}
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <filter id="on-wall" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feFlood className="wall-flood" result="wall" /><feComposite in="wall" in2="SourceAlpha" operator="in" result="backing" /><feBlend in="SourceGraphic" in2="backing" mode="multiply" />
        </filter>
      </svg>
      <div className="shop relative grid lg:min-h-[min(640px,calc(100svh-190px))] lg:grid-cols-[minmax(340px,5fr)_8fr]">
        <div className="relative z-10 flex flex-col pt-9 sm:pt-12 lg:py-12">
          <h1 data-edit="home.hero.title" className="sign text-[46px] leading-none sm:text-7xl xl:text-[88px]">{title.split(/(?<=،)\s+/).map((part) => <span key={part} className="block">{part} </span>)}</h1>
          <p data-edit="home.hero.description" className="mt-4 max-w-sm leading-8 max-sm:hidden">{description}</p>
          {departments.length > 1 && (
            <div role="group" aria-label="دسته" className="mt-5 flex flex-wrap gap-x-6 text-[17px] sm:mt-7">
              {[{ slug: null, name: 'همه' }, ...departments].map((item) => (
                <button key={item.name} type="button" aria-pressed={department === item.slug} onClick={() => enter(item.slug)}
                  className={`relative min-h-11 after:absolute after:inset-x-0 after:bottom-1.5 after:h-[2px] after:origin-right after:bg-ink after:transition-transform after:duration-300 ${department === item.slug ? 'font-bold' : 'after:scale-x-0 hover:after:scale-x-100'}`}>{item.name}</button>
              ))}
            </div>
          )}
          <div className="mt-auto hidden pt-8 lg:block"><Details shoe={shoe} view={view} setView={(value) => { setPlaying(false); setView(value) }} live={!playing} /></div>
        </div>

        <div data-manage={`products/edit/${shoe.id}`} className="relative min-h-[300px] touch-pan-y select-none sm:min-h-[440px]"
          onPointerEnter={(event) => { if (event.pointerType === 'mouse') setResting(true) }} onPointerLeave={() => { setResting(false); swipe.current = null }}
          onPointerDown={(event) => { swipe.current = event.clientX }}
          onPointerUp={(event) => { const moved = event.clientX - (swipe.current ?? event.clientX); swipe.current = null; if (Math.abs(moved) > 45) take(moved < 0 ? 1 : -1) }}>
          {size && <span key={size} aria-hidden="true" className="numeral sign absolute inset-x-0 top-1/2 text-center">{fa(size)}</span>}
          {[{ key: stage.before, image: oldImage, motion: recolour ? 'fade-off' : 'walk-off' }, { key: stage.now, image: look.image, motion: recolour ? 'fade-on' : 'walk-on' }]
            .filter((item) => item.image)
            .map((item) => <Image key={item.key} src={item.image} alt={item.key === stage.now ? shoe.name : ''} fill priority draggable={false} sizes="(min-width: 1024px) 760px, 100vw" className={`${item.motion} on-wall pointer-events-none object-contain`} />)}
          {next && next !== shoe && <Image src={next.views[0].image} alt="" fill loading="eager" sizes="(min-width: 1024px) 760px, 100vw" className="invisible" />}
          {line.length > 1 && (
            <div className="absolute bottom-3 end-0 z-10 flex items-center gap-1 lg:bottom-6" dir="ltr">
              <button type="button" onClick={() => take(1)} aria-label="کفش بعدی" className="grid h-11 w-11 place-items-center rounded-full border border-ink/40 transition-colors hover:bg-ink hover:text-white"><ChevronLeft className="h-5 w-5" /></button>
              <span className="min-w-[72px] text-center text-sm tabular-nums" dir="rtl">{fa(at + 1)} از {fa(line.length)}</span>
              <button type="button" onClick={() => take(-1)} aria-label="کفش قبلی" className="grid h-11 w-11 place-items-center rounded-full border border-ink/40 transition-colors hover:bg-ink hover:text-white"><ChevronRight className="h-5 w-5" /></button>
              <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? 'نگه‌داشتن نمایش' : 'ادامهٔ نمایش'} className="grid h-11 w-11 place-items-center hover:text-oxblood motion-reduce:hidden">{playing ? <Pause className="h-[18px] w-[18px]" /> : <Play className="h-[18px] w-[18px]" />}</button>
            </div>
          )}
        </div>
        <div className="pb-6 lg:hidden"><Details shoe={shoe} view={view} setView={(value) => { setPlaying(false); setView(value) }} live={!playing} /></div>
      </div>

      <div className="relative border-t border-ink bg-white">
        <div className="shop">
          {run.length > 0 && <fieldset className="ruler no-bar relative" style={{ '--sizes': run.length } as React.CSSProperties}>
            <legend className="sr-only">شمارهٔ پا</legend>
            {size && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[calc(100%/var(--sizes))] bg-oxblood transition-transform duration-500 ease-[cubic-bezier(.3,1.25,.5,1)]" style={{ transform: `translateX(${-100 * run.indexOf(size ?? '')}%)` }} />}
            {run.map((item) => {
              const stocked = count(item) > 0
              return (
                <label key={item} onPointerEnter={(event) => { if (event.buttons === 1 && stocked && item !== size) pick(item) }}
                  className={`ruler-tick relative block pb-3 pt-6 text-center text-[17px] font-bold tabular-nums transition-colors duration-300 sm:pb-4 sm:text-2xl ${item === size ? 'text-white' : stocked ? 'cursor-pointer hover:text-oxblood' : 'text-ink/35'} has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy`}>
                  <input type="radio" name="showcase-size" value={item} checked={item === size} disabled={!stocked} onChange={() => pick(item)} aria-label={`شمارهٔ ${fa(item)}`} className="sr-only" />{fa(item)}
                </label>
              )
            })}
          </fieldset>}
          <p className="border-t border-line py-3.5"><Link href={all} className="link">{size ? <>همهٔ کفش‌های {place ? `${place.name} ` : ''}شمارهٔ {fa(size)}</> : `همهٔ ${place?.name ?? 'محصولات'}`}</Link></p>
        </div>
      </div>
    </section>
  )
}

function Details({ shoe, view, setView, live }: { shoe: ShowcaseShoe; view: number; setView: (value: number) => void; live: boolean }) {
  return (
    <div data-manage={`products/edit/${shoe.id}`} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:block" aria-live={live ? 'polite' : 'off'}>
      <div><p className="sign text-3xl"><Link href={`/products/${shoe.slug}`} className="hover:underline">{shoe.name}</Link></p><p className="mt-1"><Price value={shoe.price} was={shoe.was} /></p></div>
      <div className="flex items-center gap-5 lg:mt-5">
        <Link href={`/products/${shoe.slug}`} className="btn-main">دیدن این کفش</Link>
        {shoe.views.length > 1 && <span className="flex">{shoe.views.map((item, index) => <button key={item.color} type="button" title={item.color} aria-label={`رنگ ${item.color}`} aria-pressed={index === view} onClick={() => setView(index)} className="grid h-11 w-9 place-items-center"><span className={`h-5 w-5 rounded-full border border-ink/40 transition-shadow ${index === view ? 'ring-2 ring-ink ring-offset-2 ring-offset-transparent' : 'hover:ring-1 hover:ring-ink'}`} style={{ background: item.hex }} /></button>)}</span>}
      </div>
    </div>
  )
}
