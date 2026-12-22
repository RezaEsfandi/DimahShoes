'use client'

import { fa, type SizeCell } from '@/lib/catalog'
import { useMySize } from '@/lib/shopper'

/** The line of sizes stamped on a shoebox label. Struck through means sold out. */
export default function SizeRun({ sizes }: { sizes: SizeCell[] }) {
  const mine = useMySize((state) => state.size)
  if (!sizes.length) return null
  const left = sizes.filter((size) => size.in_stock).map((size) => size.name)
  return (
    <>
      <span className="sr-only">{left.length ? `شماره‌های موجود: ${left.map(fa).join('، ')}` : 'همهٔ شماره‌ها تمام شده'}</span>
      <span aria-hidden="true" className="flex justify-between gap-px text-[12px] leading-5 tabular-nums sm:text-[13px]">
        {sizes.map((size) => {
          const isMine = size.name === mine
          return (
            <span key={size.name} className={`min-w-[17px] flex-1 text-center ${isMine && size.in_stock ? 'bg-navy font-bold text-white' : ''} ${size.in_stock ? '' : `text-ink/45 line-through decoration-ink/60 ${isMine ? 'outline outline-1 outline-ink/40' : ''}`}`}>{fa(size.name)}</span>
          )
        })}
      </span>
    </>
  )
}
