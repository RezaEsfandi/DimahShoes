'use client'

import Link from 'next/link'
import { fa, SIZE_RUN } from '@/lib/catalog'
import { useMySize } from '@/lib/shopper'

/** Eleven sizes on a ruler. Each one opens the shelves in that size and is remembered. */
export default function SizeRuler() {
  const { size: mine, set } = useMySize()
  return (
    <nav aria-label="انتخاب شمارهٔ پا" className="grid grid-cols-11">
      {SIZE_RUN.map((size) => (
        <Link
          key={size} href={`/products?sizes=${size}`} onClick={() => set(size)} aria-label={`کفش‌های شمارهٔ ${fa(size)}`}
          className={`ruler-tick relative block pb-3 pt-5 text-center text-[17px] font-bold tabular-nums transition-colors sm:pb-4 sm:text-2xl ${size === mine ? 'bg-oxblood text-white' : 'hover:bg-ink hover:text-white'}`}
        >{fa(size)}</Link>
      ))}
    </nav>
  )
}
