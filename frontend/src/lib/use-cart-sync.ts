'use client'

import { cartAPI, rows } from './api'
import { mediaUrl } from './catalog'
import { useSession } from './session'
import { useCart, type CartLine } from './shopper'

type ServerItem = {
  id: number; quantity: number; product_name: string; product_slug: string; product_image?: string | null
  variant: { id: number; price: string; available_stock: number; size?: { name: string } | null; color?: { name: string } | null }
}

const toLine = (item: ServerItem): CartLine => ({
  itemId: item.id, variantId: item.variant.id, slug: item.product_slug, name: item.product_name,
  image: mediaUrl(item.product_image), price: Number(item.variant.price), quantity: item.quantity,
  stock: item.variant.available_stock, size: item.variant.size?.name, color: item.variant.color?.name,
})

export const signedIn = () => useSession.getState().status === 'member'
const adopt = (cart: { items?: ServerItem[] }) => useCart.getState().replace(rows(cart.items ?? []).map(toLine))

/** The server cart is the source of truth for members; guests keep theirs in the browser. */
export async function addToCart(line: CartLine) {
  if (signedIn()) adopt(await cartAPI.add(line.variantId, line.quantity))
  else useCart.getState().add(line)
}
export async function changeQuantity(line: CartLine, quantity: number) {
  if (signedIn() && line.itemId) adopt(await cartAPI.update(line.itemId, quantity))
  else useCart.getState().setQuantity(line.variantId, quantity)
}
export async function removeFromCart(line: CartLine) {
  if (signedIn() && line.itemId) adopt(await cartAPI.remove(line.itemId))
  else useCart.getState().remove(line.variantId)
}

/**
 * Move a guest cart into the account once, right after sign-in. A pair that
 * sold out in the meantime is skipped and reported instead of failing the rest.
 */
export async function mergeGuestCart(): Promise<number> {
  const guest = useCart.getState().lines.filter((line) => !line.itemId)
  let skipped = 0
  for (const line of guest) {
    try { await cartAPI.add(line.variantId, line.quantity) } catch { skipped += 1 }
  }
  adopt(await cartAPI.get())
  return skipped
}
export async function pullCart() { adopt(await cartAPI.get()) }
