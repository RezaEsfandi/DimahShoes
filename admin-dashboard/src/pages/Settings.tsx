import React, { useEffect, useState } from 'react'
import { apiUtils } from '../utils/api'

const Settings: React.FC = () => {
  const [shipping, setShipping] = useState<any[]>([])
  const [settings, setSettings] = useState<any[]>([])
  const [editingShipping, setEditingShipping] = useState<number | null>(null)
  const [editingSetting, setEditingSetting] = useState<number | null>(null)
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
  const [settingForm, setSettingForm] = useState({ key: '', value: '' })

  const load = async () => {
    const [shippingResult, settingResult] = await Promise.all([
      apiUtils.getAll('admin/shipping-methods'),
      apiUtils.getAll('auth/admin/settings'),
    ])
    setShipping(shippingResult)
    setSettings(settingResult)
  }

  useEffect(() => { load().catch(() => setError('دریافت تنظیمات انجام نشد.')) }, [])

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

  const addSetting = async (e: React.FormEvent) => {
    e.preventDefault()
    let value: any = settingForm.value
    try {
      value = JSON.parse(settingForm.value)
    } catch {
      value = settingForm.value
    }
    try {
    if (editingSetting) await apiUtils.settings.update(editingSetting, { key: settingForm.key, value })
    else await apiUtils.settings.create({ key: settingForm.key, value })
    setEditingSetting(null)
    setSettingForm({ key: '', value: '' })
    await load()
    } catch { setError('ذخیره تنظیم انجام نشد؛ کلید تکراری یا مقدار نامعتبر را بررسی کنید.') }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">تنظیمات</h1>
        <p className="text-gray-600 mt-1">روش‌های ارسال و تنظیمات عمومی سایت</p>
      </div>

      <div className="dashboard-card">
        {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
        <h2 className="text-xl font-bold mb-4">روش‌های ارسال</h2>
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

      <div className="dashboard-card">
        <h2 className="text-xl font-bold mb-4">تنظیمات عمومی</h2>
        <form onSubmit={addSetting} className="grid md:grid-cols-3 gap-3 mb-6">
          <input required className="border rounded-lg px-3 py-2" placeholder="کلید تنظیم"
            value={settingForm.key}
            onChange={(e) => setSettingForm({ ...settingForm, key: e.target.value })} />
          <input required className="border rounded-lg px-3 py-2" placeholder="مقدار یا JSON"
            value={settingForm.value}
            onChange={(e) => setSettingForm({ ...settingForm, value: e.target.value })} />
          <button className="btn-primary">{editingSetting ? 'ذخیره تنظیم' : 'افزودن تنظیم'}</button>
          {editingSetting && <button type="button" onClick={() => { setEditingSetting(null); setSettingForm({ key: '', value: '' }) }}>انصراف</button>}
        </form>

        <div className="space-y-2">
          {settings.map((setting) => (
            <div key={setting.id} className="border rounded-lg p-3 flex justify-between gap-4">
              <div>
                <div className="font-semibold">{setting.key}</div>
                <div className="text-sm text-gray-600 break-all">{JSON.stringify(setting.value)}</div>
              </div>
              <div className="flex gap-3"><button className="text-blue-700" onClick={() => { setEditingSetting(setting.id); setSettingForm({ key: setting.key, value: JSON.stringify(setting.value) }) }}>ویرایش</button><button className="text-red-600" onClick={async () => { if (!confirm('تنظیم حذف شود؟')) return; try { await apiUtils.settings.delete(setting.id); await load() } catch { setError('حذف تنظیم انجام نشد.') } }}>حذف</button></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Settings
