import axios, { isAxiosError } from 'axios'
import { browserApiUrl } from './api-base'
import { getAccessToken, refreshSession } from './session'

const client = axios.create({ timeout: 15000 })

client.interceptors.request.use((config) => {
  config.baseURL = browserApiUrl()
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(undefined, async (error) => {
  const request = error.config
  if (error.response?.status === 401 && getAccessToken() && request && !request.retried) {
    request.retried = true
    const token = await refreshSession().catch(() => null)
    if (token) return client(request)
  }
  return Promise.reject(error)
})

/** Paginated and plain list endpoints both come back as an array. */
export function rows<T>(data: { results?: T[] } | T[] | undefined): T[] {
  return Array.isArray(data) ? data : data?.results ?? []
}

/** The API answers some failures in Persian; show those, never raw English internals. */
export function errorText(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback
  if (error.response?.status === 429) return 'درخواست‌ها زیاد شد. چند دقیقه بعد دوباره امتحان کنید.'
  if (!error.response) return 'ارتباط با فروشگاه برقرار نشد. اینترنت را بررسی کنید.'
  const message = error.response.data?.error ?? error.response.data?.message
  return typeof message === 'string' && /[آ-ی]/.test(message) ? message : fallback
}

const get = <T>(url: string, params?: Record<string, unknown>) => client.get<T>(url, { params }).then((r) => r.data)
const post = <T = any>(url: string, data?: unknown) => client.post<T>(url, data).then((r) => r.data)
const patch = <T = any>(url: string, data?: unknown) => client.patch<T>(url, data).then((r) => r.data)
const remove = <T = any>(url: string, params?: Record<string, unknown>) => client.delete<T>(url, { params }).then((r) => r.data)

export const authAPI = {
  sendCode: (mobile: string) => post('/auth/send-otp/', { mobile }),
  verifyCode: (mobile: string, code: string) => client.post('/auth/verify-otp/', { mobile, code }, { withCredentials: true }).then((r) => r.data),
  logout: () => client.post('/auth/logout/', undefined, { withCredentials: true }),
  updateProfile: (data: unknown) => patch('/auth/profile/', data),
}
export const productAPI = {
  list: (params: Record<string, unknown>) => get<any>('/products/', params),
  featured: () => get<any>('/products/featured/'),
}
export const cartAPI = {
  get: () => get<any>('/cart/'),
  add: (variantId: number, quantity: number) => post('/cart/', { variant_id: variantId, quantity }),
  update: (itemId: number, quantity: number) => patch('/cart/update_item/', { item_id: itemId, quantity }),
  remove: (itemId: number) => remove('/cart/remove_item/', { item_id: itemId }),
  clear: () => remove('/cart/clear/'),
}
export const addressAPI = {
  list: () => get<any>('/auth/addresses/'),
  create: (data: unknown) => post('/auth/addresses/', data),
  update: (id: number, data: unknown) => patch(`/auth/addresses/${id}/`, data),
  remove: (id: number) => remove(`/auth/addresses/${id}/`),
}
export const orderAPI = {
  list: () => get<any>('/orders/'),
  get: (id: number) => get<any>(`/orders/${id}/`),
  create: (data: { address_id: number; notes: string; coupon_code: string; shipping_method_id: number | null }) => post('/orders/create_order/', data),
  cancel: (id: number) => post(`/orders/${id}/cancel/`),
}
export const wishlistAPI = {
  list: () => get<any>('/wishlist/'),
  add: (productId: number) => post('/wishlist/', { product_id: productId }),
  remove: (id: number) => remove(`/wishlist/${id}/`),
}
export const checkoutAPI = {
  coupon: (code: string, subtotal: number) => post('/coupons/validate/', { code, subtotal }),
  shipping: () => get<any>('/shipping-methods/'),
}
export const siteAPI = {
  content: () => get<any>('/auth/storefront/'),
  newsletter: (email: string) => post('/auth/newsletter/', { email }),
  contact: (data: unknown) => post('/auth/contact/', data),
}
export const reviewAPI = {
  mine: () => get<any>('/reviews/my_reviews/'),
  create: (data: FormData) => post('/reviews/', data),
  remove: (id: number) => remove(`/reviews/${id}/`),
}
export const paymentAPI = {
  methods: (amount: number) => get<any>('/payments/methods/', { amount }),
  initiate: (orderId: number, gateway = '') => post('/payments/initiate/', { order_id: orderId, gateway, callback_url: `${window.location.origin}/payment/verify` }),
  verify: (authority: string, returned: { state?: string; tracking?: string } = {}) => post('/payments/verify/', { authority, ...returned }),
  demoDetails: (authority: string) => get<any>('/payments/demo/', { authority }),
  demoConfirm: (authority: string, outcome: 'approved' | 'failed' | 'cancelled') => post('/payments/demo/', { authority, outcome }),
}
