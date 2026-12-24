'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { paymentAPI } from '@/lib/api'

export type PayWay = { slug: string; name: string; note: string }

/** The ways to pay this many Toman. With one way, or none known, there is nothing to choose. */
export function usePayWays(amount: number | null) {
  const [picked, pick] = useState('')
  const { data = [] } = useQuery<PayWay[]>({ queryKey: ['pay-ways', amount], queryFn: () => paymentAPI.methods(amount!), enabled: amount !== null, placeholderData: keepPreviousData, staleTime: 60_000, retry: false })
  const way = data.find((item) => item.slug === picked) ?? data[0]
  return { ways: data, way, pick, bank: !way || way.slug === 'zarinpal' || way.slug === 'demo' }
}

export default function PayWays({ ways, way, pick }: Pick<ReturnType<typeof usePayWays>, 'ways' | 'way' | 'pick'>) {
  if (ways.length < 2) return null
  return (
    <section aria-labelledby="pay">
      <h2 id="pay" className="text-xl font-bold">چطور پرداخت می‌کنید؟</h2>
      <div role="radiogroup" aria-labelledby="pay" className="mt-4 grid gap-3 sm:grid-cols-2">
        {ways.map((item) => <label key={item.slug} className="flex cursor-pointer gap-3 rounded-box border border-ink/25 bg-white p-4 has-[:checked]:border-oxblood has-[:checked]:ring-1 has-[:checked]:ring-oxblood"><input type="radio" name="pay-way" checked={way?.slug === item.slug} onChange={() => pick(item.slug)} className="mt-1.5 h-4 w-4 shrink-0 accent-oxblood" /><span className="min-w-0"><b>{item.name}</b>{item.note && <span className="block text-sm leading-6 text-ink-soft">{item.note}</span>}</span></label>)}
      </div>
    </section>
  )
}
