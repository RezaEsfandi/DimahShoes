'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState, type FormEvent } from 'react'
import AccountShell from '@/components/account/AccountShell'
import { EmptyBox, Field, Loading } from '@/components/ui/bits'
import { errorText, orderAPI, reviewAPI } from '@/lib/api'
import { fa } from '@/lib/catalog'
import type { Order } from '@/lib/orders'
import { notify } from '@/lib/shopper'

export default function NewReviewPage() { return <AccountShell title="نوشتن نظر"><Suspense fallback={<Loading />}><NewReview /></Suspense></AccountShell> }

function NewReview() {
  const router = useRouter()
  const orderId = Number(useSearchParams().get('order'))
  const [rating, setRating] = useState(0)
  const [error, setError] = useState('')
  const { data: order, isPending, isError } = useQuery<Order>({ queryKey: ['order', orderId], queryFn: () => orderAPI.get(orderId), enabled: orderId > 0 })
  const create = useMutation({
    mutationFn: (data: FormData) => reviewAPI.create(data),
    onSuccess: () => { notify('نظرتان ثبت شد و بعد از بررسی دیده می‌شود.'); router.push('/reviews') },
    onError: (cause) => setError(errorText(cause, 'ثبت نشد. شاید قبلاً برای این کفش نظر نوشته‌اید.')),
  })
  if (!(orderId > 0) || isError || (order && order.status !== 'delivered')) return <EmptyBox title="برای این سفارش نمی‌شود نظر نوشت" action={<Link href="/orders" className="btn-main">سفارش‌ها</Link>}>نظر نوشتن بعد از رسیدن کفش باز می‌شود.</EmptyBox>
  if (isPending) return <Loading />
  const products = [...new Map(order.items.map((item) => [item.product_id, item])).values()]
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!rating) return setError('چند ستاره می‌دهید؟')
    const data = new FormData(event.currentTarget)
    const files = data.getAll('images').filter((file): file is File => file instanceof File && file.size > 0)
    if (files.length > 4 || files.some((file) => file.size > 10 * 1024 * 1024)) return setError('حداکثر ۴ عکس و هرکدام تا ۱۰ مگابایت.')
    data.delete('images')
    files.forEach((file) => data.append('images', file))
    setError('')
    create.mutate(data)
  }
  return (
    <form onSubmit={submit} className="max-w-xl space-y-5">
      <div><label htmlFor="product" className="mb-1.5 block text-sm font-bold">کدام کفش؟</label><select id="product" name="product" className="field">{products.map((item) => <option key={item.product_id} value={item.product_id}>{item.product_name}</option>)}</select></div>
      <fieldset><legend className="text-sm font-bold">چند ستاره؟</legend><div className="mt-1 flex" dir="ltr">{[1, 2, 3, 4, 5].map((star) => <label key={star} className={`cursor-pointer px-1 text-4xl leading-none has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-navy ${star <= rating ? 'text-brass' : 'text-ink/20'}`}><input type="radio" name="rating" value={star} checked={rating === star} onChange={() => setRating(star)} className="sr-only" /><span aria-hidden="true">★</span><span className="sr-only">{fa(star)} ستاره</span></label>)}</div></fieldset>
      <Field id="review-title" name="title" label="در یک جمله" required maxLength={255} />
      <div><label htmlFor="comment" className="mb-1.5 block text-sm font-bold">بقیهٔ ماجرا</label><textarea id="comment" name="comment" required rows={5} maxLength={3000} placeholder="قالبش چطور بود؟ همان شمارهٔ همیشگی را برداشتید؟" className="field" /></div>
      <div><label htmlFor="images" className="mb-1.5 block text-sm font-bold">عکس (تا ۴ عدد، اختیاری)</label><input id="images" name="images" type="file" accept="image/png,image/jpeg,image/webp" multiple className="block w-full text-sm file:me-3 file:rounded file:border-0 file:bg-ink file:px-4 file:py-2.5 file:text-white" /></div>
      {error && <p role="alert" className="font-medium text-anar">{error}</p>}
      <button type="submit" disabled={create.isPending} className="btn-main">{create.isPending ? 'در حال ثبت…' : 'ثبت نظر'}</button>
    </form>
  )
}
