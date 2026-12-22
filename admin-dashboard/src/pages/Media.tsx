import { useEffect, useState } from 'react'
import { apiClient } from '../utils/api'

type MediaItem = { id: number; image: string; alt_text: string; order: number; is_primary: boolean; product_id: number; product_name: string }

export default function Media() {
  const [items, setItems] = useState<MediaItem[]>([])
  const [products, setProducts] = useState<{ id: number; name: string }[]>([])
  const [product, setProduct] = useState('')
  const [upload, setUpload] = useState<File | null>(null)
  const [alt, setAlt] = useState('')
  const [order, setOrder] = useState(0)
  const [primary, setPrimary] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const all = async (path: string) => {
    let page = 1, result: any[] = []
    while (true) { const { data } = await apiClient.get(path, { params: { page } }); result = [...result, ...(data.results || data)]; if (!data.next) return result; page += 1 }
  }
  const load = async () => { setItems(await all('/admin/media/')) }
  useEffect(() => { Promise.all([load(), all('/admin/products/').then(setProducts)]).catch(() => setError('بارگذاری رسانه انجام نشد.')) }, [])
  const perform = async (action: () => Promise<unknown>) => {
    setBusy(true); setError(''); setMessage('')
    try { await action(); await load(); setMessage('تغییرات ذخیره شد.') }
    catch (e: any) { setError(e.response?.data ? `ذخیره انجام نشد: ${JSON.stringify(e.response.data)}` : 'ذخیره انجام نشد.') }
    finally { setBusy(false) }
  }
  const uploadImage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!upload || !product) return
    const element = e.currentTarget
    const data = new FormData()
    data.append('product_id', product); data.append('image', upload); data.append('alt_text', alt); data.append('order', String(order)); data.append('is_primary', String(primary))
    await perform(async () => { await apiClient.post('/admin/media/', data); setUpload(null); setAlt(''); setOrder(0); setPrimary(false); element.reset() })
  }
  const change = (id: number, values: Partial<MediaItem>) => setItems(items.map(item => item.id === id ? { ...item, ...values } : item))
  return <div className="space-y-6 p-6"><h1 className="text-3xl font-bold">مدیریت رسانه</h1>
    {error && <p role="alert" className="text-red-700">{error}</p>}{message && <p role="status" className="text-green-700">{message}</p>}
    <form onSubmit={uploadImage} className="dashboard-card grid gap-4 md:grid-cols-3"><h2 className="font-bold md:col-span-3">افزودن تصویر محصول</h2>
      <label>محصول<select required value={product} onChange={e => setProduct(e.target.value)} className="block w-full rounded border p-2"><option value="">انتخاب محصول</option>{products.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>فایل تصویر<input required type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => setUpload(e.target.files?.[0] || null)} className="block w-full" /></label>
      <label>متن جایگزین<input maxLength={255} value={alt} onChange={e => setAlt(e.target.value)} className="block w-full rounded border p-2" /></label>
      <label>ترتیب نمایش<input required type="number" value={order} onChange={e => setOrder(Number(e.target.value))} className="block w-full rounded border p-2" /></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={primary} onChange={e => setPrimary(e.target.checked)} />تصویر اصلی</label><button disabled={busy} className="btn-primary">بارگذاری تصویر</button>
    </form>
    <p className="text-sm text-gray-600">تصاویر با ترتیب کمتر زودتر نمایش داده می‌شوند. هر محصول یک تصویر اصلی دارد.</p>
    <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-4">{items.map(item => <form key={item.id} className="dashboard-card space-y-3 p-3" onSubmit={e => { e.preventDefault(); void perform(() => apiClient.patch(`/admin/media/${item.id}/`, { alt_text: item.alt_text, order: item.order, is_primary: item.is_primary })) }}>
      <img src={item.image} alt={item.alt_text || item.product_name} className="aspect-square w-full rounded-lg bg-gray-100 object-cover" />
      <h2 className="font-semibold">{item.product_name}</h2>
      <label className="block text-sm">متن جایگزین<input aria-label={`متن جایگزین تصویر ${item.id}`} maxLength={255} value={item.alt_text} onChange={e => change(item.id, { alt_text: e.target.value })} className="block w-full rounded border p-2" /></label>
      <label className="block text-sm">ترتیب<input aria-label={`ترتیب تصویر ${item.id}`} type="number" required value={item.order} onChange={e => change(item.id, { order: Number(e.target.value) })} className="block w-full rounded border p-2" /></label>
      <label className="flex gap-2 text-sm"><input aria-label={`تصویر اصلی ${item.id}`} type="checkbox" checked={item.is_primary} onChange={e => change(item.id, { is_primary: e.target.checked })} />تصویر اصلی</label>
      <div className="flex items-center gap-3"><button aria-label={`ذخیره تصویر ${item.id}`} disabled={busy} className="btn-primary">ذخیره</button><button type="button" disabled={busy} className="text-red-700" onClick={() => { if (confirm('این تصویر حذف شود؟')) void perform(() => apiClient.delete(`/admin/media/${item.id}/`)) }}>حذف تصویر</button></div>
    </form>)}</div>
    {!items.length && <p className="dashboard-card text-center">رسانه‌ای ثبت نشده است.</p>}
  </div>
}
