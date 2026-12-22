'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Notices from '@/components/ui/Notices'
import { restoreSession } from '@/lib/session'
import { useCart, useMySize } from '@/lib/shopper'
import { storefrontDefaults, type StorefrontContent } from '@/lib/storefront-content'

const Content = createContext<StorefrontContent>(storefrontDefaults)
const Ready = createContext(false)

export const useContent = () => useContext(Content)
/** True once browser-only state (cart, size) has been read; before that, render neutral. */
export const useReady = () => useContext(Ready)

export function Providers({ children, content }: { children: React.ReactNode; content: StorefrontContent }) {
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
      <Content.Provider value={content}><Ready.Provider value={ready}>{children}</Ready.Provider></Content.Provider>
      <Notices />
    </QueryClientProvider>
  )
}
