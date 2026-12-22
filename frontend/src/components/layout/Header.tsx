'use client'

import { Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useContent } from '@/app/providers'
import { fa, type Category } from '@/lib/catalog'
import { useSession } from '@/lib/session'
import { cartCount, useCart } from '@/lib/shopper'
import { isPublishedStorefrontLink } from '@/lib/storefront-content'
import MySize from './MySize'

const ART = /^(women|men)-(sneakers|heels|flats|boots|sandals|giveh|formal|loafers)$/

export default function Header({ categories }: { categories: Category[] }) {
  const content = useContent()
  const pathname = usePathname()
  const count = useCart((state) => cartCount(state.lines))
  const member = useSession((state) => state.status === 'member')
  const [open, setOpen] = useState<string | null>(null)
  const menu = useRef<HTMLDialogElement>(null)
  const bar = useRef<HTMLElement>(null)
  const departments = content.navigation_auto_categories ? categories : []
  const extra = content.navigation.filter((item) => item.enabled && item.href !== '/products')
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

  return (
    <>
      {announcement.enabled && announcement.text && (
        <p className="bg-ink px-4 py-1.5 text-center text-[13px] text-white">
          {announcement.href ? <Link href={announcement.href} className="hover:underline">{announcement.text}</Link> : announcement.text}
        </p>
      )}
      <header ref={bar} className="sticky top-0 z-50 border-b border-line bg-page">
        <div className="shop flex h-[60px] items-center gap-1 sm:h-[68px] sm:gap-2">
          <button type="button" onClick={() => menu.current?.showModal()} aria-label="فهرست" className="-ms-2 grid h-11 w-11 place-items-center lg:hidden"><Menu className="h-6 w-6" /></button>

          {/* The shop sign hangs below the edge of the bar. */}
          <Link href="/" className="relative z-10 self-start" aria-label={`${content.brand.name}، صفحهٔ اول`}>
            <span className="sign flex h-[70px] items-end rounded-b bg-oxblood px-3.5 pb-2 text-[34px] text-white sm:h-[84px] sm:px-5 sm:pb-3 sm:text-[42px]">
              {/* eslint-disable-next-line @next/next/no-img-element -- owner-supplied logo of unknown size */}
              {content.brand.logo ? <img src={content.brand.logo} alt={content.brand.logo_alt} className="h-9 w-auto" /> : content.brand.name}
            </span>
          </Link>

          <nav aria-label="دسته‌ها" className="ms-5 hidden items-center lg:flex">
            {departments.map((department) => (
              <button key={department.id} type="button" aria-expanded={open === department.slug} onClick={() => setOpen(open === department.slug ? null : department.slug)}
                className={`relative h-[68px] px-4 text-[17px] font-bold ${open === department.slug ? 'text-oxblood after:absolute after:inset-x-4 after:bottom-0 after:h-1 after:bg-oxblood' : 'hover:text-oxblood'}`}>{department.name}</button>
            ))}
            {extra.map((item) => <Link key={item.href + item.label} href={item.href} className={`px-4 text-[15px] ${item.accent ? 'font-bold text-anar' : ''} hover:underline`}>{item.label}</Link>)}
          </nav>

          <div className="ms-auto flex items-center">
            <Suspense><SearchForm className="me-3 hidden w-52 xl:block" id="q" /></Suspense>
            <MySize />
            <Link href="/wishlist" aria-label="علاقه‌مندی‌ها" className="hidden h-11 w-11 place-items-center hover:text-oxblood sm:grid"><Heart className="h-[22px] w-[22px]" /></Link>
            <Link href={member ? '/profile' : '/auth/login'} aria-label={member ? 'حساب من' : 'ورود'} className="hidden h-11 w-11 place-items-center hover:text-oxblood sm:grid"><UserRound className="h-[22px] w-[22px]" /></Link>
            <Link href="/cart" aria-label={count ? `سبد خرید، ${fa(count)} جفت` : 'سبد خرید'} className="relative -me-2 grid h-11 w-11 place-items-center hover:text-oxblood">
              <ShoppingBag className="h-[22px] w-[22px]" />
              {count > 0 && <span className="absolute end-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-anar px-1 text-xs font-bold text-white">{fa(count)}</span>}
            </Link>
          </div>
        </div>

        {active && (
          <div className="rise absolute inset-x-0 top-full hidden border-b border-line bg-page pb-8 pt-10 lg:block">
            <div className="shop grid grid-cols-[repeat(6,1fr)] items-end">
              {active.children.map((child) => (
                <Link key={child.id} href={`/products?categories=${child.slug}`} onClick={() => setOpen(null)} className="group text-center">
                  {ART.test(child.slug) && <Image src={`/images/storefront/${child.slug}.webp`} alt="" width={560} height={396} className="mx-auto h-24 w-auto object-contain object-bottom" />}
                  <span className="board block" />
                  <span className="mt-3 block font-bold group-hover:underline">{child.name}</span>
                </Link>
              ))}
            </div>
            <p className="shop mt-6"><Link href={`/products?categories=${active.slug}`} onClick={() => setOpen(null)} className="link">همهٔ کفش‌های {active.name}</Link></p>
          </div>
        )}
      </header>

      <dialog ref={menu} aria-label="فهرست" onClick={(event) => { if (event.target === event.currentTarget) menu.current?.close() }}
        className="m-0 me-auto h-dvh max-h-none w-[min(88vw,380px)] max-w-none overflow-y-auto bg-page p-5 text-ink backdrop:bg-ink/55">
        <div className="flex items-center justify-between"><span className="sign text-3xl text-oxblood">{content.brand.name}</span><button type="button" onClick={() => menu.current?.close()} aria-label="بستن" className="grid h-11 w-11 place-items-center"><X className="h-6 w-6" /></button></div>
        <Suspense><SearchForm className="mt-4" id="q-mobile" onDone={() => menu.current?.close()} /></Suspense>
        {departments.map((department) => (
          <section key={department.id} className="mt-7">
            <h2 className="sign text-2xl"><Link href={`/products?categories=${department.slug}`} onClick={() => menu.current?.close()}>{department.name}</Link></h2>
            <ul className="mt-2 grid grid-cols-2 border-t-[6px] border-gum pt-2">
              {department.children.map((child) => <li key={child.id}><Link href={`/products?categories=${child.slug}`} onClick={() => menu.current?.close()} className="block py-2">{child.name}</Link></li>)}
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
