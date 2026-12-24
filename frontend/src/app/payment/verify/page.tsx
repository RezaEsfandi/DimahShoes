'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import RequireMember from '@/components/account/RequireMember'
import ShopPicture from '@/components/shop/ShopPicture'
import { EmptyBox, Loading } from '@/components/ui/bits'
import { errorText, paymentAPI } from '@/lib/api'
import { fa, toman } from '@/lib/catalog'

export default function VerifyPage() { return <Suspense fallback={<Loading />}><RequireMember><Verify /></RequireMember></Suspense> }

function Verify() {
  const params = useSearchParams()
  const authority = params.get('Authority') ?? ''
  // Even after a refusal the server is asked: it closes that attempt so a new page can be opened, and it alone knows if money moved.
  const refused = !authority || params.get('Status') === 'NOK'
  const { data, isPending, error } = useQuery({ queryKey: ['verify', authority], queryFn: () => paymentAPI.verify(authority, { state: params.get('Status') === 'OK' ? 'OK' : 'NOK', ...(params.get('Receipt') && { tracking: params.get('Receipt')! }) }), enabled: Boolean(authority), retry: false, staleTime: Infinity, gcTime: Infinity })
  const back = <Link href="/orders" className="btn-main">سفارش‌ها و پرداخت دوباره</Link>
  if (!authority || (error && refused)) return <div className="shop pt-10"><EmptyBox title="پرداخت انجام نشد" action={back}>سفارش ثبت شده و کفش‌ها مدت کوتاهی کنار گذاشته می‌شوند. از صفحهٔ سفارش می‌توانید دوباره پرداخت کنید.</EmptyBox></div>
  if (error) return <div className="shop pt-10"><EmptyBox title="پرداخت تأیید نشد" action={back}>{errorText(error, 'اگر مبلغی از حسابتان کم شده، اول وضعیت سفارش را ببینید.')}</EmptyBox></div>
  if (isPending) return <Loading label="در حال تأیید پرداخت؛ صفحه را نبندید" />
  return (
    <div className="shop grid items-center gap-10 pt-12 lg:grid-cols-2">
      <div>
        <h1 className="sign text-5xl text-bottle sm:text-6xl">مبارک باشد</h1>
        <p className="mt-4 text-[17px]">پرداخت انجام شد و کفش‌ها می‌روند برای بسته‌بندی.</p>
        <dl className="mt-6 max-w-sm divide-y divide-line border-y border-line"><div className="flex justify-between py-3"><dt>مبلغ</dt><dd className="font-bold">{toman(data.amount)} تومان</dd></div><div className="flex justify-between py-3"><dt>کد پیگیری پرداخت</dt><dd className="font-bold" dir="ltr">{fa(data.ref_id)}</dd></div></dl>
        <p className="mt-7 flex flex-wrap gap-3"><Link href={`/orders/${data.order_id}`} className="btn-main">دیدن سفارش</Link><Link href="/products" className="btn-line">برگشت به قفسه‌ها</Link></p>
      </div>
      <ShopPicture />
    </div>
  )
}
