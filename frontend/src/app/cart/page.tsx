'use client'

import { Minus, Plus, Trash2 } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useReady } from '@/app/providers'
import { EmptyBox, Loading, Price } from '@/components/ui/bits'
import { errorText } from '@/lib/api'
import { fa, toman } from '@/lib/catalog'
import { useSession } from '@/lib/session'
import { cartCount, cartTotal, notify, useCart, type CartLine } from '@/lib/shopper'
import { changeQuantity, pullCart, removeFromCart } from '@/lib/use-cart-sync'

export default function CartPage() {
  const ready = useReady()
  const lines = useCart((state) => state.lines)
  const status = useSession((state) => state.status)
  const [busy, setBusy] = useState<number | null>(null)
  useEffect(() => { if (status === 'member') pullCart().catch(() => {}) }, [status])

  const act = async (line: CartLine, work: () => Promise<void>) => {
    setBusy(line.variantId)
    try { await work() } catch (error) { notify(errorText(error, 'تغییر سبد انجام نشد.'), 'bad'); if (status === 'member') pullCart().catch(() => {}) } finally { setBusy(null) }
  }

  if (!ready || status === 'loading') return <Loading />
  if (!lines.length) return <div className="shop pt-10"><h1 className="sr-only">سبد خرید</h1><EmptyBox title="سبدتان خالی است" action={<Link href="/products" className="btn-main">دیدن کفش‌ها</Link>}>هر کفشی که انتخاب کنید همین‌جا می‌ماند، حتی بدون ورود به حساب.</EmptyBox></div>

  return (
    <div className="shop pt-10">
      <h1 className="sign text-5xl">سبد خرید</h1>
      <div className="mt-7 grid gap-10 lg:grid-cols-[1fr_340px]">
        <ul className="divide-y divide-line border-y border-line">
          {lines.map((line) => (
            <li key={line.variantId} className={`grid grid-cols-[92px_1fr] gap-4 py-5 sm:grid-cols-[120px_1fr_auto] sm:gap-6 ${busy === line.variantId ? 'opacity-50' : ''}`}>
              <Link href={`/products/${line.slug}`} tabIndex={-1} aria-hidden="true" className="relative aspect-square rounded-box bg-box-blue"><Image src={line.image} alt="" fill sizes="120px" className="object-contain" /></Link>
              <div>
                <h2 className="text-lg font-bold"><Link href={`/products/${line.slug}`} className="hover:underline">{line.name}</Link></h2>
                <p className="text-ink-soft">{[line.size && `شمارهٔ ${fa(line.size)}`, line.color].filter(Boolean).join('، ')}</p>
                <p className="mt-1"><Price value={line.price} /></p>
              </div>
              <div className="flex items-center gap-2 max-sm:col-start-2">
                <div className="flex items-center rounded border border-ink/40">
                  <button type="button" disabled={busy !== null || line.quantity >= line.stock} onClick={() => act(line, () => changeQuantity(line, line.quantity + 1))} aria-label={`یک جفت بیشتر از ${line.name}`} className="grid h-11 w-10 place-items-center disabled:opacity-30"><Plus className="h-4 w-4" /></button>
                  <span className="min-w-8 text-center font-bold" aria-label={`${fa(line.quantity)} جفت`}>{fa(line.quantity)}</span>
                  <button type="button" disabled={busy !== null || line.quantity <= 1} onClick={() => act(line, () => changeQuantity(line, line.quantity - 1))} aria-label={`یک جفت کمتر از ${line.name}`} className="grid h-11 w-10 place-items-center disabled:opacity-30"><Minus className="h-4 w-4" /></button>
                </div>
                <button type="button" disabled={busy !== null} onClick={() => act(line, () => removeFromCart(line))} aria-label={`برداشتن ${line.name} از سبد`} className="grid h-11 w-11 place-items-center text-ink-soft hover:text-anar"><Trash2 className="h-[18px] w-[18px]" /></button>
              </div>
            </li>
          ))}
        </ul>
        <aside className="self-start rounded-box border-t-[10px] border-gum bg-white p-5 lg:sticky lg:top-24">
          <p className="flex justify-between"><span>{fa(cartCount(lines))} جفت کفش</span><b>{toman(cartTotal(lines))} تومان</b></p>
          <p className="mt-2 text-sm text-ink-soft">هزینهٔ ارسال را در مرحلهٔ بعد، پیش از پرداخت می‌بینید.</p>
          <Link href="/checkout" className="btn-main mt-5 min-h-[52px] w-full text-[17px]">ادامه و ثبت نشانی</Link>
          <Link href="/products" className="mt-3 block text-center text-sm underline">برگشت به قفسه‌ها</Link>
        </aside>
      </div>
    </div>
  )
}
