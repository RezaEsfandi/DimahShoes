import { useEffect, useState } from 'react'
import DepartmentSizes, { type Size } from '../components/DepartmentSizes'
import RemoveCategory from '../components/RemoveCategory'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { apiClient } from '../utils/api'

export type Category = { id: number; name: string; slug: string; description: string; parent: { id: number; name: string } | null; icon: string | null; order: number; is_active: boolean; products_count: number; sizes?: number[] }
const empty = { name: '', slug: '', description: '', parent_id: '', order: 0, is_active: true, sizes: [] as number[] }
const digits = (value: number) => value.toLocaleString('fa-IR')

function reason(error: any): string {
  const data = error.response?.data
  if (data?.slug) return 'این نشانی را دستهٔ دیگری دارد. نشانی دیگری بنویسید یا خانه را خالی بگذارید.'
  if (data?.parent_id) return 'یک دسته نمی‌تواند زیرمجموعهٔ خودش باشد.'
  if (data?.icon) return 'تصویر پذیرفته نشد. فایل PNG، JPG یا WebP تا ۱۰ مگابایت بگذارید.'
  return 'انجام نشد. اتصال را بررسی کنید و دوباره امتحان کنید.'
}

export default function Categories() {
  const [items, setItems] = useState<Category[]>([])
  const [ready, setReady] = useState(false)
  const [search, setSearch] = useState('')
  const [sizes, setSizes] = useState<Size[]>([])
  const [removing, setRemoving] = useState<Category | null>(null)
  const [editing, setEditing] = useState<Category | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)
  const [artwork, setArtwork] = useState<File | null>(null)
  const [removeArtwork, setRemoveArtwork] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const readAll = async (path: string) => {
    let page = 1, all: any[] = []
    while (true) {
      const { data } = await apiClient.get(path, { params: { page } })
      all = [...all, ...(data.results || data)]
      if (!data.next) return all
      page += 1
    }
  }
  const load = async () => {
    const [categories, run] = await Promise.all([readAll('/admin/categories/'), readAll('/sizes/')])
    setItems(categories); setSizes(run.sort((a, b) => a.order - b.order)); setReady(true)
  }
  useEffect(() => { load().catch(() => setError('دسته‌ها بارگذاری نشد. صفحه را تازه کنید.')) }, [])

  const siblings = (parentId: number | null) => items.filter(item => (item.parent?.id ?? null) === parentId).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fa'))
  const total = (item: Category): number => siblings(item.id).reduce((sum, child) => sum + total(child), item.products_count)
  const show = (category: Category | null, parentId: number | null = null) => {
    setEditing(category)
    setForm(category ? { name: category.name, slug: category.slug, description: category.description, parent_id: String(category.parent?.id || ''), order: category.order, is_active: category.is_active, sizes: category.sizes || [] }
      : { ...empty, parent_id: String(parentId ?? ''), order: Math.max(-1, ...siblings(parentId).map(item => item.order)) + 1 })
    setArtwork(null); setRemoveArtwork(false); setFormError(''); setOpen(true)
  }
  // A descendant cannot become the parent of its ancestor.
  const descendants = new Set<number>()
  if (editing) {
    descendants.add(editing.id)
    let changed = true
    while (changed) { changed = false; items.forEach(item => { if (item.parent && descendants.has(item.parent.id) && !descendants.has(item.id)) { descendants.add(item.id); changed = true } }) }
  }

  const run = async (work: () => Promise<unknown>, fail = setError) => {
    setBusy(true); setError(''); setFormError('')
    try { await work(); await load(); return true } catch (cause) { fail(reason(cause)); return false } finally { setBusy(false) }
  }
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const values = { ...form, parent_id: form.parent_id ? Number(form.parent_id) : null }
    const data: any = { ...values, sizes: values.parent_id ? [] : values.sizes, ...(removeArtwork ? { icon: null } : {}) }
    if (!data.slug) delete data.slug
    if (await run(async () => {
      const saved = editing ? await apiClient.patch(`/admin/categories/${editing.id}/`, data) : await apiClient.post('/admin/categories/', data)
      if (!artwork) return
      setEditing(saved.data) // If only the picture is refused, trying again must not create a second category.
      const picture = new FormData()
      picture.append('icon', artwork)
      await apiClient.patch(`/admin/categories/${saved.data.id}/`, picture)
    }, setFormError)) setOpen(false)
  }
  const sizeLabel = (item: Category) => {
    const names = sizes.filter(size => size.is_active !== false && item.sizes?.includes(size.id)).map(size => size.name.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]))
    return names.length > 3 ? `${names[0]} تا ${names[names.length - 1]} (${digits(names.length)} شماره)` : names.join('، ')
  }
  const toggle = (item: Category) => {
    if (item.is_active && !confirm(`«${item.name}» از فروشگاه پنهان شود؟ کفش‌های داخلش هم تا وقتی پنهان است دیده نمی‌شوند.`)) return
    void run(() => apiClient.patch(`/admin/categories/${item.id}/`, { is_active: !item.is_active }))
  }
  const move = (item: Category, step: 1 | -1) => {
    const ids = siblings(item.parent?.id ?? null).map(row => row.id)
    const at = ids.indexOf(item.id)
    ;[ids[at], ids[at + step]] = [ids[at + step], ids[at]]
    void run(() => apiClient.post('/admin/categories/reorder/', { ids }))
  }

  const term = search.trim().toLowerCase()
  const matches = (item: Category): boolean => !term || `${item.name} ${item.slug} ${item.description}`.toLowerCase().includes(term) || siblings(item.id).some(matches)

  const row = (item: Category, depth: number, hidden: boolean): React.ReactNode => {
    const group = siblings(item.parent?.id ?? null)
    const at = group.indexOf(item)
    const off = hidden || !item.is_active
    return <li key={item.id}>
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-100 px-4 py-3 ${depth ? '' : 'bg-gray-50'}`} style={{ paddingInlineStart: 16 + depth * 28 }}>
        <div className={`flex min-w-[220px] flex-1 items-center gap-3 ${off ? 'opacity-50' : ''}`}>
          {depth > 0 && <span className="grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded bg-gray-100 text-center text-[11px] leading-4 text-gray-500">{item.icon ? <img src={item.icon} alt="" className="h-full w-full object-contain p-1" /> : 'عکس کفش دسته'}</span>}
          <div>
            <p className={depth ? 'font-semibold' : 'text-lg font-bold'}>{item.name}{!item.is_active && <span className="ms-2 rounded bg-gray-200 px-2 py-0.5 text-xs font-normal">پنهان</span>}</p>
            {item.description && <p className="text-sm text-gray-500">{item.description}</p>}
            <Link to={`/products?category=${item.id}`} className="text-sm text-primary-700 hover:underline">{digits(total(item))} کفش</Link>
            {depth === 0 && <button type="button" onClick={() => show(item)} className={`ms-4 text-sm hover:underline ${sizeLabel(item) ? 'text-gray-600' : 'font-semibold text-red-700'}`}>{sizeLabel(item) ? `شمارهٔ ${sizeLabel(item)}` : 'شماره‌ها را انتخاب کنید'}</button>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {depth === 0 && <button type="button" onClick={() => show(null, item.id)} className="me-2 flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm hover:border-primary-600"><Plus className="h-4 w-4" />زیردسته</button>}
          {([['بالا بردن', ArrowUp, () => move(item, -1), at === 0 || !!term], ['پایین بردن', ArrowDown, () => move(item, 1), at === group.length - 1 || !!term],
            [item.is_active ? 'پنهان کردن' : 'نمایش دادن', item.is_active ? Eye : EyeOff, () => toggle(item), false], ['ویرایش', Pencil, () => show(item), false], ['حذف', Trash2, () => setRemoving(item), false]] as const)
            .map(([label, Icon, act, disabled]) => <button key={label} type="button" title={label} aria-label={`${label} دسته ${item.name}`} disabled={busy || disabled} onClick={act} className={`rounded-lg p-2 disabled:opacity-25 ${label === 'حذف' ? 'text-red-700 hover:bg-red-50' : 'text-gray-600 hover:bg-gray-200'}`}><Icon className="h-[18px] w-[18px]" /></button>)}
        </div>
      </div>
      {siblings(item.id).some(matches) && <ul>{siblings(item.id).filter(matches).map(child => row(child, depth + 1, off))}</ul>}
    </li>
  }

  const roots = siblings(null).filter(matches)
  return <div className="space-y-6 p-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl font-bold">دسته‌ها</h1><p className="mt-1 text-gray-600">همین دسته‌ها با همین ترتیب در منو، صفحهٔ اول و فیلترهای فروشگاه دیده می‌شوند.</p></div>
      <button type="button" className="btn-primary flex items-center gap-2" onClick={() => show(null)}><Plus className="h-5 w-5" />دستهٔ اصلی تازه</button>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    <label className="block max-w-md text-sm">جست‌وجوی دسته<input type="search" className="mt-1 block w-full rounded-lg border p-2.5" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <ul className="-mt-px">{roots.map(item => row(item, 0, false))}</ul>
      {!roots.length && <p className="p-8 text-center text-gray-600">{!ready ? 'در حال بارگذاری…' : term ? 'دسته‌ای با این نام نیست.' : 'هنوز دسته‌ای نساخته‌اید. با «دستهٔ اصلی تازه» شروع کنید؛ مثلاً زنانه.'}</p>}
    </div>
    {removing && <RemoveCategory category={removing} targets={items.filter(item => item.id !== removing.id && item.parent?.id !== removing.id)} onClose={() => setRemoving(null)} onDone={() => { setRemoving(null); void load() }} />}
    {open && <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}><form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="category-form" className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-xl bg-white p-6">
      <h2 id="category-form" className="text-xl font-bold">{editing ? `ویرایش «${editing.name}»` : form.parent_id ? 'زیردستهٔ تازه' : 'دستهٔ اصلی تازه'}</h2>
      {formError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{formError}</p>}
      <label className="block">نام دسته<input autoFocus required maxLength={100} className="mt-1 block w-full rounded-lg border p-2" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block">دسته‌بندی والد<select aria-label="دسته‌بندی والد" className="mt-1 block w-full rounded-lg border p-2" value={form.parent_id} onChange={e => setForm({ ...form, parent_id: e.target.value })}><option value="">هیچ؛ خودش دستهٔ اصلی است</option>{items.filter(item => !descendants.has(item.id) && (!item.parent || String(item.id) === form.parent_id)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {!form.parent_id && <DepartmentSizes sizes={sizes} value={form.sizes} onChange={value => setForm(current => ({ ...current, sizes: value }))} onCreated={created => setSizes(current => [...current, ...created].sort((a, b) => a.order - b.order))} />}
      <label className="block">یک خط توضیح<textarea rows={2} className="mt-1 block w-full rounded-lg border p-2" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /><span className="text-sm text-gray-500">در صفحهٔ اول، زیر نام دسته می‌آید.</span></label>
      <div className="flex items-end gap-4">
        {editing?.icon && !removeArtwork && !artwork && <img src={editing.icon} alt="" className="h-20 w-28 rounded bg-gray-100 object-contain p-1" />}
        <label className="block">تصویر دسته<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { setArtwork(e.target.files?.[0] || null); setRemoveArtwork(false) }} className="mt-1 block text-sm" /><span className="text-sm text-gray-500">عکس JPG تمام کادر را پر می‌کند؛ PNG یا WebP بی‌زمینه روی رنگ می‌ایستد. اگر نگذارید، عکس یکی از کفش‌های همین دسته می‌آید.</span></label>
      </div>
      {editing?.icon && <label className="flex gap-2"><input type="checkbox" checked={removeArtwork} onChange={e => { setRemoveArtwork(e.target.checked); setArtwork(null) }} />تصویر فعلی را بردار</label>}
      <label className="flex gap-2"><input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />در فروشگاه دیده شود</label>
      <details><summary className="cursor-pointer text-sm text-gray-600">نشانی و ترتیب</summary><div className="mt-3 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">نشانی دسته<input aria-label="نشانی دسته" dir="ltr" maxLength={50} className="mt-1 block w-full rounded-lg border p-2" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} /><span className="text-gray-500">خالی باشد، از نام ساخته می‌شود.</span></label>
        <label className="block text-sm">ترتیب دسته<input aria-label="ترتیب دسته" type="number" required className="mt-1 block w-full rounded-lg border p-2" value={form.order} onChange={e => setForm({ ...form, order: Number(e.target.value) })} /></label>
      </div></details>
      <div className="flex gap-3"><button disabled={busy} className="btn-primary">{editing ? 'ذخیره تغییرات' : 'ساختن دسته'}</button><button type="button" onClick={() => setOpen(false)} className="btn-secondary">انصراف</button></div>
    </form></div>}
  </div>
}
