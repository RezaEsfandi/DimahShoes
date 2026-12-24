import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUp, ChevronLeft, Eye, EyeOff, Monitor, Smartphone, Undo2 } from 'lucide-react'
import Fields, { type LinkChoice } from '../components/content/Fields'
import Theme from '../components/content/Theme'
import { blockFor, getAt, PAGES, setAt, SHARED, type Block, type Content, type Value } from '../components/content/schema'
import { apiClient, STOREFRONT_ORIGIN } from '../utils/api'

const DRAFT_KEY = 'storefront-content-draft-v1'
const readDraft = (): Content | null => { try { const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); return draft?.version === 1 ? draft : null } catch { return null } }
const writeDraft = (content: Content | null) => { try { if (content) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(content)); else sessionStorage.removeItem(DRAFT_KEY) } catch { /* The open editor still holds the changes. */ } }

function errorText(error: unknown): string {
  const flat = (value: unknown): string[] => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(flat) : []
  const found = flat((error as { response?: { data?: unknown } })?.response?.data).filter(text => /[آ-ی]/.test(text))
  return found.join(' / ') || 'ارتباط با سرور برقرار نشد. دوباره امتحان کنید.'
}

const PLAIN: LinkChoice[] = [['/', 'صفحهٔ اول'], ['/products', 'همهٔ کفش‌ها'], ['/products?sort=newest', 'تازه‌رسیده‌ها'], ['/products?onSale=true', 'حراج'], ['/about', 'دربارهٔ ما'], ['/contact', 'تماس'], ['/faq', 'پرسش‌های رایج'],
  ['/shipping', 'ارسال'], ['/returns', 'مرجوعی'], ['/privacy', 'حریم خصوصی'], ['/orders', 'سفارش‌های من'], ['/wishlist', 'علاقه‌مندی‌ها']].map(([href, label]) => ({ href, label }))
const ELSEWHERE: Record<string, string> = { categories: 'دسته‌ها در صفحهٔ خودشان عوض می‌شوند.', reviews: 'نظرها را خریدارها می‌نویسند و شما تأیید می‌کنید.' }

export default function SiteContent() {
  const navigate = useNavigate()
  const [published, setPublished] = useState<Content | null>(null)
  const [content, setContent] = useState<Content | null>(null)
  const [page, setPage] = useState('home')
  const [block, setBlock] = useState<Block | null>(null)
  const [active, setActive] = useState('')
  const [elsewhere, setElsewhere] = useState('')
  const [phone, setPhone] = useState(false)
  const [opened, setOpened] = useState('')
  const ready = opened === page
  const [slow, setSlow] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [choices, setChoices] = useState(PLAIN)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const frame = useRef<HTMLIFrameElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const past = useRef<{ content: Content; path: string; at: number }[]>([])
  const now = useRef<Content | null>(null)
  const fromPage = useRef(false)
  now.current = content
  const dirty = Boolean(content && published && JSON.stringify(content) !== JSON.stringify(published))

  const send = useCallback((message: object) => frame.current?.contentWindow?.postMessage(message, STOREFRONT_ORIGIN), [])

  useEffect(() => {
    apiClient.get<Content>('/auth/admin/storefront/').then(({ data }) => {
      const draft = readDraft()
      setPublished(data); setContent(draft ?? data)
      if (draft) setNotice('تغییرهای منتشرنشدهٔ قبلی‌تان برگشت.')
    }).catch(cause => setError(errorText(cause)))
    apiClient.get('/admin/categories/', { params: { page_size: 100 } }).then(({ data }) => {
      const rows = (data.results || data) as { name: string; slug: string; parent: { id: number; name: string } | null }[]
      setChoices([...PLAIN, ...rows.map(row => ({ href: `/products?categories=${row.slug}`, label: row.parent ? `دستهٔ ${row.parent.name}، ${row.name}` : `دستهٔ ${row.name}` }))])
    }).catch(() => { /* Categories can still be reached by typing their address. */ })
  }, [])

  const change = useCallback((path: string, value: Value) => {
    const before = now.current
    if (!before) return
    const last = past.current[past.current.length - 1]
    // One step back undoes a whole phrase, not one letter.
    if (!last || last.path !== path || Date.now() - last.at > 1500 || typeof value !== 'string') past.current = [...past.current.slice(-49), { content: before, path, at: Date.now() }]
    else last.at = Date.now()
    const next = setAt(before, path, value)
    now.current = next
    setContent(next); setNotice(''); setError('')
  }, [])
  /** Puts a home section where another one stands; those between them shift along. */
  const place = useCallback((id: string, to: string) => {
    const order = getAt(now.current ?? undefined, 'home.order') as string[] | undefined
    if (!order || id === to || !order.includes(id) || !order.includes(to)) return
    const target = order.indexOf(to)
    const next = order.filter(item => item !== id)
    next.splice(target, 0, id)
    change('home.order', next)
  }, [change])
  const undo = () => { const last = past.current.pop(); if (last) setContent(last.content) }

  useEffect(() => { if (content && published) writeDraft(dirty ? content : null) }, [content, published, dirty])
  useEffect(() => {
    // The page already shows what was written on it; sending it back would race with the next letter.
    if (fromPage.current) { fromPage.current = false; return }
    if (content && ready) send({ type: 'content', content })
  }, [content, ready, send])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== STOREFRONT_ORIGIN || event.source !== frame.current?.contentWindow || event.data?.source !== 'dimah-preview') return
      const { type, path, value, to, id } = event.data
      if (type === 'ready') { setOpened(event.data.page); setSlow(false) }
      // The shop's window may only change texts that already exist, never add or replace whole parts.
      if (type === 'change' && typeof path === 'string' && typeof value === 'string' && typeof getAt(now.current ?? undefined, path) === 'string') { fromPage.current = true; change(path, value) }
      if (type === 'select' && typeof path === 'string') { const found = blockFor(page, path); if (found) { setBlock(found); setActive(path); setElsewhere('') } }
      if (type === 'move' && typeof id === 'string' && typeof to === 'string') place(id, to)
      if (type === 'manage' && typeof to === 'string' && /^(categories|reviews|products\/edit\/\d+)$/.test(to)) { setElsewhere(to); setBlock(null); setActive('') }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [page, change, place])

  useEffect(() => { setSlow(false); const timer = setTimeout(() => setSlow(true), 12_000); return () => clearTimeout(timer) }, [page])
  useEffect(() => {
    const element = room.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  // The shop keeps its real desktop layout and is shrunk to the space there is.
  const width = phone || size.width < 640 ? Math.min(390, size.width) : Math.max(1280, size.width)
  const scale = Math.min(1, size.width / width)

  const upload = async (file: File, apply: (url: string) => void) => {
    if (file.size > 5 * 1024 * 1024) { setError('حجم عکس باید تا ۵ مگابایت باشد.'); return }
    setBusy('در حال فرستادن عکس…'); setError('')
    try { const form = new FormData(); form.append('image', file); apply((await apiClient.post<{ url: string }>('/auth/admin/storefront/assets/', form, { timeout: 120_000 })).data.url) }
    catch (cause) { setError(`عکس فرستاده نشد. ${errorText(cause)}`) } finally { setBusy('') }
  }
  const publish = async () => {
    if (!content) return
    setBusy('در حال انتشار…'); setError(''); setNotice('')
    try {
      const { data } = await apiClient.put<Content>('/auth/admin/storefront/', content)
      setPublished(data); setContent(data); past.current = []; setNotice('منتشر شد. مشتری‌ها همین حالا نسخهٔ تازه را می‌بینند.')
    } catch (cause) { setError(`منتشر نشد. ${errorText(cause)}`) } finally { setBusy('') }
  }
  const discard = () => { if (confirm('همهٔ تغییرهای منتشرنشده کنار گذاشته شود؟')) { setContent(published); past.current = []; setNotice(''); setError('') } }

  const open = (next: Block) => { setBlock(next); setActive(''); setElsewhere(''); send({ type: 'focus', path: next.fields.find(field => field.kind !== 'toggle')?.path ?? next.fields[0]?.path ?? '', section: next.section }) }
  const order = getAt(content ?? undefined, 'home.order') as string[] | undefined
  const pageBlocks = useMemo(() => {
    const blocks = PAGES.find(item => item.id === page)?.blocks ?? []
    return order ? [...blocks].sort((a, b) => order.indexOf(a.section ?? '') - order.indexOf(b.section ?? '')) : blocks
  }, [page, order])
  const [held, setHeld] = useState('')
  const row = (item: Block, index: number, all: Block[]) => {
    const flag = item.fields.find(field => field.kind === 'toggle' && /enabled$/.test(field.path))
    const [above, below] = item.section ? [all[index - 1]?.section, all[index + 1]?.section] : []
    const shown = !flag || !content || getAt(content, flag.path) !== false
    return <li key={item.id} draggable={Boolean(item.section)} onDragStart={event => { setHeld(item.section ?? ''); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setHeld('')}
      onDragOver={event => { if (held && item.section) event.preventDefault() }} onDrop={event => { event.preventDefault(); if (held && item.section) place(held, item.section); setHeld('') }}
      className={`flex items-center ${item.section ? 'cursor-grab' : ''} ${held && held === item.section ? 'opacity-40' : ''}`}>
      <button type="button" onClick={() => open(item)} className={`flex min-w-0 flex-1 items-center justify-between gap-2 px-4 py-3 text-start hover:bg-gray-50 ${shown ? '' : 'text-gray-400'}`}><span className="truncate">{item.label}</span>{!item.section && <ChevronLeft className="h-4 w-4 shrink-0 text-gray-400" />}</button>
      {item.section && ([['بالاتر', ArrowUp, above], ['پایین‌تر', ArrowDown, below]] as const).map(([label, Icon, to]) => <button key={label} type="button" title={label} aria-label={`${label} بردن ${item.label}`} disabled={!to} onClick={() => to && place(item.section!, to)} className="px-1.5 py-3 text-gray-500 hover:text-gray-900 disabled:opacity-25"><Icon className="h-4 w-4" /></button>)}
      {flag && <button type="button" title={shown ? 'پنهان کردن' : 'نشان دادن'} aria-label={`${shown ? 'پنهان کردن' : 'نشان دادن'} ${item.label}`} onClick={() => change(flag.path, !shown)} className="p-3 text-gray-500 hover:text-gray-900">{shown ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>}
    </li>
  }

  return <div dir="rtl" className="fixed inset-0 z-[60] flex flex-col bg-gray-100">
    <header className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b bg-white px-2 py-2 sm:gap-x-3 sm:px-3">
      <button type="button" onClick={() => navigate('/dashboard')} className="flex items-center gap-1 rounded-lg px-2 py-2 text-sm hover:bg-gray-100"><ArrowRight className="h-4 w-4" />پنل</button>
      <h1 className="sr-only">ویرایش سایت</h1>
      <label className="text-sm"><span className="sr-only">صفحه</span><select aria-label="صفحه" value={page} onChange={event => { setOpened(''); setPage(event.target.value); setBlock(null); setActive(''); setElsewhere('') }} className="rounded-lg border px-3 py-2 font-semibold">{PAGES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <div role="group" aria-label="اندازهٔ نمایش" className="hidden rounded-lg border p-0.5 md:flex">{([[false, 'کامپیوتر', Monitor], [true, 'موبایل', Smartphone]] as const).map(([value, label, Icon]) => <button key={label} type="button" title={label} aria-label={label} aria-pressed={phone === value} onClick={() => setPhone(value)} className={`rounded-md p-1.5 ${phone === value ? 'bg-gray-200' : 'text-gray-500'}`}><Icon className="h-4 w-4" /></button>)}</div>
      <p role="status" className="min-w-0 flex-1 truncate text-sm text-gray-600 max-sm:order-last max-sm:basis-full max-sm:empty:hidden">{busy || notice || (dirty ? 'تغییرهایتان هنوز منتشر نشده است.' : '')}</p>
      <button type="button" onClick={undo} disabled={!past.current.length} title="یک قدم برگرد" aria-label="یک قدم برگرد" className="rounded-lg p-2 hover:bg-gray-100 disabled:opacity-30"><Undo2 className="h-5 w-5" /></button>
      {dirty && <button type="button" onClick={discard} disabled={Boolean(busy)} className="px-1 py-2 text-sm text-red-700 hover:underline sm:px-2">کنار گذاشتن</button>}
      <button type="button" onClick={() => void publish()} disabled={!dirty || Boolean(busy)} className="btn-primary disabled:opacity-40 max-sm:ms-auto">انتشار</button>
    </header>
    {error && <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}

    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <aside aria-label="ویرایش" className="order-2 h-[44%] shrink-0 overflow-y-auto overflow-x-hidden border-t bg-white lg:order-1 lg:h-auto lg:w-[340px] lg:border-e lg:border-t-0">
        {!content ? <p className="p-5 text-gray-600">{error ? 'محتوا خوانده نشد.' : 'در حال بارگذاری…'}</p> : elsewhere ? <div className="space-y-4 p-5">
          <button type="button" onClick={() => setElsewhere('')} className="flex items-center gap-1 text-sm text-gray-600 hover:underline"><ArrowRight className="h-4 w-4" />همهٔ بخش‌ها</button>
          <p>{ELSEWHERE[elsewhere] ?? 'نام، عکس و قیمت این کفش در صفحهٔ خود محصول عوض می‌شود.'}</p>
          <button type="button" onClick={() => navigate(`/${elsewhere}`)} className="btn-primary">{elsewhere.startsWith('products') ? 'ویرایش این محصول' : elsewhere === 'reviews' ? 'رفتن به نظرها' : 'رفتن به دسته‌ها'}</button>
          {dirty && <p className="text-sm text-gray-500">تغییرهای منتشرنشده‌تان در همین برگه می‌ماند.</p>}
        </div> : block ? <div className="p-5">
          <button type="button" onClick={() => { setBlock(null); setActive('') }} className="flex items-center gap-1 text-sm text-gray-600 hover:underline"><ArrowRight className="h-4 w-4" />همهٔ بخش‌ها</button>
          <h2 className="mt-3 text-xl font-bold">{block.label}</h2>
          {block.help && <p className="mt-1 text-sm leading-6 text-gray-600">{block.help}</p>}
          <div className="mt-5">{block.id === 'theme' ? <Theme content={content} onChange={change} /> : <Fields key={block.id} fields={block.fields} content={content} onChange={change} choices={choices} onUpload={(file, apply) => void upload(file, apply)} busy={Boolean(busy)} active={active} />}</div>
          {block.elsewhere && <button type="button" onClick={() => navigate(block.elsewhere!.to)} className="mt-6 text-sm font-semibold text-primary-700 hover:underline">{block.elsewhere.label}</button>}
        </div> : <>
          <p className="border-b bg-primary-50 px-4 py-3 text-sm leading-6">روی هر نوشته یا عکس سایت بزنید و همان‌جا عوضش کنید. یا یک بخش را از اینجا انتخاب کنید. بخش‌های صفحهٔ اول را با کشیدن یا فلش جابه‌جا کنید.</p>
          <h2 className="px-4 pt-4 text-sm font-bold text-gray-500">این صفحه</h2><ul className="divide-y">{pageBlocks.map(row)}</ul>
          <h2 className="border-t px-4 pt-4 text-sm font-bold text-gray-500">همهٔ صفحه‌ها</h2><ul className="divide-y">{SHARED.filter(item => page !== 'contact' || item.id !== 'contact-shared').map(row)}</ul>
        </>}
      </aside>
      <div ref={room} className="relative order-1 min-h-0 flex-1 overflow-hidden lg:order-2">
        {!ready && <div className="absolute inset-0 z-10 grid place-items-center bg-gray-100/90 p-6 text-center"><p role="status">{slow ? 'نمایش سایت باز نشد. از فهرست کنار هم می‌توانید ویرایش کنید؛ برای دیدن سایت، صفحه را تازه کنید.' : 'در حال باز کردن سایت…'}</p></div>}
        <iframe ref={frame} key={page} title="سایت، قابل ویرایش" data-ready={ready} src={`${STOREFRONT_ORIGIN}/preview?page=${page}`} referrerPolicy="origin"
          className="absolute top-0 border-0 bg-white shadow-lg" style={{ width, height: size.height / scale, transform: `scale(${scale})`, transformOrigin: 'top left', left: Math.max(0, (size.width - width * scale) / 2) }} />
      </div>
    </div>
  </div>
}
