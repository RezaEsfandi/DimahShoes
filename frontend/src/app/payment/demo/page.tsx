'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import RequireMember from '@/components/account/RequireMember'
import { EmptyBox, Loading } from '@/components/ui/bits'
import { errorText, paymentAPI } from '@/lib/api'
import { toman } from '@/lib/catalog'

export default function DemoPaymentPage() { return <Suspense fallback={<Loading />}><Gate /></Suspense> }

function Gate() {
  const authority = useSearchParams().get('authority') ?? ''
  return <RequireMember><Demo authority={authority} /></RequireMember>
}

function Demo({ authority }: { authority: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { data, isPending, isError } = useQuery({ queryKey: ['demo-payment', authority], queryFn: () => paymentAPI.demoDetails(authority), retry: false })
  const choose = async (outcome: 'approved' | 'failed' | 'cancelled') => {
    setBusy(true); setError('')
    try {
      const target = new URL((await paymentAPI.demoConfirm(authority, outcome)).callback_url)
      if (target.origin !== window.location.origin) throw new Error('Foreign return address')
      window.location.assign(target.href)
    } catch (cause) { setError(errorText(cause, 'نتیجه ثبت نشد. وضعیت سفارش را ببینید.')); setBusy(false) }
  }
  if (isPending) return <Loading />
  if (isError || data.status !== 'pending') return <div className="shop pt-10"><EmptyBox title="این پرداخت باز نیست" action={<Link href="/orders" className="btn-main">سفارش‌ها</Link>} /></div>
  return (
    <div className="mx-auto max-w-md px-4 pt-14">
      <h1 className="sign text-4xl">درگاه آزمایشی</h1>
      <p className="mt-3 rounded bg-box-gum px-4 py-3">این درگاه واقعی نیست. پولی جابه‌جا نمی‌شود و نباید اطلاعات کارت وارد کنید.</p>
      <p className="mt-6 flex justify-between border-y border-line py-4"><span>مبلغ</span><b>{toman(data.amount)} تومان</b></p>
      {data.outcome === 'approved' ? <Link href={`/payment/verify?Authority=${encodeURIComponent(authority)}&Status=OK`} className="btn-main mt-6 w-full">ادامه</Link> : (
        <div className="mt-6 grid gap-3"><button type="button" disabled={busy} onClick={() => choose('approved')} className="btn-main">پرداخت موفق</button><button type="button" disabled={busy} onClick={() => choose('failed')} className="btn-line">پرداخت ناموفق</button><button type="button" disabled={busy} onClick={() => choose('cancelled')} className="btn underline">انصراف</button></div>
      )}
      {error && <p role="alert" className="mt-4 font-medium text-anar">{error}</p>}
    </div>
  )
}
