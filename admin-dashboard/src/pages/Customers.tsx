import React, { useEffect, useState } from 'react'
import { apiUtils } from '../utils/api'
import Pagination from '../components/Pagination'

const Customers: React.FC = () => {
  const [customers, setCustomers] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [editing, setEditing] = useState<any>(null)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const result = await apiUtils.customers.list({ search, page, page_size: 20 })
      setCustomers(result.data || [])
      setTotal(result.total)
    } catch {
      setError('دریافت مشتریان انجام نشد.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(load, 250)
    return () => clearTimeout(timer)
  }, [search, page])

  const toggle = async (customer: any) => {
    try {
      await apiUtils.customers.update(customer.id, { is_active: !customer.is_active })
      await load()
    } catch { setError('تغییر وضعیت مشتری انجام نشد.') }
  }

  return (
    <div className="p-6 space-y-6">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {editing && <form className="dashboard-card flex flex-wrap gap-3" onSubmit={async e => {
        e.preventDefault(); setError('')
        try { await apiUtils.customers.update(editing.id, { full_name: editing.full_name, email: editing.email }); setEditing(null); await load() }
        catch { setError('ذخیره اطلاعات مشتری انجام نشد؛ ایمیل را بررسی کنید.') }
      }}>
        <label>نام کامل مشتری<input className="border rounded-lg p-2 block" value={editing.full_name} onChange={e => setEditing({ ...editing, full_name: e.target.value })} /></label>
        <label>ایمیل مشتری<input type="email" className="border rounded-lg p-2 block" value={editing.email} onChange={e => setEditing({ ...editing, email: e.target.value })} /></label>
        <button className="btn-primary">ذخیره اطلاعات مشتری</button>
        <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>انصراف</button>
      </form>}
      <div>
        <h1 className="text-3xl font-bold">مدیریت مشتریان</h1>
        <p className="text-gray-600 mt-1">مشاهده مشتریان، سفارش‌ها و وضعیت حساب</p>
      </div>

      <div className="dashboard-card">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          placeholder="جستجو با نام، موبایل یا ایمیل"
          className="w-full max-w-xl border rounded-lg px-4 py-2"
        />
      </div>

      <div className="dashboard-card overflow-x-auto">
        {loading ? <p>در حال بارگذاری...</p> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-3 text-right">مشتری</th>
                <th>موبایل</th>
                <th>سفارش</th>
                <th>خرید موفق</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id} className="border-b">
                  <td className="p-3">
                    <div className="font-medium">{customer.full_name || 'بدون نام'}</div>
                    <div className="text-gray-500">{customer.email || '-'}</div>
                  </td>
                  <td className="text-center" dir="ltr">{customer.mobile}</td>
                  <td className="text-center">{customer.orders_count}</td>
                  <td className="text-center">{Number(customer.total_spent || 0).toLocaleString('fa-IR')} تومان</td>
                  <td className="text-center">{customer.is_active ? 'فعال' : 'مسدود'}</td>
                  <td className="text-center">
                    <button className="text-blue-700 ml-3" onClick={() => setEditing({ id: customer.id, full_name: customer.full_name || '', email: customer.email || '' })}>ویرایش اطلاعات مشتری</button>
                    <button
                      onClick={() => toggle(customer)}
                      className={customer.is_active ? 'text-red-600' : 'text-green-600'}
                    >
                      {customer.is_active ? 'مسدود کردن' : 'فعال کردن'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} total={total} onChange={setPage} />
      </div>
    </div>
  )
}

export default Customers
