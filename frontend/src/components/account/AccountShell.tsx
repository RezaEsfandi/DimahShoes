'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { authAPI } from '@/lib/api'
import { fa } from '@/lib/catalog'
import { forgetSession, useSession } from '@/lib/session'
import { notify, useCart } from '@/lib/shopper'
import RequireMember from './RequireMember'

const LINKS = [['/orders', 'سفارش‌ها'], ['/addresses', 'نشانی‌ها'], ['/wishlist', 'علاقه‌مندی‌ها'], ['/reviews', 'نظرهای من'], ['/profile', 'مشخصات من']]

export default function AccountShell({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const pathname = usePathname()
  const user = useSession((state) => state.user)
  const leave = async () => {
    try { await authAPI.logout() } catch { return notify('خروج انجام نشد. اینترنت را بررسی کنید و دوباره بزنید.', 'bad') }
    forgetSession()
    useCart.getState().replace([])
    // A full load also empties everything this page kept in memory.
    window.location.replace('/')
  }
  return (
    <RequireMember>
      <div className="shop grid gap-x-12 gap-y-6 pt-10 lg:grid-cols-[210px_1fr]">
        <aside>
          <p className="font-bold">{user?.full_name || 'حساب من'}</p><p className="text-sm text-ink-soft">{user && fa(user.mobile)}</p>
          <nav aria-label="حساب من" className="no-bar mt-4 flex overflow-x-auto border-b-[6px] border-brass lg:block lg:border-b-0 lg:border-s-[6px]">
            {LINKS.map(([href, label]) => <Link key={href} href={href} aria-current={pathname.startsWith(href) ? 'page' : undefined} className="block whitespace-nowrap px-4 py-2.5 hover:underline aria-[current]:bg-oxblood aria-[current]:font-bold aria-[current]:text-white">{label}</Link>)}
            <button type="button" onClick={leave} className="block whitespace-nowrap px-4 py-2.5 text-ink-soft hover:underline">خروج</button>
          </nav>
        </aside>
        <div className="min-w-0"><div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="sign text-4xl">{title}</h1>{action}</div>{children}</div>
      </div>
    </RequireMember>
  )
}
