'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Notices from '@/components/ui/Notices'
import { restoreSession } from '@/lib/session'
import { useCart, useMySize } from '@/lib/shopper'
import { storefrontDefaults, type StorefrontContent } from '@/lib/storefront-content'

const Content = createContext<StorefrontContent>(storefrontDefaults)
const Ready = createContext(false)
const Sizes = createContext<string[]>([])

export const useContent = () => useContext(Content)
/** The sizes this shop sells, across all departments. */
export const useShopSizes = () => useContext(Sizes)
/** True once browser-only state (cart, size) has been read; before that, render neutral. */
export const useReady = () => useContext(Ready)

export function Providers({ children, content, sizes }: { children: React.ReactNode; content: StorefrontContent; sizes: string[] }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } }))
  const [ready, setReady] = useState(false)
  useEffect(() => {
    useCart.persist.rehydrate()
    useMySize.persist.rehydrate()
    setReady(true)
    void restoreSession()
  }, [])
  return (
    <QueryClientProvider client={client}>
      <Content.Provider value={content}><Sizes.Provider value={sizes}><Ready.Provider value={ready}>{children}</Ready.Provider></Sizes.Provider></Content.Provider>
      <Notices />
    </QueryClientProvider>
  )
}
