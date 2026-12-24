'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import AddressForm, { type Address } from '@/components/account/AddressForm'
import RequireMember from '@/components/account/RequireMember'
import PayWays, { usePayWays } from '@/components/checkout/PayWays'
import { EmptyBox, Loading } from '@/components/ui/bits'
import { addressAPI, checkoutAPI, errorText, orderAPI, paymentAPI, rows } from '@/lib/api'
import { fa, toman } from '@/lib/catalog'
import { cartTotal, notify, useCart } from '@/lib/shopper'
import { pullCart } from '@/lib/use-cart-sync'

type Shipping = { id: number; name: string; description: string; base_cost: string; free_shipping_threshold: string | null; estimated_days_min: number; estimated_days_max: number }

export default function CheckoutPage() { return <RequireMember><Checkout /></RequireMember> }

function Checkout() {
  const router = useRouter()
  const lines = useCart((state) => state.lines)
  const subtotal = cartTotal(lines)
  const [synced, setSynced] = useState(false)
  const [pickedAddress, setAddress] = useState<number | null>(null)
  const [pickedShipping, setShipping] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState<{ code: string; discount: number; for: number } | null>(null)
  const [notes, setNotes] = useState('')
  const [leaving, setLeaving] = useState(false)

  // Prices and stock come from the server cart, not from what this browser remembers.
  useEffect(() => { pullCart().catch(() => notify('سبد خرید به‌روز نشد.', 'bad')).finally(() => setSynced(true)) }, [])

  const addresses = useQuery({ queryKey: ['addresses'], queryFn: async () => rows<Address>(await addressAPI.list()) })
  const methods = useQuery({ queryKey: ['shipping'], queryFn: async () => rows<Shipping>(await checkoutAPI.shipping()) })
  const address = addresses.data?.find((item) => item.id === pickedAddress) ?? addresses.data?.find((item) => item.is_default) ?? addresses.data?.[0]
  const method = methods.data?.find((item) => item.id === pickedShipping) ?? methods.data?.[0]
  const cost = (item: Shipping) => (item.free_shipping_threshold !== null && subtotal >= Number(item.free_shipping_threshold) ? 0 : Number(item.base_cost))
  const discount = coupon && coupon.for === subtotal ? coupon.discount : 0
  const payable = Math.max(0, subtotal - discount + (method ? cost(method) : 0))
  const { ways, way, pick, bank } = usePayWays(synced && method && payable ? payable : null)

  const saveAddress = useMutation({
    mutationFn: (data: unknown) => addressAPI.create(data),
    onSuccess: async (created) => { await addresses.refetch(); setAddress(created.id); setAdding(false) },
    onError: (error) => notify(errorText(error, 'نشانی ذخیره نشد.'), 'bad'),
  })
  const applyCoupon = useMutation({
    mutationFn: () => checkoutAPI.coupon(code.trim(), subtotal),
    onSuccess: (data) => setCoupon({ ...data, for: subtotal }),
    onError: (error) => { setCoupon(null); notify(errorText(error, 'این کد معتبر نیست.'), 'bad') },
  })
  const place = useMutation({
    mutationFn: () => orderAPI.create({ address_id: address!.id, notes: notes.trim(), coupon_code: discount ? coupon!.code : '', shipping_method_id: method?.id ?? null }),
    onSuccess: async (order) => {
      // The pairs are reserved by the order now, so the cart is done.
      setLeaving(true)
      useCart.getState().replace([])
      try { window.location.assign((await paymentAPI.initiate(order.id, way?.slug)).payment_url) } catch (error) {
        notify(errorText(error, 'سفارش ثبت شد ولی درگاه باز نشد. از همین صفحه دوباره پرداخت کنید.'), 'bad')
        router.replace(`/orders/${order.id}`)
      }
    },
    onError: (error) => { notify(errorText(error, 'سفارش ثبت نشد. دوباره امتحان کنید.'), 'bad'); pullCart().catch(() => {}) },
  })

  if (place.isSuccess || leaving) return <Loading label="در حال رفتن به درگاه" />
  if (!synced || addresses.isPending || methods.isPending) return <Loading />
  if (!lines.length) return <div className="shop pt-10"><EmptyBox title="چیزی برای تسویه نیست" action={<Link href="/products" className="btn-main">دیدن کفش‌ها</Link>} /></div>
  if (addresses.isError || methods.isError) return <div className="shop pt-10"><EmptyBox title="تسویه باز نشد" action={<button type="button" onClick={() => { addresses.refetch(); methods.refetch() }} className="btn-main">دوباره امتحان کن</button>} /></div>

  const showForm = adding || !addresses.data.length
  const card = 'flex cursor-pointer gap-3 rounded-box border bg-white p-4 has-[:checked]:border-oxblood has-[:checked]:ring-1 has-[:checked]:ring-oxblood border-ink/25'
  return (
    <div className="shop pt-10">
      <h1 className="sign text-5xl">تسویه</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-12">
          <section aria-labelledby="where">
            <h2 id="where" className="text-xl font-bold">کفش کجا برسد؟</h2>
            {!showForm && (
              <div role="radiogroup" aria-labelledby="where" className="mt-4 grid gap-3 sm:grid-cols-2">
                {addresses.data.map((item) => <label key={item.id} className={card}><input type="radio" name="address" checked={address?.id === item.id} onChange={() => setAddress(item.id)} className="mt-1.5 h-4 w-4 shrink-0 accent-oxblood" /><span><b>{item.title}</b><span className="block text-sm leading-6">{item.province}، {item.city}، {item.address}</span><span className="block text-sm text-ink-soft">{item.full_name}، {fa(item.mobile)}</span></span></label>)}
              </div>
            )}
            <div className="mt-4">{showForm ? <AddressForm busy={saveAddress.isPending} onSave={(data) => saveAddress.mutate(data)} onCancel={addresses.data.length ? () => setAdding(false) : undefined} /> : <button type="button" onClick={() => setAdding(true)} className="link">نشانی تازه</button>}</div>
          </section>

          <section aria-labelledby="how">
            <h2 id="how" className="text-xl font-bold">چطور بفرستیم؟</h2>
            {methods.data.length ? (
              <div role="radiogroup" aria-labelledby="how" className="mt-4 grid gap-3">
                {methods.data.map((item) => <label key={item.id} className={card}><input type="radio" name="shipping" checked={method?.id === item.id} onChange={() => setShipping(item.id)} className="mt-1.5 h-4 w-4 shrink-0 accent-oxblood" /><span className="flex-1"><span className="flex justify-between gap-4"><b>{item.name}</b><b>{cost(item) ? `${toman(cost(item))} تومان` : 'رایگان'}</b></span><span className="block text-sm text-ink-soft">{fa(item.estimated_days_min)} تا {fa(item.estimated_days_max)} روز کاری{item.description && `. ${item.description}`}</span></span></label>)}
              </div>
            ) : <p className="mt-3 text-anar">فعلاً روش ارسال فعالی نداریم. از صفحهٔ تماس خبرمان کنید.</p>}
          </section>

          <PayWays ways={ways} way={way} pick={pick} />

          <section><label htmlFor="notes" className="text-xl font-bold">چیزی هست که باید بدانیم؟</label><textarea id="notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} rows={3} placeholder="اختیاری؛ مثلاً زنگ واحد خراب است، تماس بگیرید." className="field mt-3" /></section>
        </div>

        <aside className="self-start rounded-box border-t-[10px] border-brass bg-white p-5 lg:sticky lg:top-24">
          <ul className="space-y-2 text-sm">{lines.map((line) => <li key={line.variantId} className="flex justify-between gap-3"><span>{line.name}{line.size && `، ${fa(line.size)}`}{line.color && `، ${line.color}`}{line.quantity > 1 && ` × ${fa(line.quantity)}`}</span><span className="shrink-0">{toman(line.price * line.quantity)}</span></li>)}</ul>
          <form className="mt-4 flex gap-2 border-t border-line pt-4" onSubmit={(event) => { event.preventDefault(); applyCoupon.mutate() }}>
            <label htmlFor="coupon" className="sr-only">کد تخفیف</label><input id="coupon" value={code} onChange={(event) => setCode(event.target.value)} maxLength={50} dir="auto" placeholder="کد تخفیف" className="field min-w-0" /><button type="submit" disabled={!code.trim() || applyCoupon.isPending} className="btn-line shrink-0">ثبت</button>
          </form>
          <dl className="mt-4 space-y-2 border-t border-line pt-4">
            <Row label="جمع کفش‌ها" value={toman(subtotal)} />{discount > 0 && <Row label={`تخفیف ${coupon!.code}`} value={`${toman(discount)}−`} />}{method && <Row label="ارسال" value={cost(method) ? toman(cost(method)) : 'رایگان'} />}
            <div className="flex items-baseline justify-between border-t border-ink pt-3"><dt className="font-bold">قابل پرداخت</dt><dd className="text-xl font-extrabold">{toman(payable)} <span className="text-sm font-normal">تومان</span></dd></div>
          </dl>
          <button type="button" disabled={!address || !method || showForm || place.isPending} onClick={() => place.mutate()} className="btn-main mt-5 min-h-[54px] w-full text-[17px]">{place.isPending ? 'در حال ثبت…' : bank ? 'رفتن به درگاه بانک' : `رفتن به ${way!.name}`}</button>
          {showForm && <p className="mt-2 text-center text-sm text-ink-soft">اول نشانی را ذخیره کنید.</p>}
        </aside>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) { return <div className="flex justify-between"><dt>{label}</dt><dd>{value}</dd></div> }
