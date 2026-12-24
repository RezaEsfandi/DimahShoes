import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../utils/api'

type Option = { id: number; name: string; order: number; is_active: boolean; hex_code?: string }
const blank = { name: '', order: '' as number | '', is_active: true, hex_code: '#d4b69c' }

function OptionsEditor({ resource, label }: { resource: 'sizes' | 'colors'; label: string }) {
  const [items, setItems] = useState<Option[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [form, setForm] = useState(blank)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => {
    let page = 1, all: Option[] = []
    while (true) {
      const { data } = await apiClient.get(`/${resource}/`, { params: { page } })
      all = [...all, ...(data.results || data)]
      if (!data.next) break
      page += 1
    }
    setItems(all)
  }
  useEffect(() => { load().catch(() => setError('بارگذاری انجام نشد.')) }, [])
  const reset = () => { setEditing(null); setForm(blank) }
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const { order, ...rest } = resource === 'colors' ? form : { name: form.name, order: form.order, is_active: form.is_active }
      const payload = { ...rest, ...(order === '' ? (resource === 'colors' ? { order: items.length } : {}) : { order }) }
      if (editing) await apiClient.patch(`/${resource}/${editing}/`, payload)
      else await apiClient.post(`/${resource}/`, payload)
      reset(); await load()
    } catch { setError('ذخیره انجام نشد؛ نام و اطلاعات را بررسی کنید.') }
    finally { setBusy(false) }
  }
  const remove = async (item: Option) => {
    if (!confirm(`این ${label} حذف شود؟`)) return
    setBusy(true); setError('')
    try { await apiClient.delete(`/${resource}/${item.id}/`); if (editing === item.id) reset(); await load() }
    catch (e: any) { setError(e.response?.status === 409 ? 'این گزینه در محصول استفاده شده است؛ می‌توانید آن را غیرفعال کنید.' : 'حذف انجام نشد.') }
    finally { setBusy(false) }
  }
  return <section className="dashboard-card space-y-4"><h2 className="text-xl font-bold">{label}‌ها</h2>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <form className="flex flex-wrap items-end gap-3" onSubmit={save}>
      <label>نام {label}<input required maxLength={50} aria-label={`نام ${label}`} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="block rounded-lg border p-2" /></label>
      {resource === 'colors' && <label>کد رنگ<input aria-label="کد رنگ" type="color" value={form.hex_code} onChange={e => setForm({ ...form, hex_code: e.target.value })} className="block" /></label>}
      <label>ترتیب {label}<input type="number" placeholder="خودکار" aria-label={`ترتیب ${label}`} value={form.order} onChange={e => setForm({ ...form, order: e.target.value === '' ? '' : Number(e.target.value) })} className="block w-24 rounded-lg border p-2" /></label>
      <label className="flex gap-2"><input type="checkbox" aria-label={`${label} فعال`} checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />فعال</label>
      <button disabled={busy} className="btn-primary">{editing ? `ذخیره ${label}` : `افزودن ${label}`}</button>
      {editing && <button type="button" onClick={reset} className="btn-secondary">انصراف</button>}
    </form>
    <div className="space-y-2">{items.map(item => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
      {item.hex_code && <span className="h-5 w-5 rounded-full border" style={{ backgroundColor: item.hex_code }} />}
      <span className="font-medium">{item.name}</span><span className="text-sm text-gray-500">ترتیب {item.order} · {item.is_active === false ? 'غیرفعال' : 'فعال'}</span>
      <button disabled={busy} className="text-blue-700" aria-label={`ویرایش ${label} ${item.name}`} onClick={() => { setEditing(item.id); setForm({ ...blank, ...item }) }}>ویرایش</button>
      <button disabled={busy} className="text-red-700" aria-label={`حذف ${label} ${item.name}`} onClick={() => void remove(item)}>حذف</button>
    </div>)}</div>
  </section>
}

export default function CatalogOptions() {
  return <div className="space-y-6 p-6"><div><h1 className="text-3xl font-bold">رنگ‌ها و سایزها</h1><p className="mt-1 text-gray-600">این‌که هر دسته چه شماره‌هایی دارد، در <Link to="/categories" className="text-primary-700 underline">صفحهٔ دسته‌ها</Link> تعیین می‌شود. سایز غیرفعال همه جای فروشگاه پنهان است.</p></div><OptionsEditor resource="sizes" label="سایز" /><OptionsEditor resource="colors" label="رنگ" /></div>
}
