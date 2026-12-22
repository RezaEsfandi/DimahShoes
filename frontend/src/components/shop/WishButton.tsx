'use client'

import { Heart } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rows, wishlistAPI } from '@/lib/api'
import type { ProductCardData } from '@/lib/catalog'
import { useSession } from '@/lib/session'
import { notify } from '@/lib/shopper'

export type WishItem = { id: number; product: ProductCardData }

export function useWishlist() {
  const member = useSession((state) => state.status === 'member')
  return useQuery({ queryKey: ['wishlist'], queryFn: async () => rows<WishItem>(await wishlistAPI.list()), enabled: member })
}

export default function WishButton({ productId, name, className = '' }: { productId: number; name: string; className?: string }) {
  const member = useSession((state) => state.status === 'member')
  const { data } = useWishlist()
  const client = useQueryClient()
  const saved = member ? data?.find((item) => item.product.id === productId) : undefined
  const toggle = useMutation({
    mutationFn: () => (saved ? wishlistAPI.remove(saved.id) : wishlistAPI.add(productId)),
    onSuccess: () => client.invalidateQueries({ queryKey: ['wishlist'] }),
    onError: () => notify('ذخیره نشد. دوباره امتحان کنید.', 'bad'),
  })
  return (
    <button
      type="button" aria-pressed={Boolean(saved)} aria-label={`${saved ? 'برداشتن از' : 'افزودن به'} علاقه‌مندی‌ها: ${name}`} disabled={toggle.isPending}
      onClick={() => (member ? toggle.mutate() : notify('برای نگه‌داشتن کفش‌ها اول وارد حساب شوید.', 'bad'))}
      className={`grid h-11 w-11 place-items-center rounded-full bg-ink/10 text-ink transition-colors hover:bg-ink hover:text-white ${className}`}
    >
      <Heart className={`h-[18px] w-[18px] ${saved ? 'fill-anar text-anar' : ''}`} strokeWidth={2} />
    </button>
  )
}
