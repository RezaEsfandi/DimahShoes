import { useEffect, useState } from 'react'
import { apiClient } from '../utils/api'

export default function Messages() {
  const [tab, setTab] = useState<'contact-messages' | 'subscribers'>('contact-messages')
  const [items, setItems] = useState<any[]>([])
  const [page, setPage] = useState(1)
  const [count, setCount] = useState(0)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const load = async () => {
    setLoading(true); setError('')
    try { const { data } = await apiClient.get(`/auth/admin/${tab}/`, { params: { page, search } }); setItems(data.results || data); setCount(data.count || 0) }
    catch { setError('دریافت اطلاعات انجام نشد؛ دوباره تلاش کنید.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [tab, page])
  const toggle = async (item: any) => {
    try {
      await apiClient.patch(`/auth/admin/${tab}/${item.id}/`, tab === 'contact-messages' ? { is_read: !item.is_read } : { is_active: !item.is_active })
      await load()
    } catch { setError('ذخیره تغییر انجام نشد.') }
  }
  return <div className="space-y-5 p-6">
    <h1 className="text-3xl font-bold">پیام‌ها و خبرنامه</h1>
    <div className="flex flex-wrap gap-3">{(['contact-messages', 'subscribers'] as const).map(value => <button key={value} onClick={() => { setTab(value); setPage(1) }} className={tab === value ? 'btn-primary' : 'btn-secondary'}>{value === 'contact-messages' ? 'پیام‌های تماس' : 'اعضای خبرنامه'}</button>)}</div>
    <form onSubmit={e => { e.preventDefault(); setPage(1); void load() }} className="flex gap-2"><input aria-label="جستجوی پیام یا ایمیل" value={search} onChange={e => setSearch(e.target.value)} className="min-w-0 rounded-lg border p-2" placeholder="جستجو" /><button className="btn-primary">جستجو</button></form>
    {error && <p role="alert" className="text-red-700">{error} <button onClick={load}>تلاش دوباره</button></p>}
    {loading ? <p>در حال بارگذاری…</p> : items.length === 0 ? <p>موردی ثبت نشده است.</p> : <div className="space-y-3">{items.map(item => <article key={item.id} className="dashboard-card space-y-3">
      {tab === 'contact-messages' ? <><h2 className="font-bold">{item.subject}</h2><p>{item.name} · <span dir="ltr">{item.email} · {item.mobile}</span></p><p className="whitespace-pre-wrap leading-7">{item.message}</p><p className="text-sm text-gray-500">{item.is_read ? 'خوانده‌شده' : 'خوانده‌نشده'}</p></> : <p dir="ltr">{item.email}</p>}
      <button onClick={() => toggle(item)} className="btn-secondary">{tab === 'contact-messages' ? item.is_read ? 'علامت خوانده‌نشده' : 'علامت خوانده‌شده' : item.is_active ? 'غیرفعال کردن عضویت' : 'فعال کردن عضویت'}</button>
    </article>)}</div>}
    {count > 20 && <div className="flex gap-3"><button disabled={page === 1 || loading} onClick={() => setPage(p => p - 1)} className="btn-secondary">قبلی</button><span>{page}</span><button disabled={page * 20 >= count || loading} onClick={() => setPage(p => p + 1)} className="btn-secondary">بعدی</button></div>}
  </div>
}
