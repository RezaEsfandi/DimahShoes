'use client'

import { Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useContent } from '@/app/providers'
import { fa, isPhoto, liveHref, mediaUrl, type Category } from '@/lib/catalog'
import { useSession } from '@/lib/session'
import { cartCount, useCart } from '@/lib/shopper'
import { isPublishedStorefrontLink } from '@/lib/storefront-content'
import MySize from './MySize'

export default function Header({ categories }: { categories: Category[] }) {
  const content = useContent()
  const pathname = usePathname()
  const count = useCart((state) => cartCount(state.lines))
  const member = useSession((state) => state.status === 'member')
  const [open, setOpen] = useState<string | null>(null)
  const [peek, setPeek] = useState(0)
  const menu = useRef<HTMLDialogElement>(null)
  const bar = useRef<HTMLElement>(null)
  const departments = content.navigation_auto_categories ? categories : []
  const extra = content.navigation.flatMap((item, index) => {
    const target = item.enabled && item.href !== '/products' ? (categories.length ? liveHref(item.href, categories) : item.href) : null
    return target ? [{ ...item, href: target, edit: `navigation.${index}.label` }] : []
  })
  const { announcement } = content

  useEffect(() => { setOpen(null); menu.current?.close() }, [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(null) }
    const onPointer = (event: PointerEvent) => { if (!bar.current?.contains(event.target as Node)) setOpen(null) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer) }
  }, [open])

  const active = departments.find((item) => item.slug === open)
  const shown = active?.children[peek] ?? active?.children[0]
  const href = (slug: string) => `/products?categories=${encodeURIComponent(slug)}`
  const unfold = (slug: string | null) => { setPeek(0); setOpen(slug) }

  return (
    <>
      {announcement.enabled && announcement.text && (
        <p data-edit="announcement.text" className="bg-ink px-4 py-1.5 text-center text-[13px] text-white">
          {announcement.href ? <Link href={announcement.href} className="hover:underline">{announcement.text}</Link> : announcement.text}
        </p>
      )}
      <header ref={bar} className="sticky top-0 z-50 border-b border-line bg-page">
        <div className="shop grid h-[64px] grid-cols-[1fr_auto_1fr] items-center gap-2 sm:h-[76px] lg:gap-6">
          <div className="flex min-w-0 items-center">
            <button type="button" onClick={() => menu.current?.showModal()} aria-label="فهرست" className="-ms-2 grid h-11 w-11 place-items-center lg:hidden"><Menu className="h-6 w-6" /></button>
            <nav aria-label="دسته‌ها" className="no-bar -ms-3 hidden h-[76px] min-w-0 items-center overflow-x-auto whitespace-nowrap lg:flex">
              {departments.map((department) => department.children.length ? (
                <button key={department.id} type="button" data-manage="categories" aria-expanded={open === department.slug} onClick={() => unfold(open === department.slug ? null : department.slug)}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse' && open && open !== department.slug) unfold(department.slug) }}
                  className={`relative h-full px-3 text-base font-bold after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:origin-right after:bg-oxblood after:transition-transform after:duration-300 ${open === department.slug ? 'text-oxblood' : 'after:scale-x-0 hover:after:scale-x-100'}`}>{department.name}</button>
              ) : <Link key={department.id} href={href(department.slug)} className="px-3 text-base font-bold hover:text-oxblood">{department.name}</Link>)}
              {extra.map((item) => <Link key={item.href + item.label} href={item.href} data-edit={item.edit} className={`px-3 text-[15px] ${item.accent ? 'font-bold text-anar' : ''} hover:underline`}>{item.label}</Link>)}
            </nav>
          </div>

          <Link href="/" className="flex h-full items-center px-1" aria-label={`${content.brand.name}، صفحهٔ اول`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- owner-supplied logo of unknown size */}
            {content.brand.logo ? <img src={content.brand.logo} alt={content.brand.logo_alt} data-edit="brand.logo" className="h-9 w-auto sm:h-11" /> : <span data-edit="brand.name" className="font-sign text-[40px] font-bold leading-none text-oxblood sm:text-[52px]">{content.brand.name}</span>}
          </Link>

          <div className="flex min-w-0 items-center justify-end">
            <Suspense><SearchForm className="me-3 hidden w-48 min-w-0 xl:block" id="q" /></Suspense>
            <MySize />
            <Link href="/wishlist" aria-label="علاقه‌مندی‌ها" className="hidden h-11 w-11 shrink-0 place-items-center hover:text-oxblood sm:grid"><Heart className="h-[22px] w-[22px]" strokeWidth={1.6} /></Link>
            <Link href={member ? '/profile' : '/auth/login'} aria-label={member ? 'حساب من' : 'ورود'} className="hidden h-11 w-11 shrink-0 place-items-center hover:text-oxblood sm:grid"><UserRound className="h-[22px] w-[22px]" strokeWidth={1.6} /></Link>
            <Link href="/cart" aria-label={count ? `سبد خرید، ${fa(count)} جفت` : 'سبد خرید'} className="relative -me-2 grid h-11 w-11 shrink-0 place-items-center hover:text-oxblood">
              <ShoppingBag className="h-[22px] w-[22px]" strokeWidth={1.6} />
              {count > 0 && <span key={count} className="pop absolute end-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-oxblood px-1 text-xs font-bold text-white">{fa(count)}</span>}
            </Link>
          </div>
        </div>

        {active && shown && (
          <div className="rise absolute inset-x-0 top-full hidden max-h-[calc(100vh-110px)] overflow-y-auto border-b border-line bg-page lg:block">
            <div className="shop grid grid-cols-[1fr_1fr] gap-10 py-9 xl:grid-cols-[1.1fr_1fr]">
              <div className="flex flex-col items-start justify-between gap-8">
                <ul className={active.children.length > 7 ? 'columns-2 gap-x-14' : ''}>
                  {active.children.map((child, index) => (
                    <li key={child.id} className="break-inside-avoid">
                      <Link href={href(child.slug)} onClick={() => setOpen(null)} onPointerEnter={() => setPeek(index)} onFocus={() => setPeek(index)}
                        className={`sign block py-1.5 text-[32px] transition-[color,transform] duration-200 ${child === shown ? '-translate-x-3 text-oxblood' : 'text-ink/65'}`}>{child.name}</Link>
                    </li>
                  ))}
                </ul>
                <Link href={href(active.slug)} onClick={() => setOpen(null)} className="link">همهٔ کفش‌های {active.name}</Link>
              </div>
              <Link href={href(shown.slug)} onClick={() => setOpen(null)} tabIndex={-1} aria-hidden="true" className="relative block min-h-[340px] overflow-hidden bg-well">
                {shown.image && <Image key={shown.id} src={mediaUrl(shown.image)} alt="" fill sizes="600px" className={isPhoto(shown.image) ? 'fade-on object-cover' : 'walk-on object-contain p-10 pb-16 mix-blend-multiply'} style={{ '--from': 0.5 } as React.CSSProperties} />}
                {shown.description && <span className={`absolute inset-x-0 bottom-0 px-5 pb-4 ${isPhoto(shown.image) ? 'bg-gradient-to-t from-ink/80 to-transparent pt-14 text-white' : ''}`}>{shown.description}</span>}
              </Link>
            </div>
          </div>
        )}
      </header>

      <dialog ref={menu} aria-label="فهرست" onClick={(event) => { if (event.target === event.currentTarget) menu.current?.close() }}
        className="m-0 me-auto h-dvh max-h-none w-[min(88vw,380px)] max-w-none overflow-y-auto bg-page p-5 text-ink backdrop:bg-ink/55">
        <div className="flex items-center justify-between"><span className="font-sign text-[40px] font-bold leading-none text-oxblood">{content.brand.name}</span><button type="button" onClick={() => menu.current?.close()} aria-label="بستن" className="grid h-11 w-11 place-items-center"><X className="h-6 w-6" /></button></div>
        <Suspense><SearchForm className="mt-4" id="q-mobile" onDone={() => menu.current?.close()} /></Suspense>
        {departments.map((department) => (
          <section key={department.id} className="mt-7">
            <h2 className="sign text-3xl"><Link href={href(department.slug)} onClick={() => menu.current?.close()}>{department.name}</Link></h2>
            <ul className="mt-2 grid grid-cols-2 border-t border-ink pt-2">
              {department.children.map((child) => <li key={child.id}><Link href={href(child.slug)} onClick={() => menu.current?.close()} className="block py-2">{child.name}</Link></li>)}
            </ul>
          </section>
        ))}
        <ul className="mt-6 border-t border-line pt-4">
          {[...extra, { label: 'علاقه‌مندی‌ها', href: '/wishlist' }, { label: member ? 'حساب من' : 'ورود به حساب', href: member ? '/profile' : '/auth/login' }, ...content.service_navigation.filter((item) => item.enabled)]
            .filter((item) => isPublishedStorefrontLink(content, item.href))
            .map((item) => <li key={item.href + item.label}><Link href={item.href} onClick={() => menu.current?.close()} className="block py-2">{item.label}</Link></li>)}
        </ul>
      </dialog>
    </>
  )
}

function SearchForm({ id, className = '', onDone }: { id: string; className?: string; onDone?: () => void }) {
  const router = useRouter()
  const current = useSearchParams().get('search') ?? ''
  return (
    <form role="search" className={`relative ${className}`} action="/products" key={current}
      onSubmit={(event) => {
        event.preventDefault()
        const term = String(new FormData(event.currentTarget).get('search') ?? '').trim()
        router.push(term ? `/products?search=${encodeURIComponent(term)}` : '/products')
        onDone?.()
      }}>
      <label htmlFor={id} className="sr-only">جست‌وجوی کفش</label>
      <input id={id} name="search" type="search" defaultValue={current} maxLength={80} placeholder="مثلاً بوت مشکی" className="field !min-h-[42px] pe-10" />
      <button type="submit" aria-label="جست‌وجو" className="absolute inset-y-0 end-0 grid w-10 place-items-center"><Search className="h-[18px] w-[18px]" /></button>
    </form>
  )
}
