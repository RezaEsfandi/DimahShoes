import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { 
  Package, 
  Eye, 
  Edit, 
  Search, 
  Filter,
  Calendar
} from 'lucide-react'
import { apiUtils } from '../utils/api'
import Pagination from '../components/Pagination'

interface Order {
  id: number
  order_number: string
  customer_name: string
  customer_mobile: string
  total_amount: number
  total: number
  status: 'pending' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled'
  created_at: string
  items_count: number
  shipping_address: string
}

const statusColors = {
  pending: 'bg-yellow-100 text-yellow-800',
  paid: 'bg-green-100 text-green-800',
  refunded: 'bg-gray-100 text-gray-800',
  processing: 'bg-blue-100 text-blue-800',
  shipped: 'bg-purple-100 text-purple-800',
  delivered: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
}

const paymentStatusColors = {
  cancelled: 'bg-gray-100 text-gray-800',
  pending: 'bg-yellow-100 text-yellow-800',
  paid: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  refunded: 'bg-gray-100 text-gray-800',
}

const paymentLabels = {
  cancelled: 'لغو شده',
  pending: 'در انتظار پرداخت',
  paid: 'پرداخت شده',
  failed: 'پرداخت ناموفق',
  refunded: 'بازگشت وجه',
}
const nextStatus: Record<string, string> = { pending: 'cancelled', paid: 'processing', processing: 'shipped', shipped: 'delivered' }
const statusLabels: Record<string, string> = { pending: 'در انتظار', paid: 'پرداخت شده', processing: 'در حال پردازش', shipped: 'ارسال شده', delivered: 'تحویل شده', cancelled: 'لغو شده', refunded: 'مرجوع شده' }

const OrdersList: React.FC = () => {
  const navigate = useNavigate()
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [orders, setOrders] = useState<Order[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 })

  // Fetch real orders from API
  useEffect(() => {
    fetchOrders()
  }, [statusFilter, searchTerm, pagination.page])

  const fetchOrders = async () => {
    setIsLoading(true)
    setError('')
    try {
      const filters: any = {}
      if (statusFilter !== 'all') {
        filters.status = statusFilter
      }
      
      const result = await apiUtils.orders.list({
        page: pagination.page,
        pageSize: pagination.pageSize,
        ...filters,
        search: searchTerm || undefined
      })
      
      setOrders((result.data as Order[]) || [])
      setPagination(prev => ({ 
        ...prev, 
        total: result.total || 0 
      }))
    } catch (error) {
      console.error('Error fetching orders:', error)
      // Fallback to empty array on error
      setOrders([])
      setError('دریافت سفارش‌ها انجام نشد. دوباره تلاش کنید.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleStatusChange = async (orderId: number, newStatus: string) => {
    if (newStatus === 'cancelled' && !confirm('سفارش پرداخت‌نشده لغو و موجودی رزروشده آزاد شود؟')) return
    try {
      // Call API to update the order status
      await apiUtils.orders.updateStatus(orderId, newStatus)
      
      // Update local state
      setOrders(prev => 
        prev.map(order => 
          order.id === orderId ? { ...order, status: newStatus as any } : order
        )
      )
    } catch (error) {
      console.error('Error updating order status:', error)
      // Refresh orders to get correct state
      await fetchOrders()
      setError('تغییر وضعیت مجاز نیست یا ذخیره نشد؛ جزئیات سفارش را بررسی کنید.')
    }
  }

  if (isLoading && !orders.length) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="h-16 bg-gray-200 rounded-lg"></div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">مدیریت سفارش‌ها</h1>
          <p className="text-gray-600 mt-1">مشاهده و مدیریت تمام سفارش‌های فروشگاه</p>
        </div>
      </div>

      {/* Filters */}
      <div className="dashboard-card mb-6">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute right-3 top-3 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="جستجو در سفارش‌ها..."
                className="w-full pl-4 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPagination(prev => ({ ...prev, page: 1 })) }}
              />
            </div>
          </div>

          {/* Status Filter */}
          <div className="md:w-48">
            <select
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              value={statusFilter}
              aria-label="فیلتر وضعیت سفارش"
              onChange={(e) => { setStatusFilter(e.target.value); setPagination(prev => ({ ...prev, page: 1 })) }}
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="pending">در انتظار</option>
              <option value="paid">پرداخت شده</option>
              <option value="refunded">مرجوع شده</option>
              <option value="processing">در حال پردازش</option>
              <option value="shipped">ارسال شده</option>
              <option value="delivered">تحویل شده</option>
              <option value="cancelled">لغو شده</option>
            </select>
          </div>

          <button onClick={fetchOrders} className="btn-primary flex items-center gap-2">
            <Filter className="w-4 h-4" />
            به‌روزرسانی
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="dashboard-card">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-right py-3 px-4 font-semibold text-gray-700">شماره سفارش</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">مشتری</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">مبلغ</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">وضعیت</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">پرداخت</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">تاریخ</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <button
                      onClick={() => navigate(`/orders/${order.id}`)}
                      className="flex items-center gap-2 text-primary-600 hover:text-primary-700 font-medium transition-colors"
                    >
                      <Package className="w-4 h-4 text-gray-400" />
                      <span className="hover:underline">{order.order_number}</span>
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <div>
                      <p className="font-medium text-gray-900">{order.customer_name}</p>
                      <p className="text-sm text-gray-500">{order.customer_mobile}</p>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold">{order.total?.toLocaleString('fa')} تومان</span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`وضعیت سفارش ${order.order_number}`}
                        disabled={!nextStatus[order.status]}
                        value={order.status}
                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border-0 ${statusColors[order.status]}`}
                      >
                        <option value={order.status}>{statusLabels[order.status]}</option>
                        {nextStatus[order.status] && <option value={nextStatus[order.status]}>{statusLabels[nextStatus[order.status]]}</option>}
                      </select>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${paymentStatusColors[order.payment_status]}`}>
                      {paymentLabels[order.payment_status]}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span className="text-sm">{new Date(order.created_at).toLocaleDateString('fa')}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => navigate(`/orders/${order.id}`)}
                        className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button aria-label="ویرایش سفارش" onClick={() => navigate(`/orders/${order.id}`)} className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                        <Edit className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={pagination.page} pageSize={pagination.pageSize} total={pagination.total} onChange={page => setPagination(prev => ({ ...prev, page }))} />
      </div>
    </div>
  )
}

export default OrdersList
