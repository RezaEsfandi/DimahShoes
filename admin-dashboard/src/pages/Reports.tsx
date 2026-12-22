import React, { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { apiUtils } from '../utils/api'
import Pagination from '../components/Pagination'

const Reports: React.FC = () => {
  const location = useLocation()
  const type = useMemo(() => location.pathname.split('/').pop() || 'sales', [location.pathname])
  const [sales, setSales] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => { setPage(1) }, [type])

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        if (type === 'sales') {
          const chart = await apiUtils.dashboard.getSalesChart(30)
          setSales(chart || [])
        } else if (type === 'products') {
          const result = await apiUtils.products.list({ ordering: '-sales_count', page_size: 20, page })
          setProducts(result.data || [])
          setTotal(result.total)
        } else {
          const result = await apiUtils.customers.list({ ordering: '-created_at', page_size: 20, page })
          setCustomers(result.data || [])
          setTotal(result.total)
        }
      } catch { setError('دریافت گزارش انجام نشد.') } finally {
        setLoading(false)
      }
    }
    load()
  }, [type, page])

  const title = type === 'products' ? 'گزارش محصولات' : type === 'customers' ? 'گزارش مشتریان' : 'گزارش فروش'

  return (
    <div className="p-6 space-y-6">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-gray-600 mt-1">داده‌های واقعی ثبت‌شده در فروشگاه</p>
      </div>

      <div className="dashboard-card overflow-x-auto">
        {loading ? (
          <p>در حال بارگذاری...</p>
        ) : type === 'sales' ? (
          <table className="w-full text-sm">
            <thead><tr className="border-b"><th className="p-3 text-right">تاریخ</th><th>فروش</th></tr></thead>
            <tbody>
              {sales.map((row) => (
                <tr key={row.date} className="border-b">
                  <td className="p-3">{new Date(row.date).toLocaleDateString('fa-IR')}</td>
                  <td className="text-center">{Number(row.sales || 0).toLocaleString('fa-IR')} تومان</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : type === 'products' ? (
          <table className="w-full text-sm">
            <thead><tr className="border-b"><th className="p-3 text-right">محصول</th><th>فروش</th><th>موجودی</th><th>بازدید</th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id} className="border-b">
                  <td className="p-3">{product.name}</td>
                  <td className="text-center">{product.sales_count || 0}</td>
                  <td className="text-center">{product.total_stock || 0}</td>
                  <td className="text-center">{product.views_count || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b"><th className="p-3 text-right">مشتری</th><th>موبایل</th><th>سفارش</th><th>خرید موفق</th></tr></thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id} className="border-b">
                  <td className="p-3">{customer.full_name || 'بدون نام'}</td>
                  <td className="text-center" dir="ltr">{customer.mobile}</td>
                  <td className="text-center">{customer.orders_count || 0}</td>
                  <td className="text-center">{Number(customer.total_spent || 0).toLocaleString('fa-IR')} تومان</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {type !== 'sales' && <Pagination page={page} total={total} onChange={setPage} />}
      </div>
    </div>
  )
}

export default Reports
