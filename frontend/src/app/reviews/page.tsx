'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import AccountShell from '@/components/account/AccountShell'
import { EmptyBox, Loading, Stars } from '@/components/ui/bits'
import { errorText, reviewAPI, rows } from '@/lib/api'
import { faDate, type Review } from '@/lib/catalog'
import { notify } from '@/lib/shopper'

export default function ReviewsPage() { return <AccountShell title="نظرهای من"><Reviews /></AccountShell> }

function Reviews() {
  const client = useQueryClient()
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['my-reviews'], queryFn: async () => rows<Review>(await reviewAPI.mine()) })
  const remove = useMutation({ mutationFn: (id: number) => reviewAPI.remove(id), onSuccess: () => client.invalidateQueries({ queryKey: ['my-reviews'] }), onError: (error) => notify(errorText(error, 'نظر پاک نشد.'), 'bad') })
  if (isPending) return <Loading />
  if (isError) return <EmptyBox title="نظرها باز نشد" action={<button type="button" onClick={() => refetch()} className="btn-main">دوباره امتحان کن</button>} />
  if (!data.length) return <EmptyBox title="هنوز نظری ننوشته‌اید" action={<Link href="/orders" className="btn-main">سفارش‌ها</Link>}>بعد از رسیدن کفش، از صفحهٔ همان سفارش می‌توانید نظر بنویسید.</EmptyBox>
  return (
    <ul className="divide-y divide-line border-y border-line">
      {data.map((review) => <li key={review.id} className="py-5"><p className="flex flex-wrap items-center gap-3"><Link href={`/products/${review.product_slug}`} className="font-bold hover:underline">{review.product_name}</Link><Stars value={review.rating} />{!review.is_approved && <span className="rounded bg-box-gum px-2 text-sm">در انتظار بررسی</span>}</p><h2 className="mt-2 font-bold">{review.title}</h2><p className="whitespace-pre-line leading-8">{review.comment}</p><p className="mt-2 text-sm text-ink-soft">{faDate(review.created_at)} <button type="button" disabled={remove.isPending} onClick={() => { if (window.confirm('این نظر پاک شود؟')) remove.mutate(review.id) }} className="ms-4 text-anar underline">پاک کردن</button></p></li>)}
    </ul>
  )
}
