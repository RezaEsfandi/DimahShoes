import type { Metadata, Viewport } from 'next'
import './globals.css'
import Footer from '@/components/layout/Footer'
import Header from '@/components/layout/Header'
import { getPublishedStorefront } from '@/lib/published-storefront'
import { sizesOf } from '@/lib/catalog'
import { siteUrl } from '@/lib/seo'
import { themeVariables } from '@/lib/theme'
import { getCategories } from '@/lib/server-catalog'
import { Providers } from './providers'

export async function generateViewport(): Promise<Viewport> { return { themeColor: (await getPublishedStorefront()).theme.primary } }

export async function generateMetadata(): Promise<Metadata> {
  const content = await getPublishedStorefront()
  return {
    metadataBase: new URL(siteUrl),
    title: { default: content.seo.title, template: `%s | ${content.brand.name}` },
    description: content.seo.description,
    ...(content.footer.enamad_meta ? { other: { enamad: content.footer.enamad_meta } } : {}),
    openGraph: { locale: 'fa_IR', type: 'website', siteName: content.brand.name, images: ['/images/storefront/og.png'] },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [content, categories] = await Promise.all([getPublishedStorefront(), getCategories()])
  return (
    <html lang="fa" dir="rtl" data-scroll-behavior="smooth" style={themeVariables(content.theme) as React.CSSProperties}>
      <body>
        <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[80] focus:bg-white focus:p-3">رفتن به محتوا</a>
        <Providers content={content} sizes={sizesOf(categories)}>
          <Header categories={categories} />
          <main id="content" className="min-h-[60vh]">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  )
}
