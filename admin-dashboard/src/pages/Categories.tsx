import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiClient } from '../utils/api'

type Category = { id: number; name: string; slug: string; description: string; parent: { id: number; name: string } | null; icon: string | null; order: number; is_active: boolean; products_count: number }
const empty = { name: '', slug: '', description: '', parent_id: '', order: 0, is_active: true }

export default function Categories() {
  const [items, setItems] = useState<Category[]>([])
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Category | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)
  const [artwork, setArtwork] = useState<File | null>(null)
  const [removeArtwork, setRemoveArtwork] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => {
    let page = 1, all: Category[] = []
    while (true) {
      const { data } = await apiClient.get('/admin/categories/', { params: { page } })
      all = [...all, ...(data.results || data)]
      if (!data.next) break
      page += 1
    }
    setItems(all)
  }
  useEffect(() => { load().catch(() => setError('بارگذاری دسته‌بندی‌ها انجام نشد.')) }, [])
  const edit = (category: Category | null) => {
    setEditing(category); setForm(category ? { name: category.name, slug: category.slug, description: category.description,
      parent_id: String(category.parent?.id || ''), order: category.order, is_active: category.is_active } : empty)
    setArtwork(null); setRemoveArtwork(false); setError(''); setOpen(true)
  }
  // A descendant cannot become the parent of its ancestor.
  const descendants = new Set<number>()
  if (editing) {
    descendants.add(editing.id)
    let changed = true
    while (changed) { changed = false; items.forEach(item => { if (item.parent && descendants.has(item.parent.id) && !descendants.has(item.id)) { descendants.add(item.id); changed = true } }) }
  }
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const values = { ...form, parent_id: form.parent_id ? Number(form.parent_id) : null }
      const data: any = artwork ? new FormData() : { ...values, ...(removeArtwork ? { icon: null } : {}) }
      if (artwork) { Object.entries(values).forEach(([key, value]) => { if (key !== 'slug' || value) data.append(key, value === null ? '' : String(value)) }); data.append('icon', artwork) }
      else if (!data.slug) delete data.slug
      if (editing) await apiClient.patch(`/admin/categories/${editing.id}/`, data)
      else await apiClient.post('/admin/categories/', data)
      setOpen(false); await load()
    } catch (e: any) { setError(e.response?.data ? `ذخیره انجام نشد: ${JSON.stringify(e.response.data)}` : 'ذخیره انجام نشد.') }
    finally { setBusy(false) }
  }
  const remove = async (item: Category) => {
    if (!confirm(`دسته‌بندی «${item.name}» حذف شود؟`)) return
    setError(''); setBusy(true)
    try { await apiClient.delete(`/admin/categories/${item.id}/`); await load() }
    catch (e: any) { setError(e.response?.status === 409 ? 'این دسته یا زیرمجموعه آن در محصول استفاده شده است. آن را غیرفعال کنید.' : 'حذف انجام نشد.') }
    finally { setBusy(false) }
  }
  const filtered = items.filter(item => `${item.name} ${item.slug} ${item.description}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="space-y-6 p-6">
    <div className="flex items-center justify-between"><h1 className="text-3xl font-bold">مدیریت دسته‌بندی‌ها</h1><button className="btn-primary" onClick={() => edit(null)}>افزودن دسته‌بندی جدید</button></div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <label className="block dashboard-card">جستجو در همه دسته‌بندی‌ها<input className="mt-2 block w-full rounded-lg border p-3" placeholder="جستجو در دسته‌بندی‌ها..." value={search} onChange={e => setSearch(e.target.value)} /></label>
    <p className="text-sm text-gray-600">{items.length} دسته‌بندی · {items.filter(item => item.is_active).length} فعال</p>
    <div className="dashboard-card overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b"><th className="p-3 text-right">دسته‌بندی</th><th>والد</th><th>ترتیب</th><th>محصولات</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>
      {filtered.map(item => <tr key={item.id} className="border-b"><td className="flex items-center gap-3 p-3">{item.icon && <img src={item.icon} alt={item.name} className="h-12 w-12 rounded object-cover" />}<div><Link to={`/products?category=${item.id}`} className="font-semibold">{item.name}</Link><p className="text-gray-500">{item.slug}</p><p>{item.description}</p></div></td><td className="text-center">{item.parent?.name || 'دسته اصلی'}</td><td className="text-center">{item.order}</td><td className="text-center">{item.products_count}</td><td className="text-center">{item.is_active ? 'فعال' : 'غیرفعال'}</td><td><div className="flex justify-center gap-3"><button aria-label={`ویرایش دسته ${item.name}`} onClick={() => edit(item)} className="text-blue-700">ویرایش</button><button disabled={busy} onClick={() => void remove(item)} className="text-red-700">حذف</button></div></td></tr>)}
    </tbody></table>{!filtered.length && <p className="p-6 text-center">دسته‌بندی یافت نشد.</p>}</div>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form onSubmit={save} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-xl bg-white p-6">
      <h2 className="text-xl font-bold">{editing ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'}</h2>
      <label className="block">نام دسته‌بندی<input required maxLength={100} className="block w-full rounded-lg border p-2" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block">نشانی دسته<input aria-label="نشانی دسته" maxLength={50} className="block w-full rounded-lg border p-2" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} placeholder="در صورت خالی بودن از نام ساخته می‌شود" /></label>
      <label className="block">توضیحات<textarea className="block w-full rounded-lg border p-2" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      <label className="block">دسته‌بندی والد<select aria-label="دسته‌بندی والد" className="block w-full rounded-lg border p-2" value={form.parent_id} onChange={e => setForm({ ...form, parent_id: e.target.value })}><option value="">دسته اصلی</option>{items.filter(item => !descendants.has(item.id)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="block">ترتیب دسته<input aria-label="ترتیب دسته" type="number" required className="block w-full rounded-lg border p-2" value={form.order} onChange={e => setForm({ ...form, order: Number(e.target.value) })} /></label>
      {editing?.icon && <img src={editing.icon} alt={editing.name} className="h-24 rounded" />}
      <label className="block">تصویر دسته<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => { setArtwork(e.target.files?.[0] || null); setRemoveArtwork(false) }} className="block" /></label>
      {editing?.icon && <label className="flex gap-2"><input type="checkbox" checked={removeArtwork} onChange={e => { setRemoveArtwork(e.target.checked); setArtwork(null) }} />حذف تصویر فعلی</label>}
      <label className="flex gap-2"><input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />دسته‌بندی فعال باشد</label>
      <div className="flex gap-3"><button disabled={busy} className="btn-primary">{editing ? 'ذخیره تغییرات' : 'افزودن دسته‌بندی'}</button><button type="button" onClick={() => setOpen(false)} className="btn-secondary">انصراف</button></div>
    </form></div>}
  </div>
}
