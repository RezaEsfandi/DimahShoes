'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useShopSizes } from '@/app/providers'
import { fa, sizeForFoot } from '@/lib/catalog'
import { notify, useMySize } from '@/lib/shopper'

const STEPS = ['پاشنه را به دیوار بچسبانید و روی یک کاغذ بایستید.', 'جلوی بلندترین انگشت خط بکشید.', 'از لبهٔ کاغذ تا خط را اندازه بگیرید؛ پای بزرگ‌تر ملاک است.']

/** `sizes` narrows the answer to one shoe's run; otherwise it is everything the shop sells. */
export default function FootSizer({ compact = false, sizes }: { compact?: boolean; sizes?: string[] }) {
  const shop = useShopSizes()
  const run = (sizes ?? shop).filter((item) => Number(item) >= 15 && Number(item) <= 55)
  const [first, last] = [Number(run[0]), Number(run[run.length - 1])]
  const footFor = (value: number) => Math.round((value / 1.5 - 1.5) * 10) / 10
  const [min, max] = [Math.max(8, Math.floor(footFor(first)) - 1), Math.min(30, Math.ceil(footFor(last)) + 1)]
  const [length, setLength] = useState(() => (run.length ? footFor(Number(run[Math.floor((run.length - 1) / 2)])) : 24))
  const { size: mine, set } = useMySize()
  if (!run.length) return null
  const exact = sizeForFoot(length)
  const size = Number(run.reduce((best, item) => (Math.abs(Number(item) - exact) < Math.abs(Number(best) - exact) ? item : best)))
  // The drawing shares the ruler's scale: 30cm fills 600 units.
  const foot = length * 20
  return (
    <div className={compact ? '' : 'grid gap-8 lg:grid-cols-[1fr_1.5fr] lg:gap-14'}>
      {!compact && (
        <div>
          <h2 className="sign text-3xl sm:text-[42px]">پایتان چند است؟</h2>
          <ol className="mt-5 space-y-3">
            {STEPS.map((step, index) => <li key={step} className="flex gap-3"><span className="sign w-6 shrink-0 text-2xl leading-7 text-oxblood">{fa(index + 1)}</span>{step}</li>)}
          </ol>
        </div>
      )}
      <div>
        <div dir="ltr">
          <svg viewBox="0 0 640 250" className="w-full" aria-hidden="true">
            <path d="M20 6v190" className="stroke-ink" strokeWidth="6" />
            <g transform={`translate(${20 - foot / 119} 22) scale(${foot / 476} 1)`}>
              <path d="M4 84c0-44 34-66 86-62 62 5 98 22 158 10 62-12 120-32 186-26 26 2 44 14 46 32 1 14-8 20-8 26 10 12 6 22-4 28 2 12-6 20-16 22-2 12-12 16-24 16-6 10-18 12-32 12-74 0-130-34-202-30-70 4-98 26-136 22C24 130 4 114 4 84z" className="fill-oxblood/15 stroke-oxblood" strokeWidth="4" vectorEffect="non-scaling-stroke" />
              <path d="M470 24c8 2 10 10 8 18" fill="none" className="stroke-oxblood" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            </g>
            <path d={`M${20 + foot} 8v188`} stroke="#1f2d40" strokeWidth="2.5" strokeDasharray="7 5" />
            <rect x="20" y="196" width="612" height="50" className="fill-brass" />
            {Array.from({ length: 31 }, (_, cm) => (
              <g key={cm}><path d={`M${20 + cm * 20} 196v${cm % 5 ? 10 : 18}`} className="stroke-ink" strokeWidth="1.6" />
                {cm % 5 === 0 && cm > 0 && <text x={20 + cm * 20 - (cm === 30 ? 8 : 0)} y="237" textAnchor="middle" fontSize="17" fontWeight="700" className="fill-ink">{fa(cm)}</text>}</g>
            ))}
          </svg>
          <label className="mt-3 block" dir="rtl">
            <span className="text-sm font-bold">طول پا: {length.toLocaleString('fa-IR', { minimumFractionDigits: 1 })} سانتی‌متر</span>
            <input type="range" min={min} max={max} step={0.1} value={length} onChange={(event) => setLength(Number(event.target.value))} dir="ltr" className="mt-2 h-8 w-full accent-oxblood" />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-4">
          <output className="sign text-3xl">شمارهٔ {fa(size)}</output>
          <button type="button" disabled={mine === String(size)} onClick={() => { set(String(size)); notify(`از این به بعد شمارهٔ ${fa(size)} روی کفش‌ها پررنگ است.`) }} className="btn-main">{mine === String(size) ? 'شمارهٔ شما همین است' : 'همین شماره را نگه دار'}</button>
          {!compact && <Link href={`/products?sizes=${size}`} className="link">کفش‌های شمارهٔ {fa(size)}</Link>}
        </div>
        <p className="mt-3 text-[13px] text-ink-soft">این عدد برای قالب استاندارد است. قالب هر کفش در مشخصاتش نوشته شده.</p>
      </div>
    </div>
  )
}
