import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** The one thing we remember about a shopper without an account. */
export const useMySize = create<{ size: string | null; set: (size: string | null) => void }>()(
  persist((set) => ({ size: null, set: (size) => set({ size }) }), { name: 'dimah-size', skipHydration: true }),
)

export type CartLine = {
  variantId: number; itemId?: number; slug: string; name: string; image: string
  price: number; quantity: number; stock: number; size?: string; color?: string
}
type CartState = {
  lines: CartLine[]
  add: (line: CartLine) => void
  setQuantity: (variantId: number, quantity: number) => void
  remove: (variantId: number) => void
  replace: (lines: CartLine[]) => void
}
export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (line) => set(({ lines }) => {
        const existing = lines.find((item) => item.variantId === line.variantId)
        if (!existing) return { lines: [...lines, line] }
        const quantity = Math.min(existing.quantity + line.quantity, line.stock)
        return { lines: lines.map((item) => (item === existing ? { ...item, ...line, quantity } : item)) }
      }),
      setQuantity: (variantId, quantity) => set(({ lines }) => ({ lines: lines.map((item) => (item.variantId === variantId ? { ...item, quantity } : item)) })),
      remove: (variantId) => set(({ lines }) => ({ lines: lines.filter((item) => item.variantId !== variantId) })),
      replace: (lines) => set({ lines }),
    }),
    { name: 'dimah-cart', skipHydration: true, storage: createJSONStorage(() => localStorage) },
  ),
)
export const cartCount = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.quantity, 0)
export const cartTotal = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.price * line.quantity, 0)

type Notice = { id: number; text: string; tone: 'ok' | 'bad' }
export const useNotices = create<{ list: Notice[] }>(() => ({ list: [] }))
let nextId = 0
export function notify(text: string, tone: Notice['tone'] = 'ok') {
  const notice = { id: ++nextId, text, tone }
  useNotices.setState(({ list }) => ({ list: [...list.slice(-1), notice] }))
  setTimeout(() => useNotices.setState(({ list }) => ({ list: list.filter((item) => item.id !== notice.id) })), 4200)
}
