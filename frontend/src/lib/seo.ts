export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3300').replace(/\/$/, '')
export const publicRoutes = ['/', '/products', '/about', '/contact', '/faq', '/shipping', '/returns', '/privacy']
export const privateRoutes = ['/auth', '/profile', '/addresses', '/orders', '/reviews', '/wishlist', '/cart', '/checkout', '/payment', '/preview']
