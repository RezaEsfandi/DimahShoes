import React, { useEffect, useState } from 'react'
import { apiUtils } from '../utils/api'

const Settings: React.FC = () => {
  const [shipping, setShipping] = useState<any[]>([])
  const [editingShipping, setEditingShipping] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [shippingForm, setShippingForm] = useState<any>({
    name: '',
    description: '',
    base_cost: 0,
    free_shipping_threshold: '',
    estimated_days_min: 1,
    estimated_days_max: 3,
    is_active: true,
    display_order: 0,
  })

  const load = async () => {
    setShipping(await apiUtils.getAll('admin/shipping-methods'))
  }

  useEffect(() => { load().catch(() => setError('روش‌های ارسال بارگذاری نشد. صفحه را تازه کنید.')) }, [])

  const addShipping = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
    const data = {
      ...shippingForm,
      free_shipping_threshold:
        shippingForm.free_shipping_threshold === ''
          ? null
          : Number(shippingForm.free_shipping_threshold),
    }
    if (editingShipping) await apiUtils.shippingMethods.update(editingShipping, data)
    else await apiUtils.shippingMethods.create(data)
    setEditingShipping(null)
    setShippingForm({
      name: '',
      description: '',
      base_cost: 0,
      free_shipping_threshold: '',
      estimated_days_min: 1,
      estimated_days_max: 3,
      is_active: true,
      display_order: 0,
    })
    await load()
    } catch { setError('ذخیره روش ارسال انجام نشد؛ هزینه و بازه روزها را بررسی کنید.') }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">روش‌های ارسال</h1>
        <p className="text-gray-600 mt-1">مشتری هنگام ثبت سفارش یکی از این‌ها را انتخاب می‌کند.</p>
      </div>

      <div className="dashboard-card">
        {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
        <form onSubmit={addShipping} className="grid md:grid-cols-4 gap-3 mb-6">
          <input required className="border rounded-lg px-3 py-2" placeholder="نام روش"
            value={shippingForm.name}
            onChange={(e) => setShippingForm({ ...shippingForm, name: e.target.value })} />
          <input aria-label="هزینه پایه ارسال" min="0" type="number" required className="border rounded-lg px-3 py-2" placeholder="هزینه پایه"
            value={shippingForm.base_cost}
            onChange={(e) => setShippingForm({ ...shippingForm, base_cost: Number(e.target.value) })} />
          <input aria-label="حداقل خرید برای ارسال رایگان" min="0" type="number" className="border rounded-lg px-3 py-2" placeholder="ارسال رایگان از مبلغ"
            value={shippingForm.free_shipping_threshold}
            onChange={(e) => setShippingForm({ ...shippingForm, free_shipping_threshold: e.target.value })} />
          <button className="btn-primary">{editingShipping ? 'ذخیره روش ارسال' : 'افزودن'}</button>
          {editingShipping && <button type="button" onClick={() => { setEditingShipping(null); setShippingForm({ name: '', description: '', base_cost: 0, free_shipping_threshold: '', estimated_days_min: 1, estimated_days_max: 3, is_active: true, display_order: 0 }) }} className="btn-secondary">انصراف از ویرایش</button>}
          <label className="flex items-center gap-2"><input type="checkbox" checked={shippingForm.is_active} onChange={e => setShippingForm({ ...shippingForm, is_active: e.target.checked })} />روش ارسال فعال</label>
          <label>ترتیب نمایش ارسال<input aria-label="ترتیب نمایش ارسال" type="number" className="border rounded-lg px-3 py-2 w-full" value={shippingForm.display_order} onChange={e => setShippingForm({ ...shippingForm, display_order: Number(e.target.value) })} /></label>
          <input className="border rounded-lg px-3 py-2 md:col-span-2" placeholder="توضیحات"
            value={shippingForm.description}
            onChange={(e) => setShippingForm({ ...shippingForm, description: e.target.value })} />
          <input type="number" min="1" className="border rounded-lg px-3 py-2" placeholder="حداقل روز"
            value={shippingForm.estimated_days_min}
            onChange={(e) => setShippingForm({ ...shippingForm, estimated_days_min: Number(e.target.value) })} />
          <input type="number" min="1" className="border rounded-lg px-3 py-2" placeholder="حداکثر روز"
            value={shippingForm.estimated_days_max}
            onChange={(e) => setShippingForm({ ...shippingForm, estimated_days_max: Number(e.target.value) })} />
        </form>

        <div className="space-y-2">
          {shipping.map((method) => (
            <div key={method.id} className="border rounded-lg p-3 flex justify-between items-center">
              <div>
                <div className="font-semibold">{method.name}</div>
                <div className="text-sm text-gray-500">
                  {Number(method.base_cost).toLocaleString('fa-IR')} تومان · {method.estimated_days_min} تا {method.estimated_days_max} روز
                </div>
              </div>
              <div className="flex gap-3"><button className="text-blue-700" onClick={() => { setEditingShipping(method.id); setShippingForm({ ...method, free_shipping_threshold: method.free_shipping_threshold ?? '' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>ویرایش</button><button className="text-red-600" onClick={async () => { if (!confirm('روش ارسال حذف شود؟')) return; try { await apiUtils.shippingMethods.delete(method.id); await load() } catch { setError('حذف روش ارسال انجام نشد.') } }}>حذف</button></div>
            </div>
          ))}
        </div>
      </div>

    </div>
  )
}

export default Settings
