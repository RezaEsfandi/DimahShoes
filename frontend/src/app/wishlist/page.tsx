'use client'

import Link from 'next/link'
import AccountShell from '@/components/account/AccountShell'
import ProductCard from '@/components/shop/ProductCard'
import { useWishlist } from '@/components/shop/WishButton'
import { EmptyBox, Loading } from '@/components/ui/bits'

export default function WishlistPage() { return <AccountShell title="علاقه‌مندی‌ها"><Wishlist /></AccountShell> }

function Wishlist() {
  const { data, isPending, isError, refetch } = useWishlist()
  if (isPending) return <Loading />
  if (isError) return <EmptyBox title="فهرست باز نشد" action={<button type="button" onClick={() => refetch()} className="btn-main">دوباره امتحان کن</button>} />
  if (!data.length) return <EmptyBox title="هنوز چیزی کنار نگذاشته‌اید" action={<Link href="/products" className="btn-main">دیدن کفش‌ها</Link>}>قلب گوشهٔ هر جعبه، کفش را اینجا نگه می‌دارد.</EmptyBox>
  return <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">{data.map((item) => <ProductCard key={item.id} product={item.product} />)}</div>
}
