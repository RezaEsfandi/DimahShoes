'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import AccountShell from '@/components/account/AccountShell'
import { EmptyBox, Loading } from '@/components/ui/bits'
import { orderAPI, rows } from '@/lib/api'
import { fa, faDate, toman } from '@/lib/catalog'
import { ORDER_STATUS, type OrderRow } from '@/lib/orders'

export default function OrdersPage() { return <AccountShell title="سفارش‌ها"><Orders /></AccountShell> }

function Orders() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['orders'], queryFn: async () => rows<OrderRow>(await orderAPI.list()) })
  if (isPending) return <Loading />
  if (isError) return <EmptyBox title="سفارش‌ها باز نشد" action={<button type="button" onClick={() => refetch()} className="btn-main">دوباره امتحان کن</button>} />
  if (!data.length) return <EmptyBox title="هنوز سفارشی ندارید" action={<Link href="/products" className="btn-main">دیدن کفش‌ها</Link>} />
  return (
    <ul className="divide-y divide-line border-y border-line">
      {data.map((order) => (
        <li key={order.id}><Link href={`/orders/${order.id}`} className="grid grid-cols-2 gap-x-6 gap-y-1 py-4 hover:bg-white sm:grid-cols-[1fr_1fr_auto_160px] sm:items-center sm:px-3">
          <span><b dir="ltr">{order.order_number}</b><span className="block text-sm text-ink-soft">{faDate(order.created_at)}</span></span>
          <span className={`font-bold ${order.status === 'pending' ? 'text-anar' : order.status === 'delivered' ? 'text-bottle' : ''}`}>{ORDER_STATUS[order.status] ?? order.status}</span>
          <span className="text-sm">{fa(order.items_count)} مدل</span><span className="sm:text-end">{toman(order.total)} تومان</span>
        </Link></li>
      ))}
    </ul>
  )
}
