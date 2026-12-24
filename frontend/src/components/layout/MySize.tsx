'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useShopSizes } from '@/app/providers'
import { fa } from '@/lib/catalog'
import { useMySize } from '@/lib/shopper'

export default function MySize() {
  const { size: remembered, set } = useMySize()
  const sizes = useShopSizes()
  const size = remembered && sizes.includes(remembered) ? remembered : null
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [open])
  if (!sizes.length) return null
  return (
    <div ref={root} className="relative me-1">
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}
        className={`flex h-[42px] items-center gap-2 shrink-0 whitespace-nowrap rounded border border-ink/50 px-2.5 text-sm font-bold sm:px-3 ${size ? 'bg-well' : ''}`}>
        {size ? <><span className="hidden font-normal sm:inline">شمارهٔ من</span><span className="text-[17px]">{fa(size)}</span></> : 'شمارهٔ پا'}
      </button>
      {open && (
        <div className="rise absolute end-0 top-[calc(100%+10px)] z-20 w-[290px] rounded-box border border-line bg-white p-4 shadow-[0_10px_28px_rgb(42_23_28/0.16)] max-sm:fixed max-sm:inset-x-4 max-sm:top-[118px] max-sm:w-auto">
          <p className="text-sm">شماره‌تان را بزنید تا روی همهٔ کفش‌ها پررنگ شود.</p>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {sizes.map((item) => <button key={item} type="button" aria-pressed={item === size} onClick={() => { set(item); setOpen(false) }} className={`h-11 rounded border text-[17px] font-bold ${item === size ? 'border-navy bg-navy text-white' : 'border-ink/30 hover:border-navy hover:bg-well'}`}>{fa(item)}</button>)}
            <button type="button" disabled={!size} onClick={() => set(null)} className="h-11 text-sm underline disabled:no-underline disabled:opacity-40">پاک کن</button>
          </div>
          <Link href="/#size" onClick={() => setOpen(false)} className="link mt-4 inline-block text-sm">شماره‌ام را نمی‌دانم</Link>
        </div>
      )}
    </div>
  )
}
