export const PREVIEW_PAGES = ['home', 'about', 'contact', 'faq', 'shipping', 'returns', 'privacy'] as const
export type PreviewPage = (typeof PREVIEW_PAGES)[number]
export const isPreviewPage = (value: unknown): value is PreviewPage => PREVIEW_PAGES.includes(value as PreviewPage)
