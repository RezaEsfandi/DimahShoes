import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Package,
  User,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Clock,
  CheckCircle,
  XCircle,
  Truck,
  Printer,
  MessageSquare,
  Edit2,
  Save,
  X,
} from 'lucide-react'
import { apiClient, apiUtils } from '../utils/api'

interface OrderItem {
  id: number
  product_id: number
  product_name: string
  size_name: string
  color_name: string
  sku: string
  price: number
  quantity: number
  product_image?: string
}

interface OrderDetails {
  id: number
  order_number: string
  customer_name: string
  customer_mobile: string
  customer_email?: string
  status: 'pending' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled'
  payment_method: { gateway: string; reference: string } | null
  shipping_full_name: string
  shipping_mobile: string
  shipping_province: string
  shipping_city: string
  shipping_address: string
  shipping_postal_code: string
  subtotal: number
  shipping_cost: number
  tax: number
  discount: number
  total: number
  tracking_code?: string
  notes?: string
  items: OrderItem[]
  created_at: string
  updated_at: string
  paid_at?: string
  delivered_at?: string
}

const statusColors = {
  paid: 'bg-green-100 text-green-800',
  refunded: 'bg-gray-100 text-gray-800',
  pending: 'bg-yellow-100 text-yellow-800',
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

const statusLabels = {
  paid: 'پرداخت‌شده',
  refunded: 'بازگشت وجه',
  pending: 'در انتظار',
  processing: 'در حال پردازش',
  shipped: 'ارسال شده',
  delivered: 'تحویل شده',
  cancelled: 'لغو شده',
}

const smsNote = (result?: string) => ({ sent: 'پیامکش برای مشتری رفت.', simulated: 'پیامک مشتری در حالت آزمایشی ساخته شد و واقعاً نرفت.', failed: 'پیامک مشتری نرفت؛ تنظیمات پیامک را بررسی کنید.' } as Record<string, string>)[result ?? ''] ?? ''
const gatewayNames: Record<string, string> = { zarinpal: 'زرین‌پال', demo: 'درگاه آزمایشی', snapppay: 'اسنپ‌پی', digipay: 'دیجی‌پی', torobpay: 'ترب‌پی' }
const paymentLabels = {
  cancelled: 'لغو شده',
  pending: 'در انتظار پرداخت',
  paid: 'پرداخت شده',
  failed: 'پرداخت ناموفق',
  refunded: 'بازگشت وجه',
}

const OrderDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [order, setOrder] = useState<OrderDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [editedStatus, setEditedStatus] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [trackingCode, setTrackingCode] = useState('')
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState('')
  const nextStatus: Record<string, string> = { pending: 'cancelled', paid: 'processing', processing: 'shipped', shipped: 'delivered' }

  useEffect(() => {
    fetchOrderDetails()
  }, [id])

  const fetchOrderDetails = async () => {
    if (!id) return
    setIsLoading(true)
    try {
      const data = await apiUtils.orders.get(parseInt(id))
      setOrder(data as OrderDetails)
      setTrackingCode((data as OrderDetails).tracking_code || '')
      setNotes((data as OrderDetails).notes || '')
      setEditedStatus((data as OrderDetails).status)
    } catch (err) {
      setError('خطا در بارگذاری جزئیات سفارش')
      console.error('Error fetching order:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleStatusUpdate = async () => {
    if (!order) return
    if (editedStatus === 'cancelled' && !confirm('سفارش پرداخت‌نشده لغو و موجودی رزروشده آزاد شود؟')) return
    try {
      const { customer_notified } = await apiUtils.orders.updateStatus(order.id, editedStatus)
      await fetchOrderDetails()
      setIsEditing(false)
      setSaved(`وضعیت ذخیره شد. ${smsNote(customer_notified)}`)
    } catch (err) {
      setError('خطا در به‌روز‌رسانی وضعیت سفارش')
      console.error('Error updating status:', err)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="w-5 h-5" />
      case 'processing':
        return <Package className="w-5 h-5" />
      case 'shipped':
        return <Truck className="w-5 h-5" />
      case 'delivered':
        return <CheckCircle className="w-5 h-5" />
      case 'cancelled':
        return <XCircle className="w-5 h-5" />
      default:
        return <Clock className="w-5 h-5" />
    }
  }

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-lg"></div>
          ))}
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="p-6">
        <div className="text-center">
          <p className="text-gray-600">سفارش یافت نشد</p>
          <button
            onClick={() => navigate('/orders')}
            className="mt-4 btn-primary"
          >
            بازگشت به لیست سفارش‌ها
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate('/orders')}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-6 h-6 text-gray-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">جزئیات سفارش</h1>
          <p className="text-gray-600 mt-1">سفارش #{order.order_number}</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
          {error}
        </div>
      )}

      {/* Status Section */}
      <div className="dashboard-card mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Clock className="w-5 h-5" />
              وضعیت سفارش
            </h3>
            <div className="flex flex-wrap items-center gap-4">
              {!isEditing ? (
                <>
                  <div
                    className={`flex items-center gap-2 px-4 py-2 rounded-full ${
                      statusColors[order.status as keyof typeof statusColors]
                    }`}
                  >
                    {getStatusIcon(order.status)}
                    {statusLabels[order.status as keyof typeof statusLabels]}
                  </div>
                  <div
                    className={`flex items-center gap-2 px-4 py-2 rounded-full ${
                      paymentStatusColors[
                        order.payment_status as keyof typeof paymentStatusColors
                      ]
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    {paymentLabels[order.payment_status as keyof typeof paymentLabels]}
                  </div>
                  {order.payment_method && <span className="text-sm text-gray-600">با {gatewayNames[order.payment_method.gateway] ?? order.payment_method.gateway}، کد پیگیری <b dir="ltr" className="select-all">{order.payment_method.reference}</b></span>}
                </>
              ) : (
                <select
                  value={editedStatus}
                  onChange={(e) => setEditedStatus(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value={order.status}>{statusLabels[order.status]}</option>
                  {nextStatus[order.status] && <option value={nextStatus[order.status]}>{statusLabels[nextStatus[order.status] as keyof typeof statusLabels]}</option>}
                </select>
              )}
            </div>
          </div>
          {!isEditing ? (
            <button
              onClick={() => setIsEditing(true)}
              disabled={!nextStatus[order.status]}
              className="btn-secondary flex items-center gap-2"
            >
              <Edit2 className="w-4 h-4" />
              ویرایش
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={handleStatusUpdate}
                disabled={editedStatus === order.status}
                className="btn-primary flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                ذخیره
              </button>
              <button
                onClick={() => {
                  setIsEditing(false)
                  setEditedStatus(order.status)
                }}
                className="btn-secondary flex items-center gap-2"
              >
                <X className="w-4 h-4" />
                انصراف
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Customer Info */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <User className="w-5 h-5" />
            اطلاعات مشتری
          </h3>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-500">نام</p>
              <p className="font-medium text-gray-900">{order.customer_name}</p>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">شماره تماس</p>
                <p className="font-medium text-gray-900">{order.customer_mobile}</p>
              </div>
            </div>
            {order.customer_email && (
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-gray-400" />
                <div>
                  <p className="text-sm text-gray-500">ایمیل</p>
                  <p className="font-medium text-gray-900">{order.customer_email}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Shipping Info */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            آدرس تحویل
          </h3>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-500">نام گیرنده</p>
              <p className="font-medium text-gray-900">
                {order.shipping_full_name}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">شماره تماس</p>
              <p className="font-medium text-gray-900">{order.shipping_mobile}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">استان، شهر</p>
              <p className="font-medium text-gray-900">
                {order.shipping_province}, {order.shipping_city}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">آدرس</p>
              <p className="font-medium text-gray-900">{order.shipping_address}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">کد پستی</p>
              <p className="font-medium text-gray-900">
                {order.shipping_postal_code}
              </p>
            </div>
          </div>
        </div>

        {/* Order Info */}
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Package className="w-5 h-5" />
            اطلاعات سفارش
          </h3>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-500">شماره سفارش</p>
              <p className="font-medium text-gray-900">{order.order_number}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">تاریخ سفارش</p>
              <p className="font-medium text-gray-900">
                {new Date(order.created_at).toLocaleDateString('fa')}
              </p>
            </div>
            {order.tracking_code && (
              <div>
                <p className="text-sm text-gray-500">کد رهگیری</p>
                <p className="font-medium text-gray-900 text-sm break-all">
                  {order.tracking_code}
                </p>
              </div>
            )}
            {order.delivered_at && (
              <div>
                <p className="text-sm text-gray-500">تاریخ تحویل</p>
                <p className="font-medium text-gray-900">
                  {new Date(order.delivered_at).toLocaleDateString('fa')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Order Items */}
      <div className="dashboard-card mb-6">
        <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Package className="w-5 h-5" />
          محصولات سفارش
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-right py-3 px-4 font-semibold text-gray-700">
                  محصول
                </th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">
                  SKU
                </th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">
                  سایز/رنگ
                </th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">
                  قیمت
                </th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">
                  تعداد
                </th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">
                  جمع
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      {item.product_image && (
                        <img
                          src={item.product_image}
                          alt={item.product_name}
                          className="w-12 h-12 rounded-lg object-cover"
                        />
                      )}
                      <button
                        onClick={() => navigate(`/products/${item.product_id}`)}
                        className="font-medium text-primary-600 hover:text-primary-700 hover:underline transition-colors text-right"
                      >
                        {item.product_name}
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-600">{item.sku}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-sm text-gray-600">
                      {item.size_name} - {item.color_name}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-medium">
                      {item.price.toLocaleString('fa')}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-medium">{item.quantity}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold">
                      {(item.price * item.quantity).toLocaleString('fa')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4">توضیحات سفارش</h3>
          <p className="text-gray-700 whitespace-pre-wrap">
            {order.notes || 'هیچ توضیحی اضافه نشده است'}
          </p>
          <form className="mt-3 space-y-2" onSubmit={async e => { e.preventDefault(); try { await apiUtils.orders.update(order.id, { notes }); setOrder({ ...order, notes }); alert('یادداشت سفارش ذخیره شد') } catch { setError('ذخیره یادداشت سفارش انجام نشد') } }}>
            <label className="block">یادداشت سفارش<textarea aria-label="یادداشت سفارش" value={notes} onChange={e => setNotes(e.target.value)} className="block w-full rounded-lg border p-2" /></label>
            <button className="btn-primary">ذخیره یادداشت سفارش</button>
          </form>
        </div>

        <div className="dashboard-card">
          <h3 className="font-semibold text-gray-900 mb-4">خلاصه مالی</h3>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">جمع کالاها:</span>
              <span className="font-medium">
                {order.subtotal.toLocaleString('fa')} تومان
              </span>
            </div>
            {order.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">مالیات:</span>
                <span className="font-medium">
                  {order.tax.toLocaleString('fa')} تومان
                </span>
              </div>
            )}
            {order.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">تخفیف:</span>
                <span className="font-medium text-red-600">
                  -{order.discount.toLocaleString('fa')} تومان
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-600">هزینه ارسال:</span>
              <span className="font-medium">
                {order.shipping_cost.toLocaleString('fa')} تومان
              </span>
            </div>
            <div className="border-t pt-2 flex justify-between">
              <span className="font-semibold">مبلغ نهایی:</span>
              <span className="font-bold text-lg text-primary-600">
                {order.total.toLocaleString('fa')} تومان
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <form className="dashboard-card mb-6 flex flex-wrap items-end gap-3" onSubmit={async e => { e.preventDefault(); try { const { customer_notified } = await apiUtils.orders.update(order.id, { tracking_code: trackingCode }) as { customer_notified?: string }; setOrder({ ...order, tracking_code: trackingCode }); setSaved(`کد رهگیری ذخیره شد. ${smsNote(customer_notified)}`) } catch { setError('ذخیره کد رهگیری انجام نشد') } }}><label className="space-y-2"><span className="block font-bold">کد رهگیری ارسال</span><input aria-label="کد رهگیری ارسال" value={trackingCode} onChange={e => setTrackingCode(e.target.value)} className="rounded-lg border p-2" /></label><button className="btn-primary">ذخیره کد رهگیری</button>
        <p className="w-full text-sm text-gray-600">اول کد را ذخیره کنید، بعد وضعیت را «ارسال شده» کنید تا مشتری هر دو را در یک پیامک بگیرد. اگر سفارش قبلاً ارسال شده، با ذخیرهٔ کد پیامکش می‌رود.</p></form>
      {saved && <p role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-lg bg-gray-900 px-5 py-3 text-white shadow-lg print:hidden">{saved}<button type="button" aria-label="بستن پیام" onClick={() => setSaved('')}><X className="h-4 w-4" /></button></p>}
      <div className="flex gap-3">
        <button onClick={() => window.print()} className="btn-primary flex items-center gap-2">
          <Printer className="w-4 h-4" />
          چاپ فاکتور
        </button>
        <button onClick={async () => { try { const { data } = await apiClient.post(`/admin/orders/${order.id}/notify_customer/`); alert(data.simulated ? 'پیامک نمایشی در لاگ ثبت شد؛ پیام واقعی ارسال نشده است.' : 'پیامک ارسال شد') } catch { setError('ارسال پیامک انجام نشد؛ تنظیمات سرویس را بررسی کنید.') } }} className="btn-secondary flex items-center gap-2">
          <MessageSquare className="w-4 h-4" />
          ارسال پیامک به مشتری
        </button>
        <button
          onClick={() => navigate('/orders')}
          className="btn-secondary mr-auto"
        >
          بازگشت
        </button>
      </div>
    </div>
  )
}

export default OrderDetail
