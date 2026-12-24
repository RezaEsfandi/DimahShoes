'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Notices from '@/components/ui/Notices'
import { restoreSession } from '@/lib/session'
import { useCart, useMySize } from '@/lib/shopper'
import { storefrontDefaults, type StorefrontContent } from '@/lib/storefront-content'

const Content = createContext<StorefrontContent>(storefrontDefaults)
const ReplaceContent = createContext<(content: StorefrontContent) => void>(() => {})
const Ready = createContext(false)
const Sizes = createContext<string[]>([])

export const useContent = () => useContext(Content)
/** Only the panel's preview swaps the content; everywhere else it is what the shop published. */
export const useReplaceContent = () => useContext(ReplaceContent)
/** The sizes this shop sells, across all departments. */
export const useShopSizes = () => useContext(Sizes)
/** True once browser-only state (cart, size) has been read; before that, render neutral. */
export const useReady = () => useContext(Ready)

export function Providers({ children, content: published, sizes }: { children: React.ReactNode; content: StorefrontContent; sizes: string[] }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } }))
  const [ready, setReady] = useState(false)
  const [draft, setDraft] = useState<StorefrontContent | null>(null)
  const content = draft ?? published
  useEffect(() => {
    useCart.persist.rehydrate()
    useMySize.persist.rehydrate()
    setReady(true)
    void restoreSession()
  }, [])
  return (
    <QueryClientProvider client={client}>
      <ReplaceContent.Provider value={setDraft}><Content.Provider value={content}><Sizes.Provider value={sizes}><Ready.Provider value={ready}>{children}</Ready.Provider></Sizes.Provider></Content.Provider></ReplaceContent.Provider>
      <Notices />
    </QueryClientProvider>
  )
}
