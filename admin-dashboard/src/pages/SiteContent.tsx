import { useEffect, useState } from 'react'
import { apiClient, storefrontAssetUrl } from '../utils/api'

type ContentValue = string | boolean | number | ContentObject | ContentValue[]
interface ContentObject { [key: string]: ContentValue }
const DRAFT_KEY = 'storefront-content-draft-v1'

function readDraft(): ContentObject | null {
  try {
    const draft: unknown = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null')
    if (draft && typeof draft === 'object' && !Array.isArray(draft) && (draft as ContentObject).version === 1) return draft as ContentObject
  } catch { /* Storage may be disabled or an old draft may be unreadable. */ }
  return null
}

function writeDraft(content: ContentObject | null) {
  try {
    if (content) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(content))
    else sessionStorage.removeItem(DRAFT_KEY)
  } catch { /* The current form and refresh warning remain usable without storage. */ }
}
type FieldKind = 'text' | 'long' | 'amount' | 'image' | 'toggle' | 'select' | 'group' | 'list'
interface Field {
  key: string
  label: string
  kind: FieldKind
  fields?: Field[]
  options?: { value: string; label: string }[]
}

const text = (key: string, label: string): Field => ({ key, label, kind: 'text' })
const long = (key: string, label: string): Field => ({ key, label, kind: 'long' })
const amount = (key: string, label: string): Field => ({ key, label, kind: 'amount' })
const image = (key = 'image', label = 'تصویر'): Field => ({ key, label, kind: 'image' })
const toggle = (key = 'enabled', label = 'نمایش این بخش'): Field => ({ key, label, kind: 'toggle' })
const group = (key: string, label: string, fields: Field[]): Field => ({ key, label, kind: 'group', fields })
const list = (key: string, label: string, fields: Field[]): Field => ({ key, label, kind: 'list', fields })
const linkFields = [text('label', 'متن پیوند'), text('href', 'نشانی پیوند')]
const bannerFields = [toggle(), text('eyebrow', 'نوشته بالای عنوان'), text('title', 'عنوان'), long('description', 'توضیحات'), image(), text('cta_label', 'متن دکمه'), text('cta_href', 'نشانی دکمه')]
const infoPage = (key: string, label: string): Field => group(key, `صفحه ${label}`, [
  toggle(), text('title', `عنوان صفحه ${label}`), text('eyebrow', 'نوشته بالای عنوان'), long('description', 'معرفی صفحه'), image(),
  list('sections', 'بخش‌های متن', [text('title', 'عنوان بخش'), long('body', 'متن بخش')]),
  text('cta_label', 'متن دکمه'), text('cta_href', 'نشانی دکمه'),
])

const fields: Field[] = [
  group('brand', 'هویت فروشگاه', [text('name', 'نام فروشگاه'), text('tagline', 'شعار فروشگاه'), long('description', 'معرفی فروشگاه'), image('logo', 'نشان فروشگاه'), text('logo_alt', 'متن جایگزین نشان')]),
  group('contact', 'تماس و شبکه‌های اجتماعی', [text('phone', 'تلفن ثابت'), text('mobile', 'شماره موبایل'), text('email', 'ایمیل'), long('address', 'نشانی فروشگاه'), long('hours', 'ساعت پاسخ‌گویی'), text('instagram', 'پیوند اینستاگرام'), text('telegram', 'پیوند تلگرام'), text('whatsapp', 'پیوند واتساپ')]),
  group('announcement', 'نوار اطلاع‌رسانی', [toggle(), long('text', 'متن اطلاع‌رسانی'), text('href', 'پیوند اطلاع‌رسانی')]),
  toggle('navigation_auto_categories', 'نمایش خودکار دسته‌بندی‌ها در منو'),
  list('navigation', 'پیوندهای منوی اصلی', [...linkFields, toggle('accent', 'رنگ ویژه'), toggle('enabled', 'نمایش پیوند')]),
  list('service_navigation', 'پیوندهای نوار بالای سایت', [...linkFields, toggle('enabled', 'نمایش پیوند')]),
  group('footer', 'پایین صفحه', [long('enamad', 'کد نماد اعتماد (اینماد)؛ کد دریافتی از سایت اینماد را کامل بچسبانید'), text('enamad_meta', 'عدد متا تگ اینماد؛ فقط اگر برای تأیید مالکیت سایت خواستند'), long('description', 'معرفی پایین صفحه'), text('customer_title', 'عنوان ستون خدمات'), text('about_title', 'عنوان ستون معرفی'), text('story_label', 'متن پیوند داستان فروشگاه'), text('credit_text', 'متن پایانی پایین صفحه'), text('newsletter_title', 'عنوان خبرنامه'), long('newsletter_text', 'توضیح خبرنامه'), long('copyright', 'متن حقوق فروشگاه'), list('customer_links', 'پیوندهای خدمات مشتریان', linkFields), list('about_links', 'پیوندهای درباره فروشگاه', linkFields)]),
  group('home', 'صفحه اصلی', [
    group('hero', 'بنر اصلی', [toggle(), text('eyebrow', 'نوشته بالای بنر اصلی'), text('title', 'عنوان بنر اصلی'), long('description', 'توضیحات بنر اصلی'), toggle('live', 'ویترین زنده (تصویر ثابت را فقط وقتی خاموش است نشان می‌دهد)'), image('image', 'تصویر بنر اصلی'), text('primary_label', 'متن پیوند اول (کنار تصویر ثابت)'), text('primary_href', 'نشانی دکمه اول'), text('secondary_label', 'متن پیوند دوم (کنار تصویر ثابت)'), text('secondary_href', 'نشانی دکمه دوم')]),
    text('categories_title', 'عنوان بخش دسته‌ها'), long('categories_subtitle', 'توضیح بخش دسته‌ها'),
    group('best_sellers', 'محصولات پرفروش', [toggle(), text('title', 'عنوان بخش پرفروش‌ها'), long('subtitle', 'توضیح بخش پرفروش‌ها'), text('link_label', 'متن پیوند همه محصولات'), text('href', 'نشانی همه محصولات')]),
    group('seasonal', 'بنر فصل', bannerFields),
    text('benefits_title', 'عنوان بخش مزایای خرید'), long('benefits_subtitle', 'توضیح بخش مزایای خرید'),
    group('story', 'داستان فروشگاه', bannerFields),
    group('testimonials', 'نظرات خانواده‌ها', [toggle(), text('title', 'عنوان بخش نظرات'), long('subtitle', 'توضیح بخش نظرات')]),
  ]),
  group('catalog', 'فیلترهای فروشگاه', [list('price_steps', 'مرزهای فیلتر قیمت', [amount('amount', 'مبلغ (تومان)')])]),
  list('benefits', 'مزایای خرید', [text('title', 'عنوان مزیت'), long('description', 'توضیح مزیت'), { key: 'icon', label: 'نماد مزیت', kind: 'select', options: [
    { value: 'shield', label: 'پرداخت امن' }, { value: 'truck', label: 'ارسال' }, { value: 'refresh', label: 'تعویض' }, { value: 'feather', label: 'لطافت' }, { value: 'package', label: 'بسته‌بندی' },
  ] }, toggle()]),
  group('pages', 'صفحه‌های اطلاعات فروشگاه', [
    infoPage('about', 'درباره ما'), infoPage('privacy', 'حریم خصوصی'), infoPage('returns', 'بازگشت و تعویض'), infoPage('shipping', 'ارسال'),
    group('contact', 'صفحه تماس', [text('title', 'عنوان صفحه تماس'), text('eyebrow', 'نوشته بالای عنوان'), long('description', 'معرفی صفحه تماس'), image(), text('form_title', 'عنوان فرم تماس'), long('form_description', 'راهنمای فرم تماس')]),
    group('faq', 'صفحه پرسش‌های متداول', [text('title', 'عنوان پرسش‌های متداول'), text('eyebrow', 'نوشته بالای عنوان'), long('description', 'معرفی صفحه پرسش‌ها'), list('items', 'پرسش‌ها و پاسخ‌ها', [text('question', 'پرسش'), long('answer', 'پاسخ')]), text('cta_title', 'عنوان دعوت به تماس'), long('cta_description', 'توضیح دعوت به تماس'), text('cta_label', 'متن دکمه تماس'), text('cta_href', 'نشانی دکمه تماس')]),
  ]),
  group('seo', 'اطلاعات موتورهای جستجو', [text('title', 'عنوان پیش‌فرض سایت در جستجو'), long('description', 'توضیح پیش‌فرض سایت در جستجو')]),
]

function emptyItem(definitions: Field[]): ContentObject {
  return Object.fromEntries(definitions.map(field => [field.key,
    field.kind === 'toggle' ? field.key !== 'accent' : field.kind === 'list' ? [] : field.kind === 'group' ? emptyItem(field.fields || []) : field.kind === 'select' ? field.options?.[0]?.value || '' : field.kind === 'amount' ? 1000000 : '',
  ]))
}

function errorText(error: unknown): string {
  const response = (error as { response?: { data?: unknown } })?.response?.data
  const messages = (value: unknown): string[] => {
    if (typeof value === 'string') return [value]
    if (Array.isArray(value)) return value.flatMap(messages)
    if (value && typeof value === 'object') return Object.values(value).flatMap(messages)
    return []
  }
  return messages(response).join(' / ') || 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.'
}

interface EditorProps {
  definitions: Field[]
  value: ContentObject
  onChange: (value: ContentObject) => void
  onUpload: (file: File, apply: (url: string) => void) => Promise<void>
  path?: string
  labelPrefix?: string
}

function FieldsEditor({ definitions, value, onChange, onUpload, path = '', labelPrefix = '' }: EditorProps) {
  return <div className="space-y-4">{definitions.map(field => {
    const current = value[field.key]
    const key = `${path}.${field.key}`
    const label = `${labelPrefix}${field.label}`
    const change = (next: ContentValue) => onChange({ ...value, [field.key]: next })
    if (field.kind === 'group') return <fieldset key={key} className="rounded-xl border border-gray-200 bg-white p-4 md:p-5"><legend className="px-2 text-lg font-bold text-gray-800">{field.label}</legend><FieldsEditor definitions={field.fields || []} value={(current || {}) as ContentObject} onChange={change} onUpload={onUpload} path={key} /></fieldset>
    if (field.kind === 'list') {
      const rows = Array.isArray(current) ? current as ContentObject[] : []
      const move = (index: number, direction: number) => {
        const updated = [...rows]
        ;[updated[index], updated[index + direction]] = [updated[index + direction], updated[index]]
        change(updated)
      }
      const maximum = field.key === 'items' ? 100 : 40
      return <fieldset key={key} className="rounded-xl border border-gray-200 bg-gray-50 p-4"><legend className="px-2 font-bold">{field.label}</legend>
        <div className="space-y-4">{rows.map((row, index) => <section key={index} aria-label={`${field.label} ${index + 1}`} className="rounded-xl border bg-white p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3"><h3 className="font-semibold">{field.label} {index + 1}</h3><div className="flex gap-3 text-sm">
            <button type="button" aria-label={`بالا بردن ${field.label} ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)} className="text-blue-700 disabled:opacity-30">بالا ↑</button>
            <button type="button" aria-label={`پایین بردن ${field.label} ${index + 1}`} disabled={index === rows.length - 1} onClick={() => move(index, 1)} className="text-blue-700 disabled:opacity-30">پایین ↓</button>
            <button type="button" aria-label={`حذف ${field.label} ${index + 1}`} onClick={() => change(rows.filter((_, i) => i !== index))} className="text-red-700">حذف</button>
          </div></div>
          <FieldsEditor definitions={field.fields || []} value={row} onChange={updated => change(rows.map((item, i) => i === index ? updated : item))} onUpload={onUpload} path={`${key}.${index}`} labelPrefix={`${field.label} ${index + 1} — `} />
        </section>)}</div>
        {rows.length === 0 && <p className="mb-3 text-sm text-gray-500">هنوز موردی اضافه نشده است.</p>}
        <button type="button" disabled={rows.length >= maximum} onClick={() => change([...rows, emptyItem(field.fields || [])])} className="btn-secondary mt-4 disabled:opacity-50">افزودن به {field.label}</button>
      </fieldset>
    }
    if (field.kind === 'toggle') return <label key={key} htmlFor={key} className="flex items-center gap-2 font-medium"><input id={key} type="checkbox" checked={current === true} onChange={event => change(event.target.checked)} className="h-4 w-4" />{label}</label>
    const inputClass = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100'
    if (field.kind === 'select') return <label key={key} className="block text-sm font-medium" htmlFor={key}>{label}<select id={key} className={inputClass} value={String(current || '')} onChange={event => change(event.target.value)}>{field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    if (field.kind === 'amount') return <label key={key} className="block text-sm font-medium" htmlFor={key}>{label}<input id={key} type="number" min={1} step={1} dir="ltr" className={inputClass} value={Number(current) || ''} onChange={event => change(Math.round(Number(event.target.value)))} /></label>
    if (field.kind === 'image') return <div key={key} className="rounded-xl bg-gray-50 p-3"><label htmlFor={key} className="block text-sm font-medium">{label}<input id={key} type="text" dir="ltr" maxLength={2048} value={String(current || '')} onChange={event => change(event.target.value)} className={inputClass} placeholder="/images/storefront/... یا https://..." /></label>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        {typeof current === 'string' && (/^(https?:\/\/|\/images\/|\/media\/)/i.test(current) || current === '/placeholder-product.svg') && <img src={storefrontAssetUrl(current)} alt={`پیش‌نمایش ${label}`} className="h-24 w-32 rounded-lg border bg-white object-contain" />}
        <label className="block text-sm text-blue-700">بارگذاری {label}<input aria-label={`بارگذاری ${label}`} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="mt-2 block w-full text-sm" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void onUpload(file, change)
        }} /></label>
        {Boolean(current) && <button type="button" className="text-sm text-red-700" onClick={() => change('')}>حذف تصویر</button>}
      </div><p className="mt-2 text-xs text-gray-500">PNG، JPEG، WEBP یا GIF؛ حداکثر ۵ مگابایت و ۱۶ میلیون پیکسل. متن جایگزین نشان را در فیلد مربوط وارد کنید.</p>
    </div>
    return <label key={key} htmlFor={key} className="block text-sm font-medium">{label}{field.kind === 'long'
      ? <textarea id={key} dir={field.key === 'enamad' ? 'ltr' : undefined} rows={field.key === 'body' || field.key === 'answer' ? 5 : 3} maxLength={field.key === 'body' || field.key === 'answer' ? 12000 : 4000} value={String(current || '')} onChange={event => change(event.target.value)} className={inputClass} />
      : <input id={key} type="text" maxLength={/href|instagram|telegram|whatsapp/.test(field.key) ? 2048 : 300} dir={/href|instagram|telegram|whatsapp|email|phone|mobile/.test(field.key) ? 'ltr' : undefined} value={String(current || '')} onChange={event => change(event.target.value)} className={inputClass} />}</label>
  })}</div>
}

export default function SiteContent() {
  const [content, setContent] = useState<ContentObject | null>(null)
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const load = async (restoreDraft = false) => {
    if (dirty && !window.confirm('تغییرهای ذخیره‌نشده کنار گذاشته و نسخه منتشرشده دریافت شود؟')) return
    setLoading(true)
    setError('')
    setSuccess('')
    try {
      const response = await apiClient.get<ContentObject>('/auth/admin/storefront/')
      const draft = restoreDraft ? readDraft() : null
      setContent(draft || response.data)
      setDirty(Boolean(draft))
      if (draft) setSuccess('پیش‌نویس ذخیره‌نشده این برگه بازیابی شد؛ برای انتشار، دکمه ذخیره را بزنید.')
      else writeDraft(null)
    } catch (cause) {
      setError(`دریافت محتوا انجام نشد: ${errorText(cause)}`)
      const draft = restoreDraft ? readDraft() : null
      if (draft) { setContent(draft); setDirty(true) }
    }
    finally { setLoading(false) }
  }

  useEffect(() => { void load(true) }, []) // Initial fetch restores drafts after sidebar navigation.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const change = (next: ContentObject) => { writeDraft(next); setContent(next); setDirty(true); setSuccess('') }
  const upload = async (file: File, apply: (url: string) => void) => {
    setError('')
    setSuccess('')
    if (file.size > 5 * 1024 * 1024) { setError('حجم تصویر باید حداکثر ۵ مگابایت باشد.'); return }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('image', file)
      const response = await apiClient.post<{ url: string }>('/auth/admin/storefront/assets/', form)
      apply(response.data.url)
    } catch (cause) { setError(`بارگذاری تصویر انجام نشد: ${errorText(cause)}`) }
    finally { setUploading(false) }
  }
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!content) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await apiClient.put<ContentObject>('/auth/admin/storefront/', content)
      setContent(response.data)
      setDirty(false)
      writeDraft(null)
      setSuccess('محتوای سایت ذخیره و منتشر شد. برای مشاهده تغییرها، صفحه فروشگاه را تازه کنید.')
    } catch (cause) { setError(`ذخیره انجام نشد: ${errorText(cause)}`) }
    finally { setSaving(false) }
  }

  return <div dir="rtl" className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
    <div><h1 className="text-3xl font-bold">محتوای سایت</h1><p className="mt-2 text-sm leading-7 text-gray-600">هویت فروشگاه، منوها، بنرها و صفحه‌های راهنما را ویرایش کنید. ذخیره، تغییرها را برای همه بازدیدکنندگان منتشر می‌کند. متن‌ها ساده هستند؛ پیوندها را به صورت مسیر داخلی مانند /products یا نشانی https وارد کنید.</p></div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
    {success && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">{success}</p>}
    {uploading && <p role="status" className="text-blue-700">در حال بارگذاری تصویر…</p>}
    <form onSubmit={save}>
      <div className="sticky top-0 z-10 mb-5 flex flex-wrap items-center gap-3 rounded-xl border bg-white/95 p-4 shadow-sm">
        <button type="submit" className="btn-primary disabled:opacity-50" disabled={!content || loading || saving || uploading}>{saving ? 'در حال ذخیره…' : 'ذخیره محتوای سایت'}</button>
        <button type="button" onClick={() => void load()} className="btn-secondary disabled:opacity-50" disabled={loading || saving || uploading}>دریافت دوباره نسخه منتشرشده</button>
        {dirty && <span className="text-sm text-amber-700">تغییرهای ذخیره‌نشده دارید</span>}
      </div>
      {loading && <p role="status">در حال دریافت محتوا…</p>}
      {content && <fieldset disabled={loading || saving || uploading} className="disabled:opacity-70"><FieldsEditor definitions={fields} value={content} onChange={change} onUpload={upload} /></fieldset>}
    </form>
  </div>
}
