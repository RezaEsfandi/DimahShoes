'use client'

import Link from 'next/link'
import { fa } from '@/lib/catalog'
import { catalogHref, type CatalogState } from '@/lib/catalog-query'
import { useMySize } from '@/lib/shopper'

export default function MySizeHint({ state, sizes }: { state: CatalogState; sizes: string[] }) {
  const size = useMySize((store) => store.size)
  if (!size || !sizes.includes(size) || state.sizes.length) return null
  return <p className="mt-3 text-sm">شمارهٔ شما {fa(size)} است. <Link href={catalogHref(state, { sizes: [size] })} scroll={false} className="link">فقط همین شماره را نشان بده</Link></p>
}
