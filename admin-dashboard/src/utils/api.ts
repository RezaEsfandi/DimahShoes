// API utility functions for Django REST API integration
import axios, { AxiosInstance } from 'axios'
import { API_URL, authUtils } from './auth'

/** Where the shop itself lives; the content editor frames it. */
export const STOREFRONT_ORIGIN: string = (() => {
  const api = new URL(API_URL)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname)
  return new URL((import.meta as any).env?.VITE_STOREFRONT_URL || (local ? `${api.protocol}//${api.hostname}:3300` : window.location.origin)).origin
})()

export function storefrontAssetUrl(value: string): string {
  if (value.startsWith('/media/')) return new URL(value, API_URL).href
  if (value.startsWith('/images/') || value === '/placeholder-product.svg') return new URL(value, STOREFRONT_ORIGIN).href
  return value
}

// Create axios instance with interceptors
export const apiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  if (config.data instanceof FormData) config.headers.delete('Content-Type')
  const token = authUtils.getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// An expired access token is renewed once, then the request is repeated.
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config
    if (error.response?.status !== 401 || !request || request._retry) return Promise.reject(error)
    request._retry = true
    if (await authUtils.refresh().catch(() => null) === false) window.location.assign('/login')
    if (!authUtils.getToken()) return Promise.reject(error)
    return apiClient(request)
  }
)

export interface ListResponse<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
}

export interface PaginationParams {
  page?: number
  pageSize?: number
}

export interface FilterParams {
  [key: string]: any
}

export const apiUtils = {
  // Generic CRUD operations  
  getList: async <T>(resource: string, params: any = {}): Promise<ListResponse<T>> => {
    params = { ...params.pagination, ...params.filters, ...params }
    // Convert all parameters directly to query params
    const queryParams: any = {
      page: params.page || 1,
      page_size: params.page_size || params.pageSize || 20,
    }

    // Add all other parameters directly
    Object.keys(params).forEach(key => {
      if (!['pagination', 'filters', 'page', 'pageSize', 'page_size'].includes(key) && params[key] !== undefined && params[key] !== null && params[key] !== '') {
        queryParams[key] = params[key]
      }
    })

    const response = await apiClient.get(`/${resource}/`, { params: queryParams })
    
    return {
      data: response.data.results || response.data,
      total: response.data.count ?? response.data.length ?? 0,
      page: queryParams.page,
      pageSize: queryParams.page_size,
    }
  },

  getAll: async <T>(resource: string, params: any = {}): Promise<T[]> => {
    const items: T[] = []
    for (let page = 1; ; page++) {
      const result = await apiUtils.getList<T>(resource, { ...params, page, page_size: 100 })
      items.push(...result.data)
      if (!result.data.length || items.length >= result.total) return items
    }
  },

  getOne: async <T>(resource: string, id: number | string): Promise<T> => {
    const response = await apiClient.get(`/${resource}/${id}/`)
    return response.data
  },

  create: async <T>(resource: string, data: any): Promise<T> => {
    const response = await apiClient.post(`/${resource}/`, data)
    return response.data
  },

  update: async <T>(resource: string, id: number | string, data: any): Promise<T> => {
    const response = await apiClient.put(`/${resource}/${id}/`, data)
    return response.data
  },

  delete: async (resource: string, id: number | string): Promise<void> => {
    await apiClient.delete(`/${resource}/${id}/`)
  },

  // Specific API endpoints mapped to Django URLs
  products: {
    list: (params?: any) => apiUtils.getList('admin/products', params),
    get: (id: number) => apiUtils.getOne('admin/products', id),
    create: (data: any) => apiUtils.create('admin/products', data),
    update: (id: number, data: any) => apiUtils.update('admin/products', id, data),
    delete: (id: number) => apiUtils.delete('admin/products', id),
    // Toggle product active status
    toggleActive: async (id: number) => {
      const response = await apiClient.post(`/admin/products/${id}/toggle_active/`)
      return response.data
    },
    // Inventory management
    updateStock: async (productId: number, variantData: any) => {
      const response = await apiClient.patch(`/admin/products/${productId}/variants/`, variantData)
      return response.data
    },
    getVariants: async (productId: number) => {
      const response = await apiClient.get(`/admin/products/${productId}/variants/`)
      return response.data
    }
  },

  orders: {
    list: (params?: any) => apiUtils.getList('admin/orders', params),
    get: (id: number) => apiUtils.getOne('admin/orders', id),
    update: (id: number, data: any) => apiUtils.update('admin/orders', id, data),
    // Order status updates
    updateStatus: async (orderId: number, status: string) => {
      const response = await apiClient.patch(`/admin/orders/${orderId}/update_status/`, { status })
      return response.data
    },
    // Get recent orders for dashboard
    getRecent: async (limit: number = 10) => {
      const response = await apiClient.get(`/admin/orders/?page=1&page_size=${limit}&ordering=-created_at`)
      return {
        data: response.data.results || [],
        total: response.data.count || 0
      }
    }
  },

  categories: {
    list: () => apiUtils.getList('admin/categories'),
    get: (id: number) => apiUtils.getOne('admin/categories', id),
    create: (data: any) => apiUtils.create('admin/categories', data),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/admin/categories/${id}/`, data)
      return response.data
    },
    delete: (id: number) => apiUtils.delete('admin/categories', id),
  },

  // Dashboard analytics
  dashboard: {
    getStats: async () => {
      const response = await apiClient.get('/admin/orders/dashboard/')
      return response.data
    },

    getSalesChart: async (days: number = 7) => {
      const response = await apiClient.get('/admin/orders/sales_chart/', { params: { days } })
      return response.data
    }
  },

  // Payment integration for ZarinPal
  payments: {
    list: (params?: any) => apiUtils.getList('payments', params),
    get: (id: number) => apiUtils.getOne('payments', id),
    // Verify payment status
    verify: async (authority: string, orderId: number) => {
      const response = await apiClient.post('/payments/verify/', {
        authority,
        order_id: orderId
      })
      return response.data
    }
  },

  brands: {
    list: (params?: any) => apiUtils.getList('admin/brands', params),
    create: (data: any) => apiUtils.create('admin/brands', data),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/admin/brands/${id}/`, data)
      return response.data
    },
    delete: (id: number) => apiUtils.delete('admin/brands', id),
  },

  customers: {
    list: (params?: any) => apiUtils.getList('auth/admin/customers', params),
    get: (id: number) => apiUtils.getOne('auth/admin/customers', id),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/auth/admin/customers/${id}/`, data)
      return response.data
    },
  },

  coupons: {
    list: (params?: any) => apiUtils.getList('admin/coupons', params),
    create: (data: any) => apiUtils.create('admin/coupons', data),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/admin/coupons/${id}/`, data)
      return response.data
    },
    delete: (id: number) => apiUtils.delete('admin/coupons', id),
  },

  reviews: {
    list: (params?: any) => apiUtils.getList('admin/reviews', params),
    approve: async (id: number) => {
      const response = await apiClient.post(`/admin/reviews/${id}/approve/`)
      return response.data
    },
    reject: async (id: number) => {
      const response = await apiClient.post(`/admin/reviews/${id}/reject/`)
      return response.data
    },
    delete: (id: number) => apiUtils.delete('admin/reviews', id),
  },

  shippingMethods: {
    list: (params?: any) => apiUtils.getList('admin/shipping-methods', params),
    create: (data: any) => apiUtils.create('admin/shipping-methods', data),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/admin/shipping-methods/${id}/`, data)
      return response.data
    },
    delete: (id: number) => apiUtils.delete('admin/shipping-methods', id),
  },

  settings: {
    list: () => apiUtils.getList('auth/admin/settings'),
    create: (data: any) => apiUtils.create('auth/admin/settings', data),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/auth/admin/settings/${id}/`, data)
      return response.data
    },
    delete: (id: number) => apiUtils.delete('auth/admin/settings', id),
  },

  contactMessages: {
    list: (params?: any) => apiUtils.getList('auth/admin/contact-messages', params),
    update: async (id: number, data: any) => {
      const response = await apiClient.patch(`/auth/admin/contact-messages/${id}/`, data)
      return response.data
    },
  },

  media: {
    list: (params?: any) => apiUtils.getList('admin/media', params),
    setColor: async (id: number, color: number | null) => (await apiClient.patch(`/admin/media/${id}/`, { color })).data,
    delete: (id: number) => apiUtils.delete('admin/media', id),
  },

  logs: {
    tail: async (limit: number = 200) => {
      const response = await apiClient.get('/auth/admin/logs/', { params: { limit } })
      return response.data
    },
  }
}
