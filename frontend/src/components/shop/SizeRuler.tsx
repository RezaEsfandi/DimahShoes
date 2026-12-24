'use client'

import Link from 'next/link'
import { useShopSizes } from '@/app/providers'
import { fa } from '@/lib/catalog'
import { useMySize } from '@/lib/shopper'

/** The shop's sizes on a ruler. Each one opens the shelves in that size and is remembered. */
export default function SizeRuler() {
  const { size: mine, set } = useMySize()
  const sizes = useShopSizes()
  if (!sizes.length) return null
  return (
    <nav aria-label="انتخاب شمارهٔ پا" className="ruler no-bar" style={{ '--sizes': sizes.length } as React.CSSProperties}>
      {sizes.map((size) => (
        <Link
          key={size} href={`/products?sizes=${size}`} onClick={() => set(size)} aria-label={`کفش‌های شمارهٔ ${fa(size)}`}
          className={`ruler-tick relative block pb-3 pt-5 text-center text-[17px] font-bold tabular-nums transition-colors sm:pb-4 sm:text-2xl ${size === mine ? 'bg-oxblood text-white' : 'hover:bg-ink hover:text-white'}`}
        >{fa(size)}</Link>
      ))}
    </nav>
  )
}
