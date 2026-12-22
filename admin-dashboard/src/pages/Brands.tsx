import { useEffect, useState } from 'react'
import { apiClient } from '../utils/api'

type Brand = { id: number; name: string; slug: string; description: string; is_active: boolean; logo: string | null; products_count: number }
const empty = { name: '', slug: '', description: '', is_active: true }

export default function Brands() {
  const [items, setItems] = useState<Brand[]>([])
  const [editing, setEditing] = useState<Brand | null>(null)
  const [form, setForm] = useState(empty)
  const [logo, setLogo] = useState<File | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => {
    let page = 1, all: Brand[] = []
    while (true) { const { data } = await apiClient.get('/admin/brands/', { params: { page } }); all = [...all, ...(data.results || data)]; if (!data.next) break; page += 1 }
    setItems(all)
  }
  useEffect(() => { load().catch(() => setError('بارگذاری برندها انجام نشد.')) }, [])
  const reset = () => { setEditing(null); setForm(empty); setLogo(null); setRemoveLogo(false) }
  const edit = (item: Brand) => { setEditing(item); setForm({ name: item.name, slug: item.slug, description: item.description, is_active: item.is_active }); setLogo(null); setRemoveLogo(false); setError('') }
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const data: any = logo ? new FormData() : { ...form, ...(removeLogo ? { logo: null } : {}) }
      if (logo) { Object.entries(form).forEach(([key, value]) => { if (key !== 'slug' || value) data.append(key, String(value)) }); data.append('logo', logo) }
      else if (!data.slug) delete data.slug
      if (editing) await apiClient.patch(`/admin/brands/${editing.id}/`, data)
      else await apiClient.post('/admin/brands/', data)
      reset(); await load()
    } catch (e: any) { setError(e.response?.data ? `ذخیره انجام نشد: ${JSON.stringify(e.response.data)}` : 'ذخیره انجام نشد.') }
    finally { setBusy(false) }
  }
  const remove = async (item: Brand) => {
    if (!confirm('حذف برند؟')) return
    setBusy(true); setError('')
    try { await apiClient.delete(`/admin/brands/${item.id}/`); if (editing?.id === item.id) reset(); await load() }
    catch (e: any) { setError(e.response?.status === 409 ? 'این برند در محصول استفاده شده است؛ می‌توانید آن را غیرفعال کنید.' : 'حذف انجام نشد.') }
    finally { setBusy(false) }
  }
  return <div className="space-y-6 p-6"><h1 className="text-3xl font-bold">مدیریت برندها</h1>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <form onSubmit={save} className="dashboard-card grid items-end gap-4 md:grid-cols-2">
      <label>نام برند<input required maxLength={100} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="block w-full rounded-lg border p-2" /></label>
      <label>نشانی برند<input aria-label="نشانی برند" maxLength={50} value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} className="block w-full rounded-lg border p-2" placeholder="از نام برند ساخته می‌شود" /></label>
      <label className="md:col-span-2">توضیحات برند<textarea aria-label="توضیحات برند" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="block w-full rounded-lg border p-2" /></label>
      <label>نشان برند<input key={editing?.id || 'new'} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => { setLogo(e.target.files?.[0] || null); setRemoveLogo(false) }} className="block w-full" /></label>
      {editing?.logo && <div className="flex items-center gap-4"><img src={editing.logo} alt={editing.name} className="h-16 w-16 object-contain" /><label className="flex gap-2"><input type="checkbox" checked={removeLogo} onChange={e => { setRemoveLogo(e.target.checked); setLogo(null) }} />حذف نشان فعلی</label></div>}
      <label className="flex gap-2"><input aria-label="برند فعال" type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />فعال</label>
      <div className="flex gap-3"><button disabled={busy} className="btn-primary">{editing ? 'ذخیره برند' : 'افزودن برند'}</button>{editing && <button type="button" className="btn-secondary" onClick={reset}>انصراف</button>}</div>
    </form>
    <label className="block">جستجو در همه برندها<input className="block w-full rounded-lg border p-3" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className="dashboard-card overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b"><th className="p-3 text-right">برند</th><th>محصولات</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>
      {items.filter(item => `${item.name} ${item.slug} ${item.description}`.toLowerCase().includes(search.toLowerCase())).map(item => <tr key={item.id} className="border-b"><td className="flex gap-3 p-3">{item.logo && <img src={item.logo} alt={item.name} className="h-12 w-12 object-contain" />}<div><p className="font-semibold">{item.name}</p><p>{item.slug}</p><p className="text-gray-500">{item.description}</p></div></td><td className="text-center">{item.products_count}</td><td className="text-center">{item.is_active ? 'فعال' : 'غیرفعال'}</td><td><div className="flex justify-center gap-3"><button aria-label={`ویرایش برند ${item.name}`} className="text-blue-700" onClick={() => edit(item)}>ویرایش</button><button disabled={busy} className="text-red-700" onClick={() => void remove(item)}>حذف</button></div></td></tr>)}
    </tbody></table></div>
  </div>
}
