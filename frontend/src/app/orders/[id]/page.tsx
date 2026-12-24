'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Image from 'next/image'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import AccountShell from '@/components/account/AccountShell'
import PayWays, { usePayWays } from '@/components/checkout/PayWays'
import { EmptyBox, Loading } from '@/components/ui/bits'
import { errorText, orderAPI, paymentAPI } from '@/lib/api'
import { fa, faDate, mediaUrl, toman } from '@/lib/catalog'
import { ORDER_STATUS, ORDER_STEPS, type Order } from '@/lib/orders'
import { notify } from '@/lib/shopper'

export default function OrderPage() { return <AccountShell title="سفارش"><OrderDetail /></AccountShell> }

function OrderDetail() {
  const id = Number(useParams<{ id: string }>().id)
  const client = useQueryClient()
  const { data: order, isPending, isError } = useQuery<Order>({ queryKey: ['order', id], queryFn: () => orderAPI.get(id), enabled: Number.isInteger(id) })
  const { ways, way, pick, bank } = usePayWays(order?.status === 'pending' ? Number(order.total) : null)
  const pay = useMutation({ mutationFn: () => paymentAPI.initiate(id, way?.slug), onSuccess: (data) => window.location.assign(data.payment_url), onError: (error) => notify(errorText(error, 'درگاه باز نشد. کمی بعد دوباره امتحان کنید.'), 'bad') })
  const cancel = useMutation({
    mutationFn: () => orderAPI.cancel(id),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['order', id] }); client.invalidateQueries({ queryKey: ['orders'] }); notify('سفارش لغو شد.') },
    onError: (error) => notify(errorText(error, 'سفارشی که پرداختش باز است لغو نمی‌شود. چند دقیقه بعد دوباره امتحان کنید.'), 'bad'),
  })
  if (isError || !Number.isInteger(id)) return <EmptyBox title="این سفارش پیدا نشد" action={<Link href="/orders" className="btn-main">سفارش‌ها</Link>} />
  if (isPending) return <Loading />
  const step = ORDER_STEPS.indexOf(order.status)
  return (
    <div>
      <p className="-mt-3 text-ink-soft"><span dir="ltr">{order.order_number}</span>، {faDate(order.created_at)}</p>
      {step >= 0 ? (
        <ol className="mt-6 grid grid-cols-5 text-center text-xs sm:text-sm">
          {ORDER_STEPS.map((key, index) => <li key={key} aria-current={index === step ? 'step' : undefined} className={`border-t-[8px] pt-2 ${index <= step ? 'border-oxblood' : 'border-ink/15 text-ink-soft'} ${index === step ? 'font-bold' : ''}`}>{ORDER_STATUS[key]}</li>)}
        </ol>
      ) : <p className="mt-5 inline-block rounded bg-ink px-3 py-1 font-bold text-white">{ORDER_STATUS[order.status]}</p>}
      {order.status === 'pending' && (
        <div className="mt-6 rounded-box bg-well p-5"><p>این سفارش هنوز پرداخت نشده. کفش‌ها مدت کوتاهی برایتان کنار گذاشته می‌شوند و بعد به قفسه برمی‌گردند.</p>
          {ways.length > 1 && <div className="mt-5"><PayWays ways={ways} way={way} pick={pick} /></div>}
          <p className="mt-4 flex flex-wrap gap-3"><button type="button" onClick={() => pay.mutate()} disabled={pay.isPending} className="btn-main">پرداخت {toman(order.total)} تومان{!bank && ` با ${way!.name}`}</button><button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending} className="btn underline">لغو سفارش</button></p></div>
      )}
      {order.tracking_code && <p className="mt-6">کد رهگیری پست: <b dir="ltr" className="select-all">{order.tracking_code}</b></p>}
      <div className="mt-8 grid gap-10 xl:grid-cols-[1fr_300px]">
        <ul className="divide-y divide-line border-y border-line">
          {order.items.map((item) => <li key={item.id} className="flex items-center gap-4 py-4"><span className="relative h-20 w-20 shrink-0 rounded bg-well"><Image src={mediaUrl(item.product_image)} alt="" fill sizes="80px" className="object-contain" /></span><span className="flex-1"><Link href={`/products/${item.product_slug}`} className="font-bold hover:underline">{item.product_name}</Link><span className="block text-sm text-ink-soft">{[item.size_name && `شمارهٔ ${fa(item.size_name)}`, item.color_name, `${fa(item.quantity)} جفت`].filter(Boolean).join('، ')}</span></span><span>{toman(item.subtotal)}</span></li>)}
        </ul>
        <div className="space-y-6">
          <dl className="space-y-1.5">{[['جمع کفش‌ها', toman(order.subtotal)], ...(Number(order.discount) ? [['تخفیف', `${toman(order.discount)}−`]] : []), ['ارسال', Number(order.shipping_cost) ? toman(order.shipping_cost) : 'رایگان']].map(([label, value]) => <div key={label} className="flex justify-between"><dt>{label}</dt><dd>{value}</dd></div>)}<div className="flex justify-between border-t border-ink pt-2 font-bold"><dt>جمع کل</dt><dd>{toman(order.total)} تومان</dd></div></dl>
          <div><h2 className="font-bold">گیرنده</h2><p>{order.shipping_full_name}، {fa(order.shipping_mobile)}</p><p className="leading-7">{order.shipping_province}، {order.shipping_city}، {order.shipping_address}</p><p className="text-sm text-ink-soft">کد پستی {fa(order.shipping_postal_code)}</p></div>
          {order.status === 'delivered' && <Link href={`/reviews/new?order=${order.id}`} className="btn-line w-full">نوشتن نظر</Link>}
        </div>
      </div>
    </div>
  )
}
