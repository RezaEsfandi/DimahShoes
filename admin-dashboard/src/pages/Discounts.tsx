import React, { useEffect, useState } from 'react'
import { apiUtils } from '../utils/api'
import Pagination from '../components/Pagination'

function localDateTime(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

const emptyForm: any = {
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: 10,
  min_purchase_amount: 0,
  max_discount_amount: '',
  usage_limit: '',
  usage_limit_per_user: 1,
  valid_from: '',
  valid_until: '',
  is_active: true,
}

const Discounts: React.FC = () => {
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [items, setItems] = useState<any[]>([])
  const [form, setForm] = useState<any>(emptyForm)
  const [editing, setEditing] = useState<any | null>(null)

  const load = async () => {
    try {
    const result = await apiUtils.coupons.list({ page, page_size: 20 })
    setItems(result.data || [])
    setTotal(result.total)
    if (!result.data.length && page > 1) setPage(page - 1)
    } catch { setError('دریافت تخفیف‌ها انجام نشد.') }
  }

  useEffect(() => { load() }, [page])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
    const payload = {
      ...form,
      code: String(form.code).toUpperCase(),
      max_discount_amount: form.max_discount_amount === '' ? null : Number(form.max_discount_amount),
      usage_limit: form.usage_limit === '' ? null : Number(form.usage_limit),
      valid_from: new Date(form.valid_from).toISOString(),
      valid_until: new Date(form.valid_until).toISOString(),
    }
    if (editing) await apiUtils.coupons.update(editing.id, payload)
    else await apiUtils.coupons.create(payload)
    setEditing(null)
    setForm({ ...emptyForm })
    await load()
    } catch { setError('ذخیره تخفیف انجام نشد؛ کد، مبلغ و بازه زمانی را بررسی کنید.') }
  }

  const edit = (coupon: any) => {
    setEditing(coupon)
    setForm({
      ...coupon,
      valid_from: coupon.valid_from ? localDateTime(coupon.valid_from) : '',
      valid_until: coupon.valid_until ? localDateTime(coupon.valid_until) : '',
      max_discount_amount: coupon.max_discount_amount ?? '',
      usage_limit: coupon.usage_limit ?? '',
    })
  }

  return (
    <div className="p-6 space-y-6">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div>
        <h1 className="text-3xl font-bold">مدیریت تخفیف‌ها</h1>
        <p className="text-gray-600 mt-1">کدهای تخفیف و محدودیت مصرف</p>
      </div>

      <form onSubmit={save} className="dashboard-card grid md:grid-cols-3 gap-4">
        <input className="border rounded-lg px-3 py-2" placeholder="کد تخفیف" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        <select className="border rounded-lg px-3 py-2" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })}>
          <option value="percentage">درصدی</option>
          <option value="fixed">مبلغ ثابت</option>
        </select>
        <input type="number" className="border rounded-lg px-3 py-2" placeholder="مقدار تخفیف" required value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })} />
        <input type="number" className="border rounded-lg px-3 py-2" placeholder="حداقل خرید" value={form.min_purchase_amount} onChange={(e) => setForm({ ...form, min_purchase_amount: Number(e.target.value) })} />
        <input type="number" className="border rounded-lg px-3 py-2" placeholder="حداکثر تخفیف" value={form.max_discount_amount} onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })} />
        <input type="number" className="border rounded-lg px-3 py-2" placeholder="سقف مصرف کل" value={form.usage_limit} onChange={(e) => setForm({ ...form, usage_limit: e.target.value })} />
        <input type="number" className="border rounded-lg px-3 py-2" placeholder="سقف هر کاربر" value={form.usage_limit_per_user} onChange={(e) => setForm({ ...form, usage_limit_per_user: Number(e.target.value) })} />
        <input type="datetime-local" className="border rounded-lg px-3 py-2" required value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} />
        <input type="datetime-local" className="border rounded-lg px-3 py-2" required value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
        <input className="border rounded-lg px-3 py-2 md:col-span-2" placeholder="توضیحات" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="flex items-center gap-3">
          <label><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> فعال</label>
          <button className="btn-primary">{editing ? 'ذخیره' : 'افزودن'}</button>
          {editing && <button type="button" onClick={() => { setEditing(null); setForm({ ...emptyForm }) }}>لغو</button>}
        </div>
      </form>

      <div className="dashboard-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b"><th className="p-3 text-right">کد</th><th>نوع</th><th>مصرف</th><th>اعتبار</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b">
                <td className="p-3 font-mono">{item.code}</td>
                <td className="text-center">
                  {item.discount_type === 'percentage'
                    ? String(item.discount_value) + '٪'
                    : Number(item.discount_value).toLocaleString('fa-IR') + ' تومان'}
                </td>
                <td className="text-center">{item.usage_count}{item.usage_limit ? ' / ' + item.usage_limit : ''}</td>
                <td className="text-center">{new Date(item.valid_until).toLocaleDateString('fa-IR')}</td>
                <td className="text-center">{item.is_active ? 'فعال' : 'غیرفعال'}</td>
                <td className="text-center space-x-2 space-x-reverse">
                  <button className="text-blue-600" onClick={() => edit(item)}>ویرایش</button>
                  <button className="text-red-600" onClick={async () => { if (confirm('حذف کد؟')) { try { await apiUtils.coupons.delete(item.id); await load() } catch { setError('حذف کد تخفیف انجام نشد.') } } }}>حذف</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={page} total={total} onChange={setPage} />
      </div>
    </div>
  )
}

export default Discounts
